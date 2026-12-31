import { spawn } from 'node:child_process';
import { createPublicKey } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, dialog, ipcMain, Menu, net, Notification, powerMonitor, protocol, safeStorage, screen, session, shell, Tray, utilityProcess } from 'electron';
import { erstelleAblage } from './ablage.ts';
import { erstelleKern, type Farbe } from './kern.ts';
import { DATEIEN } from './dateien.ts';
import { ECHT, vorschauOeffentlich } from './schluessel.ts';
import { erstelleSelbst } from './selbst.ts';
import { erstelleServer } from './server.ts';
import { ausAuswahl, findeSpiel, laeuftSpiel, startbefehl } from './spiel.ts';

/** Fenster, Symbol neben der Uhr und Takt. Was der Launcher wirklich tut, steht in kern.ts. Gestartet wird er von start.ts. */

const wurzel = fileURLToPath(new URL('../', import.meta.url));
/** Die Fassung dieses Ordners. Das Grundgerüst darunter kann älter sein. */
const { version: FASSUNG } = JSON.parse(readFileSync(join(wurzel, 'package.json'), 'utf8')) as { version: string };
/** Nach einem Neustart im Hintergrund bleibt das Fenster zu. */
const LEISE = '--leise';
// Nur beim Entwickeln lässt sich etwas umstellen. Im fertigen Programm steht alles fest.
// Die Testfassung zum Weitergeben ist fertig gepackt und hat unsere Vorschau samt Addon an Bord. Sie spricht nie mit dem Netz.
const TESTFASSUNG = app.isPackaged && existsSync(join(wurzel, 'vorschau'));
const FERTIG = app.isPackaged && !TESTFASSUNG;
const probe = FERTIG ? {} : process.env;
let ADRESSE = probe.FUSSVOLK_SERVER ?? (FERTIG ? 'https://fussvolk.gg' : 'http://localhost:3000');
const ARTEN: Record<string, string> = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', webp: 'image/webp', woff2: 'font/woff2' };
const SEITE = 'fussvolk://launcher/';

app.setAppUserModelId(TESTFASSUNG ? 'gg.fussvolk.launcher.test' : 'gg.fussvolk.launcher');
protocol.registerSchemesAsPrivileged([{ scheme: 'fussvolk', privileges: { standard: true, secure: true } }]);

/** `huelle` ist die Nummer des Grundgerüsts, auf dem wir laufen. */
export async function laufe(huelle: number): Promise<void> {
  await app.whenReady();
  if (TESTFASSUNG) await starteVorschau();
  await starte(huelle);
}

