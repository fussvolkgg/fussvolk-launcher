import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATEIEN } from './quelle/dateien.ts';

/** Was zu unserem Teil des Launchers gehört, ohne Tests und Werkzeuge. Daraus entstehen das fertige Programm und das Paket zum Aktualisieren. */
const hier = import.meta.dirname;
export function sammle(): Map<string, Buffer> {
  const { version, huelle } = JSON.parse(readFileSync(join(hier, 'package.json'), 'utf8')) as { version: string; huelle: number };
  const dateien = new Map<string, Buffer>([['package.json', Buffer.from(JSON.stringify({ name: 'fussvolk-launcher', productName: 'FUSSVOLK', version, huelle, type: 'module', main: 'quelle/start.ts' }))]]);
  for (const ordner of ['quelle', 'fenster', 'bild'])
    for (const e of readdirSync(join(hier, ordner), { recursive: true, withFileTypes: true })) {
      const pfad = join(e.parentPath, e.name);
      if (e.isFile() && e.name !== 'male.cjs') dateien.set(pfad.slice(hier.length + 1).replaceAll('\\', '/'), readFileSync(pfad));
    }
  for (const d of Object.values(DATEIEN)) if (d.startsWith('../')) dateien.set(d.replace('../', 'mit/'), readFileSync(join(hier, d)));
  return dateien;
}
