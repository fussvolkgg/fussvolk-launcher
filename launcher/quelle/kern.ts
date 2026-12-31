import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { hinterlasse, installiere, leseInstalliert, oeffne, pruefsumme, raeumeAuf, vergleiche } from './addon.ts';
import type { Ablage } from './ablage.ts';
import type { Selbst } from './selbst.ts';
import { Abgelehnt, type Server, type Stand } from './server.ts';
import { erstelleWaechter, type Charakter, type Ereignis } from './spieldaten.ts';

/** Alles, was der Launcher tut, ohne Fenster. Das Fenster zeigt nur `sicht()` und ruft die Taten auf. */

export interface Umgebung {
  server: Server;
  ablage: Ablage;
  /** Öffentlicher Schlüssel, mit dem das Addon geprüft wird. */
  schluessel: string;
  fassung: string;
  findeSpiel: () => string | undefined;
  laeuftSpiel: () => Promise<boolean>;
  /** Öffnet eine Seite von uns im Browser. */
  oeffne: (pfad: string) => void;
  uhr?: () => number;
  /** Hält den Launcher selbst aktuell. Fehlt beim Entwickeln. */
  selbst?: Selbst;
  /** Testfassung: Das Addon zeigt dann auch das Testlabor. */
  test?: boolean;
}

export type Farbe = 'gruen' | 'gelb' | 'rot';
export interface Ampel {
  farbe: Farbe;
  titel: string;
  satz: string;
  /** Der Knopf, der es behebt. */
  tat?: { name: string; text: string };
}
export interface Sicht {
  fassung: string;
  angemeldet: boolean;
  /** Solange im Browser bestätigt wird: der Code zum Vergleichen. */
  anmeldung?: { code: string };
  verbindung: 'neu' | 'gut' | 'offline' | 'gesperrt';
  stand?: Stand;
  spiel: { ordner?: string; laeuft: boolean };
  addon: { fassung?: string; stand: 'aktuell' | 'fehlt' | 'wartet' | 'arbeitet' | 'fehler' | 'keins'; fehler?: string };
  /** Was noch nicht beim Server angekommen ist. */
  offen: number;
  /** Das Übertragen klappt gerade nicht, obwohl der Server antwortet. */
  rueckstand: boolean;
  uebergangen: string[];
  /** Die erste Einrichtung wurde einmal bis zum Ende durchlaufen. */
  eingerichtet: boolean;
  /** Etappe 2: was seit dem Start schon einmal geklappt hat. */
  startklar: string[];
  /** `bereit` ist eine geladene Fassung für den nächsten Start. Mit `vonHand` hilft nur der ganze Download. */
  neu?: { bereit?: string; vonHand: boolean };
  ampel: Ampel;
}

const PAKET = 200;
const OFFLINE = 'Es gibt gerade keine Verbindung zum Server. Tode und Fortschritt werden gesammelt und später übertragen.';
const meldung = (fehler: unknown) => (fehler instanceof Error ? fehler.message : String(fehler));