/** Startet die mitgelieferte Vorschau auf einem freien Anschluss, nur auf diesem Rechner erreichbar. */
async function starteVorschau(): Promise<void> {
  const port = await new Promise<number>((fertig, fehler) => {
    const s = createServer().once('error', fehler);
    s.listen(0, 'localhost', () => {
      const { port: frei } = s.address() as AddressInfo;
      s.close(() => fertig(frei));
    });
  });
  ADRESSE = `http://localhost:${port}`;
  const ordner = join(app.getPath('userData'), `vorschau-${FASSUNG}`);
  mkdirSync(ordner, { recursive: true });
  const p = utilityProcess.fork(join(wurzel, 'vorschau/server/start.ts'), ['--testdaten', '--behalten'], { cwd: ordner, env: { ...process.env, PORT: String(port) }, stdio: 'pipe' });
  let ausgabe = '';
  let beendet = false;
  p.stdout?.resume();
  p.stderr?.on('data', (d: Buffer) => (ausgabe = (ausgabe + d.toString()).slice(-2000)));
  p.on('exit', () => (beendet = true));
  for (let i = 0; i < 100 && !beendet; i++) {
    if (await net.fetch(ADRESSE).then(() => true, () => false)) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  // Steht auch in einer Datei, damit ein Tester sie schicken kann.
  writeFileSync(join(ordner, 'fehler.txt'), ausgabe);
  throw new Error(`Die Testdaten ließen sich nicht starten.\n\n${ausgabe}`);
}

/** Beim Entwickeln wird nie das echte Spiel angefasst, es sei denn, man wählt es selbst aus. */
function legeUebungsordnerAn(): string {
  const ordner = join(app.getPath('userData'), 'Übungsordner', '_forever_');
  mkdirSync(ordner, { recursive: true });
  writeFileSync(join(ordner, '.flavor.info'), 'Product Flavor!STRING:0\nwowf\n');
  writeFileSync(join(ordner, 'Wow.exe'), '');
  return ordner;
}

async function starte(huelle: number): Promise<void> {
  Menu.setApplicationMenu(null);
  session.defaultSession.setPermissionRequestHandler((_w, _r, antwort) => antwort(false));
  protocol.handle('fussvolk', (anfrage) => {
    const pfad = new URL(anfrage.url).pathname;
    const datei = Object.hasOwn(DATEIEN, pfad) ? DATEIEN[pfad]! : undefined;
    if (!datei) return new Response('', { status: 404 });
    const roh = readFileSync(join(wurzel, app.isPackaged ? datei.replace('../', 'mit/') : datei));
    const inhalt = pfad === '/' ? Buffer.from(roh.toString().replace('<nav', `<span class="probe">${TESTFASSUNG ? 'Testfassung mit erfundenen Daten' : 'Testversion'}</span><nav`)) : roh;
    return new Response(new Uint8Array(inhalt), {
      headers: { 'Content-Type': ARTEN[datei.split('.').pop()!]!, 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'" },
    });
  });

  const ablage = await erstelleAblage(join(app.getPath('userData'), 'launcher.json'), {
    verschliesse: async (t) => (await safeStorage.encryptStringAsync(t)).toString('base64'),
    oeffne: async (t) => {
      try {
        return (await safeStorage.decryptStringAsync(Buffer.from(t, 'base64'))).result;
      } catch (fehler) {
        // Der Fehlschlag bleibt sonst in der Verschlüsselung hängen und ließe die nächste, eigentlich gute Prüfung scheitern.
        try {
          createPublicKey('');
        } catch {}
        throw fehler;
      }
    },
  });
  // Beim Prüfen soll sich kein Browser öffnen, dann steht die Adresse nur in der Ausgabe.
  const imBrowser = (adresse: string) => (probe.FUSSVOLK_OHNE_BROWSER ? console.log(`BROWSER ${adresse}`) : void shell.openExternal(adresse));
  /** Nach einem Ausflug in den Browser wird eine Weile öfter nachgesehen, ob sich etwas getan hat. */
  let eiligBis = 0;
  const oeffne = (pfad: string) => {
    eiligBis = Date.now() + 5 * 60_000;
    hake?.();
    const ziel = new URL(pfad, ADRESSE);
    // Der Server nennt nur Wege auf unserer eigenen Seite. Alles andere wird nicht geöffnet.
    if (ziel.origin === new URL(ADRESSE).origin) imBrowser(ziel.href);
  };
  const selbst = FERTIG ? erstelleSelbst({ ordner: join(app.getPath('userData'), 'programm'), fassung: FASSUNG, huelle, schluessel: ECHT }) : undefined;
  const kern = erstelleKern({
    server: erstelleServer(ADRESSE, net.fetch as typeof fetch), ablage, fassung: FASSUNG, laeuftSpiel, oeffne, selbst,
    schluessel: FERTIG ? ECHT : vorschauOeffentlich(),
    test: !FERTIG,
    findeSpiel: () => {
      const da = ablage.lies().ordner;
      return (da && ausAuswahl(da)) || (probe.FUSSVOLK_SPIEL ? ausAuswahl(probe.FUSSVOLK_SPIEL) : app.isPackaged ? findeSpiel() : ausAuswahl(legeUebungsordnerAn()));
    },
  });
  // Der gemerkte Ordner kann inzwischen verschoben sein.
  const gemerkt = ablage.lies().ordner;
  if (gemerkt && !ausAuswahl(gemerkt)) ablage.setze({ ordner: null });

  let hake: (() => void) | undefined;
  let fenster: BrowserWindow | undefined;
  let beendet = false;
  const zeige = () => {
    if (fenster) {
      if (fenster.isMinimized()) fenster.restore();
      return void fenster.focus();
    }
    const { workAreaSize: flaeche } = screen.getPrimaryDisplay();
    const gemerkt = ablage.lies().fenster;
    // Der gemerkte Platz gilt nur, solange dort noch ein Bildschirm ist.
    const platz = gemerkt && screen.getAllDisplays().some(({ workArea: b }) => (gemerkt.x ?? 0) < b.x + b.width - 100 && (gemerkt.x ?? 0) + gemerkt.width > b.x + 100 && (gemerkt.y ?? 0) >= b.y - 10 && (gemerkt.y ?? 0) < b.y + b.height - 100) ? gemerkt : undefined;
    const f = (fenster = new BrowserWindow({
      width: Math.min(1180, flaeche.width), height: Math.min(860, flaeche.height), ...platz, minWidth: 900, minHeight: 640, show: false, title: 'FUSSVOLK', icon: join(wurzel, 'bild/launcher.ico'),
      backgroundColor: '#080605', titleBarStyle: 'hidden', titleBarOverlay: { color: '#08060500', symbolColor: '#d9cbae', height: 47 },
      webPreferences: { preload: join(wurzel, 'quelle/vorab.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false, devTools: !app.isPackaged },
    }));
    f.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    f.webContents.on('will-navigate', (e) => e.preventDefault());
    f.once('ready-to-show', () => f.show());
    f.on('focus', () => hake?.());
    f.on('close', () => {
      ablage.setze({ fenster: f.getNormalBounds() });
      if (beendet || ablage.lies().erklaert) return;
      ablage.setze({ erklaert: true });
      melde('Der Launcher läuft weiter', 'Du findest ihn neben der Uhr. Dort lässt er sich auch beenden.');
    });
    // Ein geschlossenes Fenster belegt keinen Speicher, der Rest läuft weiter.
    f.on('closed', () => (fenster = undefined));
    void f.loadURL(SEITE);
  };
  const melde = (title: string, body: string) => {
    const n = new Notification({ title, body, icon: join(wurzel, 'bild/siegel-256.png'), silent: true });
    n.on('click', zeige);
    n.show();
  };

  const starteSpiel = async () => {
    const ordner = kern.sicht().spiel.ordner;
    // Liegt eine Aktualisierung bereit, kommt sie noch vor dem Start hinein.
    if (kern.sicht().angemeldet) await Promise.race([kern.gleicheAb(), new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
    const befehl = ordner && startbefehl(ordner);
    if (!befehl) throw new Error('Das Startprogramm von WoW fehlt. Bitte starte das Spiel über Battle.net.');
    kern.merke('Spiel gestartet');
    await new Promise<void>((fertig, fehler) => {
      const p = spawn(befehl.datei, befehl.angaben, { detached: true, stdio: 'ignore' });
      p.once('error', () => fehler(new Error('WoW: Forever ließ sich nicht starten. Bitte starte es über Battle.net.')));
      p.once('spawn', () => {
        p.unref();
        fertig();
      });
    });
  };
  const starteNeu = (leise: boolean) => {
    app.relaunch({ args: [...process.argv.slice(1).filter((a) => a !== LEISE), ...(leise ? [LEISE] : [])] });
    app.quit();
  };
  const SEITEN: Record<string, () => void> = {
    meine: () => oeffne(kern.sicht().stand?.seiten.meine ?? '/'),
    regelwerk: () => oeffne(kern.sicht().stand?.seiten.regelwerk ?? '/regelwerk'),
    uebertragungen: () => imBrowser('https://dashboard.twitch.tv/settings/stream'),
    clips: () => imBrowser('https://dashboard.twitch.tv/content/clips'),
  };
  const taten: Record<string, (wert: unknown) => Promise<void>> = {
    ...kern.taten,
    // Ohne diese Angabe gilt der feste Abstand.
    probeclip: () => kern.taten.probeclip(),
    async waehleOrdner() {
      const wahl = await dialog.showOpenDialog(fenster!, { title: 'Ordner von WoW: Forever auswählen', properties: ['openDirectory'], buttonLabel: 'Auswählen' });
      if (wahl.canceled) return;
      const ordner = ausAuswahl(wahl.filePaths[0]!);
      if (!ordner) throw new Error('In diesem Ordner liegt WoW: Forever nicht. Der richtige heißt „World of Warcraft“.');
      await kern.waehle(ordner);
    },
    spielen: starteSpiel,
    async neustart() {
      if (!kern.sicht().neu?.bereit) return;
      if (kern.sicht().spiel.laeuft) throw new Error('WoW: Forever läuft noch. Der Launcher startet danach von selbst neu.');
      starteNeu(false);
    },
    async seite(name) {
      if (typeof name === 'string' && Object.hasOwn(SEITEN, name)) SEITEN[name]!();
    },
  };
  const vonUns = (e: Electron.IpcMainInvokeEvent) => e.senderFrame?.url === SEITE;
  ipcMain.handle('sicht', (e) => {
    if (!vonUns(e)) return undefined;
    // Das Fenster ist da und spricht mit uns: Diese Fassung funktioniert.
    selbst?.gesund();
    return kern.sicht();
  });
  // Fehler kommen als Satz zurück, nicht als Ausnahme mit Technik darin.
  ipcMain.handle('tat', async (e, name: unknown, wert: unknown) => {
    if (!vonUns(e) || typeof name !== 'string' || !Object.hasOwn(taten, name)) return 'Das gibt es nicht.';
    try {
      await taten[name]!(wert);
      return null;
    } catch (fehler) {
      const { code } = fehler as NodeJS.ErrnoException;
      return fehler instanceof Error && !code ? fehler.message : `Das hat nicht geklappt${code ? ` (${code})` : ''}. Bitte versuche es erneut.`;
    }
  });

  const bild = (farbe: Farbe) => join(wurzel, `bild/uhr-${farbe}.ico`);
  const uhr = new Tray(bild('rot'));
  uhr.on('click', zeige);
  const menue = () => {
    const { spiel } = kern.sicht();
    uhr.setContextMenu(Menu.buildFromTemplate([
      { label: 'Öffnen', click: zeige },
      { label: 'Spielen', enabled: !!spiel.ordner && !spiel.laeuft, click: () => void starteSpiel().catch((f: Error) => melde('WoW: Forever startet nicht', f.message)) },
      { type: 'separator' },
      { label: 'Launcher beenden', click: () => app.quit() },
    ]));
  };
  let vorher = kern.sicht();
  const zeigeStand = () => {
    const s = kern.sicht();
    fenster?.webContents.send('sicht', s);
    uhr.setImage(bild(s.ampel.farbe));
    uhr.setToolTip(`FUSSVOLK: ${s.ampel.titel}`);
    if (s.spiel.ordner !== vorher.spiel.ordner || s.spiel.laeuft !== vorher.spiel.laeuft) menue();
    // Ist das Fenster zu, sagt Windows Bescheid. Nur bei dem, was man wissen muss.
    if (vorher.stand) {
      const g = s.stand?.gefallen;
      // Beim Spielen liegt ein offenes Fenster meist dahinter. Nimmt das Team einen Tod zurück, ist der davor keine Neuigkeit.
      if (!fenster?.isFocused() && g && g.zeitpunkt > (vorher.stand.gefallen?.zeitpunkt ?? 0) && s.stand!.tode > vorher.stand.tode) melde(`${g.name} ist gefallen`, 'Der Tod ist übertragen. Im Launcher steht, wie es weitergeht.');
      else if (!fenster?.isVisible() && s.ampel.farbe === 'rot' && vorher.ampel.farbe !== 'rot') melde(s.ampel.titel, s.ampel.satz);
    }
    vorher = s;
  };
  kern.beobachte(zeigeStand);
  menue();
  zeigeStand();

  /** Wiederholt etwas, nie zweimal gleichzeitig. Liefert, womit sich der nächste Durchgang vorziehen lässt. */
  const immer = (sekunden: () => number, arbeit: () => Promise<void>) => {
    let wecker: NodeJS.Timeout | undefined;
    const lauf = async () => {
      wecker = undefined;
      await arbeit().catch((f: unknown) => kern.merke(`Fehler: ${(f as NodeJS.ErrnoException)?.code ?? (f instanceof Error ? f.name : 'unbekannt')}`));
      wecker = setTimeout(lauf, sekunden() * 1000);
    };
    void lauf();
    return () => {
      if (!wecker) return;
      clearTimeout(wecker);
      wecker = setTimeout(lauf, 1000);
    };
  };
  immer(() => 3, () => kern.schaue());
  immer(() => 2, () => kern.warteAufAnmeldung());
  immer(() => 10, () => kern.schaueNachSpiel());
  // Mit offenem Fenster sieht man Änderungen aus dem Browser bald, im Hintergrund reicht es seltener.
  hake = immer(() => (Date.now() < eiligBis ? 3 : fenster?.isFocused() ? 15 : fenster ? 60 : 300), () => kern.gleicheAb());
  // Eine neue Fassung kommt still herein, solange niemand hinsieht und nicht gespielt wird.
  if (selbst) immer(() => 30, async () => {
    if (!fenster && kern.darfNeuStarten()) starteNeu(true);
  });
  powerMonitor.on('resume', () => hake?.());

  app.on('second-instance', zeige);
  app.on('window-all-closed', () => {});
  app.on('before-quit', () => (beendet = true));
  if (!process.argv.includes(LEISE)) zeige();
}
