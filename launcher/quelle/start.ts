import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { app, dialog } from 'electron';
import { ECHT } from './schluessel.ts';
import { erstelleSelbst } from './selbst.ts';

/**
 * Der Einstieg. Er gehört zum Grundgerüst und wird nie ausgetauscht: Er sucht die neueste Fassung, die wir unterschrieben haben, und startet sie.
 * Startet sie nicht, gilt nach ein paar Versuchen wieder die mitgelieferte. Deshalb steht hier so wenig wie möglich.
 */

const hier = fileURLToPath(new URL('../', import.meta.url));
if (!app.isPackaged && process.env.FUSSVOLK_DATEN) app.setPath('userData', process.env.FUSSVOLK_DATEN);
if (!app.requestSingleInstanceLock()) app.quit();
else {
  const { version, huelle } = JSON.parse(readFileSync(join(hier, 'package.json'), 'utf8')) as { version: string; huelle: number };
  // Beim Entwickeln und in der Testfassung mit erfundenen Daten gilt immer, was an Bord ist.
  const neu = app.isPackaged && !existsSync(join(hier, 'vorschau')) ? erstelleSelbst({ ordner: join(app.getPath('userData'), 'programm'), fassung: version, huelle, schluessel: ECHT }).starte() : undefined;
  const scheitere = (fehler: unknown) => {
    console.error(fehler);
    if (neu) app.relaunch();
    else dialog.showErrorBox('FUSSVOLK startet nicht', fehler instanceof Error ? fehler.message : String(fehler));
    app.exit(1);
  };
  try {
    const { laufe } = (await import(pathToFileURL(join(neu ?? hier, 'quelle/haupt.ts')).href)) as typeof import('./haupt.ts');
    laufe(huelle).catch(scheitere);
  } catch (fehler) {
    scheitere(fehler);
  }
}
