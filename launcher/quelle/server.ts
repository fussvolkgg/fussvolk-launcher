import { createHash } from 'node:crypto';
import type { Charakter, Ereignis } from './spieldaten.ts';

/** Anfragen an unseren Server. Gegenstelle ist server/launcher.ts. */

export interface Stand {
  name: string;
  jetzt: number;
  freischaltcode: string;
  addon: { fassung: string; unterschrift: string; groesse: number } | null;
  /** Neueste Fassung des Launchers. */
  launcher?: string | null;
  /** Mit diesem unterschriebenen Paket aktualisiert sich der Launcher selbst. */
  programm?: { fassung: string; unterschrift: string; groesse: number; huelle: number } | null;
  fertig: { regeln: boolean; discord?: boolean; clips: boolean; aufzeichnung: boolean; tonspur: boolean; probeclip: boolean };
  probeclip: string | null;
  bedingungen: string[];
  zustimmungen: [string, string][];
  gestartet: boolean;
  charakter: { name: string; klasse: string; stufe: number } | null;
  gemeldet: { name: string; gilde: boolean; regeln: boolean } | null;
  gefallen: { name: string; klasse: string; stufe: number; zone: string; ursache: string; zeitpunkt: number; clip?: number } | null;
  /** Name, den das Mitglied selbst auf der Website eingetragen hat. */
  eingetragen?: string | null;
  tode: number;
  live: number | null;
  glut: number | null;
  basar: boolean;
  /** Gehört zum Team und darf im Addon ohne Gilde testen. */
  team?: boolean;
  termin: { titel: string; beginn: number } | null;
  uebertragen: number | null;
  startklar: boolean;
  nummer: number;
  addons: [string, string][];
  seiten: { meine: string; regelwerk: string };
}

/** Der Server hat geantwortet und Nein gesagt. Alles andere gilt als keine Verbindung. */
export class Abgelehnt extends Error {
  readonly status: number;
  constructor(status: number, satz: string) {
    super(satz);
    this.status = status;
  }
}
const UNERREICHBAR = 'Der Server ist gerade nicht erreichbar. Bitte prüfe deine Internetverbindung.';

export function erstelleServer(adresse: string, hole: typeof fetch = fetch) {
  const rufe = async (pfad: string, schluessel: string | undefined, inhalt?: object): Promise<Response> => {
    let antwort: Response;
    try {
      antwort = await hole(`${adresse}/launcher/${pfad}`, {
        method: inhalt ? 'POST' : 'GET',
        headers: { ...(schluessel ? { Authorization: `Bearer ${schluessel}` } : {}), ...(inhalt ? { 'Content-Type': 'application/json' } : {}) },
        ...(inhalt ? { body: JSON.stringify(inhalt) } : {}),
        redirect: 'error',
        signal: AbortSignal.timeout(inhalt ? 20_000 : 120_000),
      });
    } catch {
      throw new Error(UNERREICHBAR);
    }
    if (antwort.ok) return antwort;
    // Nur eine Antwort in unserer Form zählt. Ein Hotelnetz oder eine Störung davor darf niemanden abmelden.
    const satz = await antwort.json().then((a: { fehler?: unknown }) => a.fehler, () => undefined);
    if (typeof satz !== 'string' || (antwort.status >= 500 && antwort.status !== 503)) throw new Error(UNERREICHBAR);
    throw new Abgelehnt(antwort.status, satz);
  };
  const json = async <T>(antwort: Response): Promise<T> => {
    try {
      return (await antwort.json()) as T;
    } catch {
      throw new Error(UNERREICHBAR);
    }
  };
  const lade = async (was: 'addon' | 'programm', schluessel: string): Promise<Buffer> => {
    const antwort = await rufe(was, schluessel);
    try {
      return Buffer.from(await antwort.arrayBuffer());
    } catch {
      throw new Error(UNERREICHBAR);
    }
  };
  return {
    /** Verschickt wird nur die Prüfsumme des Schlüssels. */
    beginne: async (schluessel: string) => json<{ code: string; adresse: string }>(await rufe('beginnen', undefined, { schluessel: createHash('sha256').update(schluessel).digest('base64url') })),
    stand: async (schluessel: string, lage: { fassung: string; addon: string | null }) => json<Stand>(await rufe('stand', schluessel, lage)),
    meldungen: async (schluessel: string, ereignisse: Ereignis[], charaktere: Charakter[]) => json<{ erledigt: string[] }>(await rufe('meldungen', schluessel, { ereignisse, charaktere })),
    addon: (schluessel: string) => lade('addon', schluessel),
    programm: (schluessel: string) => lade('programm', schluessel),
    stelle: async (schluessel: string, was: 'zustimmen' | 'tonspur' | 'pruefen' | 'probeclip' | 'problem', inhalt: object = {}) => json<Stand>(await rufe(was, schluessel, inhalt)),
    abmelden: async (schluessel: string) => void (await rufe('abmelden', schluessel, {})),
  };
}
export type Server = ReturnType<typeof erstelleServer>;