export function bestimmeAmpel(s: Omit<Sicht, 'ampel'>): Ampel {
  if (!s.angemeldet) return { farbe: 'rot', titel: 'Nicht angemeldet', satz: 'Melde dich mit Twitch an, damit deine Tode und Clips ankommen.', tat: { name: 'anmelden', text: 'Mit Twitch anmelden' } };
  if (s.verbindung === 'gesperrt') return { farbe: 'rot', titel: 'Zugang gesperrt', satz: 'Bitte melde dich beim Team.' };
  if (!s.spiel.ordner) return { farbe: 'rot', titel: 'WoW: Forever nicht gefunden', satz: 'Wähle den Ordner aus, in dem das Spiel installiert ist.', tat: { name: 'waehleOrdner', text: 'Ordner auswählen' } };
  if (s.addon.stand === 'fehler') return { farbe: 'rot', titel: 'Das Addon ließ sich nicht installieren', satz: s.addon.fehler ?? '', tat: { name: 'installiere', text: 'Erneut versuchen' } };
  const f = s.stand?.fertig;
  if (f && !f.regeln) return { farbe: 'rot', titel: 'Deine Zustimmung fehlt', satz: 'Ohne sie kannst du nicht teilnehmen.', tat: { name: 'schritt:regeln', text: 'Bedingungen ansehen' } };
  if (f && !f.clips) return { farbe: 'rot', titel: 'Clips sind nicht freigegeben', satz: 'Ohne deine Erlaubnis bei Twitch entstehen keine Clips.', tat: { name: 'schritt:clips', text: 'Clips freigeben' } };
  if (f && !f.aufzeichnung) return { farbe: 'rot', titel: 'Übertragungen werden nicht gespeichert', satz: 'Ohne gespeicherte Übertragung gibt es keinen Clip.', tat: { name: 'schritt:aufzeichnung', text: 'Einstellung prüfen' } };
  if (s.addon.stand === 'wartet') return { farbe: 'gelb', titel: 'Eine Aktualisierung wartet', satz: 'Sie wird eingespielt, sobald du WoW: Forever schließt.' };
  if (s.addon.stand === 'arbeitet') return { farbe: 'gelb', titel: 'Das Addon wird eingespielt', satz: 'Das dauert nur einen Moment.' };
  if (s.verbindung === 'offline') return { farbe: 'gelb', titel: 'Keine Verbindung', satz: OFFLINE };
  if (s.rueckstand) return { farbe: 'gelb', titel: 'Die Übertragung wartet', satz: 'Der Server nimmt gerade nichts an. Der Launcher versucht es jede Minute erneut, es geht nichts verloren.' };
  if (!s.stand || s.verbindung === 'neu') return { farbe: 'gelb', titel: 'Verbindung wird aufgebaut', satz: 'Das dauert nur einen Moment.' };
  if (s.neu?.bereit) return { farbe: 'gelb', titel: 'Ein neuer Launcher ist bereit', satz: 'Er startet dafür kurz neu. Deine Anmeldung bleibt erhalten.', tat: { name: 'neustart', text: 'Jetzt neu starten' } };
  if (s.neu?.vonHand) return { farbe: 'gelb', titel: 'Es gibt einen neuen Launcher', satz: 'Lade ihn, beende diesen hier neben der Uhr und ersetze den Ordner. Deine Anmeldung bleibt erhalten.', tat: { name: 'neuerLauncher', text: 'Zum Download' } };
  if (s.addon.stand === 'keins' || s.addon.stand === 'fehlt') return { farbe: 'gelb', titel: 'Das Addon ist noch nicht verfügbar', satz: 'Es wird von selbst installiert, sobald es freigegeben ist.' };
  return { farbe: 'gruen', titel: 'Alles bereit', satz: 'Das Addon ist aktuell und deine Daten kommen an.' };
}

