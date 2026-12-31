import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Stand } from './server.ts';
import type { Charakter, Ereignis } from './spieldaten.ts';

/** Was der Launcher sich merkt. */
export interface Inhalt {
  ordner: string | null;
  /** Was wir zuletzt installiert haben. Weicht der Ordner davon ab, wird er erneuert. */
  addon: { fassung: string; unterschrift: string; summe: string } | null;
  /** Ältere Fassungen des Addons nimmt der Launcher nicht mehr an. */
  mindest?: string;
  offen: Ereignis[];
  gesendet: string[];
  charaktere: Charakter[] | null;
  stand: Stand | undefined;
  uebergangen: string[];
  eingerichtet: boolean;
  /** Was von der Etappe „Startklar“ schon einmal erreicht war. */
  startklar: string[];
  /** Zu welchem Mitglied gehört, was hier noch wartet? */
  konto?: number;
  /** Einmal gesagt, dass der Launcher neben der Uhr weiterläuft. */
  erklaert?: boolean;
  fenster?: { x?: number; y?: number; width: number; height: number };
}
/** Verschlüsselt den Schlüssel so, dass ihn nur dieses Windows-Konto lesen kann. */
export interface Tresor {
  verschliesse: (text: string) => Promise<string>;
  oeffne: (text: string) => Promise<string>;
}
const LEER: Inhalt = { ordner: null, addon: null, offen: [], gesendet: [], charaktere: null, stand: undefined, uebergangen: [], eingerichtet: false, startklar: [] };

export async function erstelleAblage(datei: string, tresor: Tresor) {
  let inhalt = { ...LEER };
  let schluessel: string | null = null;
  let verschlossen: string | null = null;
  try {
    const { verschlossen: v, ...roh } = JSON.parse(readFileSync(datei, 'utf8')) as Inhalt & { verschlossen: string | null };
    inhalt = { ...LEER, ...roh };
    if (v) {
      schluessel = await tresor.oeffne(v);
      verschlossen = v;
    }
  } catch {
    // Erster Start, unlesbar oder von einem anderen Rechner kopiert: Dann meldet man sich neu an, und was im Spiel steht, wird noch einmal übertragen.
  }
  const schreibe = () => {
    mkdirSync(dirname(datei), { recursive: true });
    // Erst fertig schreiben, dann tauschen. So ist die Datei nie halb.
    writeFileSync(`${datei}.neu`, JSON.stringify({ ...inhalt, verschlossen }));
    renameSync(`${datei}.neu`, datei);
  };
  return {
    lies: (): Readonly<Inhalt> => inhalt,
    schluessel: () => schluessel,
    async setzeSchluessel(neu: string | null): Promise<void> {
      verschlossen = neu && (await tresor.verschliesse(neu));
      schluessel = neu;
      schreibe();
    },
    setze(neu: Partial<Inhalt>): void {
      inhalt = { ...inhalt, ...neu };
      schreibe();
    },
  };
}
export type Ablage = Awaited<ReturnType<typeof erstelleAblage>>;
