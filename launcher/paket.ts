import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { flipFuses, FuseV1Options, FuseVersion } from '@electron/fuses';
import { packager } from '@electron/packager';
import { sammle } from './inhalt.ts';

/**
 * Baut das fertige Programm nach launcher/fertig. Aufruf: npm run paket
 */
const NAME = 'FUSSVOLK';

const hier = import.meta.dirname;
const { version, huelle, devDependencies } = JSON.parse(readFileSync(join(hier, 'package.json'), 'utf8'));
const bau = mkdtempSync(join(tmpdir(), 'fussvolk-'));
try {
  for (const [pfad, daten] of sammle()) {
    mkdirSync(dirname(join(bau, pfad)), { recursive: true });
    writeFileSync(join(bau, pfad), daten);
  }
  const [ordner] = await packager({
    dir: bau, out: join(hier, 'fertig'), name: NAME, platform: 'win32', arch: 'x64', overwrite: true, prune: false,
    electronVersion: devDependencies.electron.replace(/^\D/, ''), icon: join(hier, 'bild/launcher.ico'), asar: true,
    win32metadata: { CompanyName: 'FUSSVOLK', FileDescription: 'FUSSVOLK', ProductName: 'FUSSVOLK', OriginalFilename: `${NAME}.exe` },
  });
  // Chromium bringt über 50 Sprachen mit, gebraucht werden zwei.
  for (const d of readdirSync(join(ordner!, 'locales'))) if (!['de.pak', 'en-US.pak'].includes(d)) rmSync(join(ordner!, 'locales', d));
  // Das fertige Programm lässt sich nicht als Werkzeug missbrauchen und startet nur mit unverändertem Inhalt.
  await flipFuses(join(ordner!, `${NAME}.exe`), {
    version: FuseVersion.V1, [FuseV1Options.RunAsNode]: false, [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false, [FuseV1Options.EnableNodeCliInspectArguments]: false,
    [FuseV1Options.EnableCookieEncryption]: true, [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true, [FuseV1Options.OnlyLoadAppFromAsar]: true, [FuseV1Options.GrantFileProtocolExtraPrivileges]: false,
  });
  console.log(`Fertig: ${ordner}`);
} finally {
  rmSync(bau, { recursive: true, force: true });
}