export function erstelleKern({ server, ablage, schluessel, fassung, findeSpiel, laeuftSpiel, oeffne: oeffneSeite, uhr = Date.now, selbst, test = false }: Umgebung) {
  const zuhoerer = new Set<() => void>();
  const protokoll: string[] = [];
  /** Nur Ereignisse des Launchers, keine Namen und keine Pfade. Geht mit, wenn jemand ein Problem meldet. */
  const merke = (text: string) => {
    protokoll.push(`${new Date(uhr()).toISOString().slice(0, 19)}Z ${text}`);
    if (protokoll.length > 150) protokoll.shift();
  };
  const alt = ablage.lies();
  let ordner = alt.ordner ?? undefined;
  let laeuft = false;
  let verbindung: Sicht['verbindung'] = 'neu';
  let stand: Stand | undefined = alt.stand;
  let anmeldung: { code: string; schluessel: string; bis: number } | undefined;
  const vorhanden = (): Sicht['addon'] => {
    const ist = ordner ? leseInstalliert(ordner) : undefined;
    return ist ? { stand: 'aktuell', fassung: ist.fassung } : { stand: 'fehlt' };
  };
  let addon = vorhanden();
  let rueckstand = false;
  let ladend: { fassung: string; unterschrift: string; paket: ReturnType<typeof oeffne> } | undefined;

  /** Diese Fassung ließ sich nicht einspielen. Versucht wird es erst nach dem nächsten Start wieder. */
  let gescheitert: string | undefined;
  const neuer = () => {
    const p = stand?.programm;
    return selbst && p && vergleiche(p.fassung, fassung) > 0 && p.fassung !== gescheitert && selbst.passt(p) ? p : undefined;
  };
  /** Nur wenn wir für die neue Fassung nichts unterschrieben haben oder sie ein neueres Grundgerüst braucht. Startet eine Fassung nicht, hülfe auch ihr Download nicht. */
  const vonHand = (): boolean => {
    const { launcher, programm: p } = stand ?? {};
    return !!launcher && vergleiche(launcher, fassung) > 0 && (!selbst || !p || vergleiche(p.fassung, launcher) < 0 || p.huelle > selbst.huelle);
  };
  /** Lag schon beim Start bereit, kam also nicht zum Zug. Sie wird einmal neu geladen, aber nicht still versucht, sonst startete der Launcher immer wieder neu. */
  let haengt = selbst?.bereit();
  const hing = haengt;
  let bereit = haengt;

  const sicht = (): Sicht => {
    const a = ablage.lies();
    const s = {
      fassung, angemeldet: !!ablage.schluessel(), ...(anmeldung ? { anmeldung: { code: anmeldung.code } } : {}), verbindung, stand,
      spiel: { ordner, laeuft }, addon, offen: a.offen.length, rueckstand, uebergangen: a.uebergangen, eingerichtet: a.eingerichtet, startklar: a.startklar,
      neu: { vonHand: vonHand(), ...(bereit ? { bereit } : {}) },
    };
    return { ...s, ampel: bestimmeAmpel(s) };
  };
  let zuletzt = '';
  const sage = () => {
    const neu = JSON.stringify(sicht());
    if (neu === zuletzt) return;
    zuletzt = neu;
    for (const z of zuhoerer) z();
  };

  /** Eine Anfrage an den Server. Was sie über die Verbindung verrät, gilt danach für alles. */
  async function frage<T>(arbeit: (schluessel: string) => Promise<T>): Promise<T> {
    const s = ablage.schluessel();
    if (!s) throw new Error('Bitte melde dich zuerst mit Twitch an.');
    try {
      const antwort = await arbeit(s);
      if (verbindung !== 'gut') merke('Verbindung steht');
      verbindung = 'gut';
      return antwort;
    } catch (fehler) {
      if (fehler instanceof Abgelehnt) {
        // Nur wenn der Schlüssel noch derselbe ist, wurde wirklich dieser Launcher abgemeldet.
        if (fehler.status === 401 && ablage.schluessel() === s) await vergiss();
        else verbindung = fehler.status === 403 ? 'gesperrt' : 'gut';
      } else {
        if (verbindung !== 'offline') merke('Keine Verbindung');
        verbindung = 'offline';
      }
      throw fehler;
    } finally {
      sage();
    }
  }
  async function vergiss(): Promise<void> {
    merke('Abgemeldet');
    await ablage.setzeSchluessel(null);
    ablage.setze({ stand: undefined, startklar: [] });
    stand = undefined;
    verbindung = 'neu';
  }
  function nimmStand(neu: Stand): void {
    stand = neu;
    const da: [string, boolean][] = [
      ['charakter', !!neu.eingetragen || !!neu.charakter || !!neu.gemeldet || !!neu.gefallen],
      ['live', neu.live !== null],
      ['gilde', !!neu.charakter || !!neu.gefallen || (!!neu.gemeldet?.gilde && neu.gemeldet.regeln)],
      ['uebertragung', neu.startklar],
    ];
    const bisher = ablage.lies().startklar;
    // Einmal geschafft bleibt geschafft, auch wenn der Stream wieder aus ist.
    ablage.setze({ stand: neu, startklar: neu.gestartet ? da.filter(([n, an]) => an || bisher.includes(n)).map(([n]) => n) : [] });
    if (ordner) schreibeNachricht();
    sage();
  }

  /** Freischaltcode, Glut, erlaubte Addons und Freigabe des Basars für das Addon. Klappt es nicht, versucht es der nächste Durchgang erneut. */
  function schreibeNachricht(): void {
    if (!ordner || !stand) return;
    try {
      hinterlasse(ordner, {
        code: stand.freischaltcode, twitch: stand.name, glut: stand.glut, stand: stand.jetzt, tode: stand.tode, basar: stand.basar === true, team: stand.team === true || undefined,
        addons: stand.addons.map(([, namen]) => namen).join(', '), test: test || undefined,
      });
    } catch (fehler) {
      merke(`Nachricht an das Addon: ${(fehler as NodeJS.ErrnoException).code ?? 'Fehler'}`);
    }
  }

  async function holeStand(): Promise<void> {
    nimmStand(await frage((s) => server.stand(s, { fassung, addon: ordner ? leseInstalliert(ordner)?.fassung || null : null })));
  }

  let installierend: Promise<void> | undefined;
  /** Bringt das Addon auf den freigegebenen Stand. Bei laufendem Spiel wird nichts ausgetauscht. */
  function pflegeAddon(): Promise<void> {
    return (installierend ??= pflege().finally(() => (installierend = undefined)));
  }
  async function pflege(): Promise<void> {
    if (!ordner || !stand) return;
    const soll = stand.addon;
    const spiel = ordner;
    try {
      if (!laeuft) raeumeAuf(spiel);
      const ist = leseInstalliert(spiel);
      const gemerkt = ablage.lies().addon;
      if (!soll) return void (addon = ist ? { stand: 'aktuell', fassung: ist.fassung } : { stand: 'keins' });
      if (ist && gemerkt && ist.summe === gemerkt.summe && gemerkt.fassung === soll.fassung && gemerkt.unterschrift === soll.unterschrift) return void (addon = { stand: 'aktuell', fassung: ist.fassung });
      if (ist && laeuft) return void (addon = { stand: 'wartet', fassung: ist.fassung });
      // Beim Wiederholen bleibt der Fehler stehen, sonst meldete Windows ihn alle paar Minuten neu.
      if (addon.stand !== 'fehler') addon = { ...addon, stand: 'arbeitet' };
      sage();
      if (ladend?.fassung !== soll.fassung || ladend.unterschrift !== soll.unterschrift) ladend = { fassung: soll.fassung, unterschrift: soll.unterschrift, paket: oeffne(await frage((s) => server.addon(s)), soll.unterschrift, schluessel, soll.fassung) };
      // Während des Ladens kann das Spiel gestartet worden sein.
      laeuft = await laeuftSpiel();
      if (ist && laeuft) return void (addon = { stand: 'wartet', fassung: ist.fassung });
      const { mindest = '0.0.0' } = ablage.lies();
      if (vergleiche(soll.fassung, mindest) < 0) throw new Error('Diese Fassung des Addons wurde zurückgezogen. Es wurde nichts verändert.');
      installiere(spiel, ladend.paket);
      ablage.setze({ mindest: vergleiche(ladend.paket.mindest, mindest) > 0 ? ladend.paket.mindest : mindest, addon: { fassung: soll.fassung, unterschrift: soll.unterschrift, summe: pruefsumme(ladend.paket.dateien) } });
      ladend = undefined;
      addon = { stand: 'aktuell', fassung: soll.fassung };
      merke(`Addon ${soll.fassung} installiert`);
      schreibeNachricht();
      sage();
      await holeStand().catch(() => {});
    } catch (fehler) {
      const code = (fehler as NodeJS.ErrnoException).code;
      const installiert = leseInstalliert(spiel);
      merke(`Addon: ${code ?? meldung(fehler)}`);
      if (verbindung === 'offline') addon = installiert ? { stand: 'aktuell', fassung: installiert.fassung } : { stand: 'fehlt' };
      else addon = { stand: 'fehler', ...(installiert ? { fassung: installiert.fassung } : {}), fehler: code === 'EPERM' || code === 'EACCES' || code === 'EBUSY' ? 'Windows lässt den Zugriff auf den Addon-Ordner gerade nicht zu. Schließe WoW: Forever und versuche es erneut.' : code === 'ENOSPC' ? 'Auf der Festplatte ist kein Platz mehr.' : meldung(fehler) };
    } finally {
      sage();
    }
  }

  /** Holt eine neuere Fassung des Launchers. Sie gilt ab dem nächsten Start, das laufende Programm bleibt unberührt. */
  async function pflegeSelbst(): Promise<void> {
    const p = neuer();
    if (!selbst || !p || (bereit && !haengt && vergleiche(p.fassung, bereit) <= 0)) return;
    const paket = await frage((s) => server.programm(s));
    try {
      haengt = undefined;
      selbst.nimm(p.fassung, p.unterschrift, paket);
      bereit = p.fassung;
      merke(`Launcher ${p.fassung} liegt bereit`);
    } catch (fehler) {
      gescheitert = p.fassung;
      merke(`Launcher ${p.fassung}: ${(fehler as NodeJS.ErrnoException).code ?? meldung(fehler)}`);
    }
    sage();
  }

  let sendend: Promise<void> | undefined;
  /** Nach einem Fehlschlag eine Minute Ruhe. */
  let ruheBis = 0;
  /** Schickt alles Gesammelte der Reihe nach. Erst wenn der Server es bestätigt, verschwindet es aus der Liste. */
  function sende(): Promise<void> {
    return (sendend ??= sendeAlles().finally(() => (sendend = undefined)));
  }
  async function sendeAlles(): Promise<void> {
    for (;;) {
      const { offen, charaktere } = ablage.lies();
      if (!ablage.schluessel() || (!offen.length && !charaktere)) return;
      const paket = offen.slice(0, PAKET);
      let erledigt: Set<string>;
      try {
        erledigt = new Set((await frage((k) => server.meldungen(k, paket, charaktere ?? []))).erledigt);
      } catch {
        ruheBis = uhr() + 60_000;
        rueckstand = true;
        return sage();
      }
      rueckstand = false;
      const jetzt = ablage.lies();
      const uebrig = jetzt.offen.filter((e) => !erledigt.has(e.id));
      ablage.setze({ offen: uebrig, gesendet: [...jetzt.gesendet, ...erledigt].slice(-20_000), charaktere: jetzt.charaktere === charaktere ? null : jetzt.charaktere });
      merke(`${erledigt.size} übertragen`);
      await holeStand().catch(() => {});
      // Nimmt der Server nichts davon an, hilft auch kein zweiter Versuch.
      if (paket.length && !erledigt.size) {
        ruheBis = uhr() + 60_000;
        rueckstand = true;
        return sage();
      }
    }
  }
  const nimmAuf = (ereignisse: Ereignis[], charaktere: Charakter[]) => {
    const a = ablage.lies();
    const bekannt = new Set([...a.gesendet, ...a.offen.map((e) => e.id)]);
    const neu = ereignisse.filter((e) => !bekannt.has(e.id));
    // Mehrere WoW-Konten haben je eine eigene Datei. Von jedem Charakter zählt der neueste Stand.
    const alle = new Map((a.charaktere ?? []).map((c) => [c.name, c]));
    for (const c of charaktere) if (c.gesehen >= (alle.get(c.name)?.gesehen ?? 0)) alle.set(c.name, c);
    ablage.setze({ offen: [...a.offen, ...neu], charaktere: [...alle.values()] });
    if (neu.length) merke(`${neu.length} neu aus dem Spiel`);
    sage();
  };
  let waechter = erstelleWaechter((s) => nimmAuf(s.ereignisse, s.charaktere));

  function setzeOrdner(neu: string | undefined): void {
    if (neu === ordner) return;
    ordner = neu;
    ablage.setze({ ordner: neu ?? null });
    waechter = erstelleWaechter((s) => nimmAuf(s.ereignisse, s.charaktere));
    addon = vorhanden();
    sage();
  }

  const taten = {
    /** Öffnet Twitch im Browser. Danach fragt `warteAufAnmeldung` nach, bis bestätigt ist. */
    async anmelden() {
      const s = randomBytes(32).toString('base64url');
      const { code, adresse } = await server.beginne(s).catch((fehler) => {
        throw fehler instanceof Abgelehnt ? fehler : new Error('Der Server ist gerade nicht erreichbar. Bitte prüfe deine Internetverbindung.');
      });
      anmeldung = { code, schluessel: s, bis: uhr() + 600_000 };
      merke('Anmeldung begonnen');
      sage();
      oeffneSeite(adresse);
    },
    async anmeldungAbbrechen() {
      anmeldung = undefined;
      sage();
    },
    async abmelden() {
      const s = ablage.schluessel();
      // Was noch nicht übertragen ist, soll vorher raus.
      await sende();
      if (s) await server.abmelden(s).catch(() => {});
      await vergiss();
      sage();
    },
    async zustimmen(punkte: unknown) {
      nimmStand(await frage((s) => server.stelle(s, 'zustimmen', { punkte })));
    },
    async tonspur() {
      nimmStand(await frage((s) => server.stelle(s, 'tonspur', { an: true })));
    },
    async pruefen() {
      nimmStand(await frage((s) => server.stelle(s, 'pruefen')));
    },
    async clips() {
      oeffneSeite('/launcher/clips');
    },
    async neuerLauncher() {
      oeffneSeite('/launcher/laden');
    },
    /** Fragt bis zu einer Minute nach, ob der Clip da ist. */
    async probeclip(warte: unknown = 5000) {
      for (let i = 0; i < 13; i++) {
        const antwort = await frage((s) => server.stelle(s, 'probeclip')).catch((fehler) => {
          if (fehler instanceof Abgelehnt) void holeStand().catch(() => {});
          throw fehler;
        });
        if ('name' in antwort) return nimmStand(antwort);
        await new Promise((r) => setTimeout(r, typeof warte === 'number' ? warte : 5000));
      }
      throw new Error('Twitch hat den Clip nicht fertiggestellt. Bitte versuche es in ein paar Minuten noch einmal.');
    },
    async suche() {
      setzeOrdner(findeSpiel());
      if (!ordner) throw new Error('WoW: Forever wurde nicht gefunden. Wähle den Ordner bitte selbst aus.');
      await pflegeAddon();
    },
    async installiere() {
      await pflegeAddon();
    },
    async problem(text: unknown) {
      const s = sicht();
      const lage = [`Launcher ${fassung}`, `Addon ${s.addon.fassung ?? 'keins'} (${s.addon.stand})`, `Anzeige ${s.ampel.farbe}: ${s.ampel.titel}`, `Spielordner ${ordner ? 'gefunden' : 'fehlt'}`, `offen ${s.offen}`];
      await frage((k) => server.stelle(k, 'problem', { text, protokoll: [...lage, '', ...protokoll].join('\n').slice(-20_000) }));
    },
    async uebergehe(schritt: unknown) {
      const a = ablage.lies();
      if (typeof schritt === 'string' && !a.uebergangen.includes(schritt)) ablage.setze({ uebergangen: [...a.uebergangen, schritt] });
      sage();
    },
    async fertig() {
      ablage.setze({ eingerichtet: true });
      sage();
    },
  };

  const kern = {
    sicht,
    beobachte: (z: () => void) => void zuhoerer.add(z),
    taten,
    merke,
    waehle(neu: string) {
      setzeOrdner(neu);
      return pflegeAddon();
    },
    /** Läuft alle zwei Sekunden, solange im Browser bestätigt wird. */
    async warteAufAnmeldung(): Promise<void> {
      const a = anmeldung;
      if (!a) return;
      if (uhr() > a.bis) {
        anmeldung = undefined;
        return sage();
      }
      let neu: Stand;
      try {
        neu = await server.stand(a.schluessel, { fassung, addon: null });
      } catch {
        return;
      }
      if (anmeldung !== a) return;
      anmeldung = undefined;
      await ablage.setzeSchluessel(a.schluessel);
      const vorig = ablage.lies();
      // Auf demselben Rechner hat sich jemand anderes angemeldet: Was vom vorigen Mitglied wartet, gehört nicht zu ihm.
      if (vorig.konto !== undefined && vorig.konto !== neu.nummer) ablage.setze({ offen: [], charaktere: null, gesendet: [...vorig.gesendet, ...vorig.offen.map((e) => e.id)], uebergangen: [], eingerichtet: false });
      ablage.setze({ konto: neu.nummer });
      verbindung = 'gut';
      merke('Angemeldet');
      nimmStand(neu);
      await pflegeAddon();
      void sende();
    },
    /** Schaut ins Spiel: neue Daten, läuft es noch? */
    async schaue(): Promise<void> {
      if (!ordner) return;
      waechter(ordner);
      const a = ablage.lies();
      if ((a.offen.length || a.charaktere) && uhr() >= ruheBis) await sende();
    },
    async schaueNachSpiel(): Promise<void> {
      const vorher = laeuft;
      laeuft = await laeuftSpiel();
      sage();
      if (vorher && !laeuft) await pflegeAddon();
    },
    /** Fragt den Server nach Neuigkeiten und holt nach, was liegen blieb. */
    async gleicheAb(): Promise<void> {
      // Das Spiel wurde verschoben oder gelöscht.
      if (ordner && !existsSync(ordner)) setzeOrdner(undefined);
      if (!ordner) setzeOrdner(findeSpiel());
      if (!ablage.schluessel()) return;
      try {
        await holeStand();
      } catch {
        return;
      }
      await pflegeAddon();
      await sende();
      await pflegeSelbst();
    },
    /** Eine neue Fassung liegt bereit, und gerade ist nichts unterwegs. Ein Neustart stört niemanden. */
    darfNeuStarten: (): boolean => !!bereit && bereit !== hing && !laeuft && !anmeldung && !installierend && !sendend,
  };
  return kern;
}
export type Kern = ReturnType<typeof erstelleKern>;
