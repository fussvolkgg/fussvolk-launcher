import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { oeffnePaket, vergleiche } from './addon.ts';

/**
 * Damit hält sich der Launcher selbst aktuell. Ausgetauscht wird unser eigener Teil (quelle, fenster, bild, mit), etwa ein MB.
 * Das Grundgerüst darunter (Electron und start.ts) bleibt, wie es geladen wurde. Braucht eine Fassung ein neueres, steigt `huelle` in package.json, und der Launcher verweist auf den Download.
 *
 * Auch ältere Grundgerüste lesen diese Ablage. Ihr Aufbau darf sich deshalb nur ändern, wenn auch `huelle` steigt.
 */

const ARTEN = /^(?:package\.json|(?:quelle|fenster|bild|mit)\/.+\.(?:ts|cjs|js|html|css|webp|woff2|ico|png))$/;
/** So oft darf eine Fassung starten, ohne dass ihr Fenster je erscheint. */
export const VERSUCHE = 3;

interface Merker {
  /** Die Fassung, die beim nächsten Start gilt. */
  neu?: { fassung: string; unterschrift: string; versuche: number };
  /** Startete nicht und wird nicht noch einmal geladen. */
  schlecht?: string;
}

/** Öffnet ein Paket des Launchers nur mit unserer Unterschrift. Liefert auch, welches Grundgerüst es braucht. */
export function oeffneProgramm(paket: Buffer, unterschrift: string, oeffentlich: string, fassung: string) {
  const { dateien } = oeffnePaket('launcher', ARTEN, paket, unterschrift, oeffentlich, fassung);
  const angaben = JSON.parse(dateien.get('package.json')?.toString('utf8') ?? '{}') as { version?: unknown; huelle?: unknown };
  if (angaben.version !== fassung || !Number.isInteger(angaben.huelle) || !dateien.has('quelle/haupt.ts')) throw new Error('Das Paket ist unvollständig.');
  return { fassung, huelle: angaben.huelle as number, dateien };
}

/** `fassung` ist die laufende, `huelle` die Nummer des Grundgerüsts, das geladen wurde. */
export function erstelleSelbst({ ordner, fassung, huelle, schluessel }: { ordner: string; fassung: string; huelle: number; schluessel: string }) {
  const datei = join(ordner, 'stand.json');
  const lies = (): Merker => {
    try {
      return JSON.parse(readFileSync(datei, 'utf8')) as Merker;
    } catch {
      return {};
    }
  };
  const lege = (ziel: string, inhalt: Buffer | string) => {
    mkdirSync(dirname(ziel), { recursive: true });
    writeFileSync(`${ziel}.neu`, inhalt);
    renameSync(`${ziel}.neu`, ziel);
  };
  const schreibe = (m: Merker) => lege(datei, JSON.stringify(m));
  /** Der Fassung im Merker nur trauen, wenn sie wirklich eine ist, sie wird Teil eines Pfads. */
  const wartet = ({ neu }: Merker) => (neu && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(neu.fassung) && vergleiche(neu.fassung, fassung) > 0 ? neu : undefined);

  return {
    huelle,
    /** Beim Start: der Ordner der neueren Fassung, oder nichts, wenn die geladene gilt. Die Unterschrift wird jedes Mal geprüft. */
    starte(): string | undefined {
      const m = lies();
      const neu = wartet(m);
      const ziel = neu && join(ordner, neu.fassung);
      try {
        for (const n of readdirSync(ordner)) if (n !== 'stand.json' && n !== neu?.fassung && n !== `${neu?.fassung}.paket`) rmSync(join(ordner, n), { recursive: true, force: true });
      } catch {
        // Noch keiner da, oder Windows hält etwas fest. Beim nächsten Start noch einmal.
      }
      if (!neu || !ziel) return undefined;
      try {
        if (neu.versuche >= VERSUCHE) throw new Error('startet nicht');
        const paket = oeffneProgramm(readFileSync(`${ziel}.paket`), neu.unterschrift, schluessel, neu.fassung);
        if (paket.huelle > huelle) throw new Error('braucht ein neueres Grundgerüst');
        for (const [pfad, soll] of paket.dateien) {
          let ist: Buffer | undefined;
          try {
            ist = readFileSync(join(ziel, pfad));
          } catch {}
          if (!ist?.equals(soll)) lege(join(ziel, pfad), soll);
        }
        schreibe({ ...m, neu: { ...neu, versuche: neu.versuche + 1 } });
        return ziel;
      } catch (fehler) {
        // Volle Platte oder ein Virenscanner sagen nichts über die Fassung. Beim nächsten Start noch einmal.
        if (!(fehler as NodeJS.ErrnoException).code) {
          try {
            schreibe({ schlecht: neu.fassung });
          } catch {}
        }
        return undefined;
      }
    },
    /** Das Fenster steht. Damit gilt die laufende Fassung als gut. */
    gesund(): void {
      const m = lies();
      if (m.neu?.fassung !== fassung || !m.neu.versuche) return;
      try {
        schreibe({ ...m, neu: { ...m.neu, versuche: 0 } });
      } catch {
        // Das Fenster fragt oft genug.
      }
    },
    /** Liegt eine neuere Fassung bereit, gilt sie ab dem nächsten Start. */
    bereit: (): string | undefined => wartet(lies())?.fassung,
    /** Lässt sich diese Fassung von selbst einspielen? */
    passt: (neu: { fassung: string; huelle: number }): boolean => neu.huelle <= huelle && lies().schlecht !== neu.fassung,
    /** Prüft ein geladenes Paket und legt es für den nächsten Start bereit. */
    nimm(neu: string, unterschrift: string, paket: Buffer): void {
      if (vergleiche(neu, fassung) <= 0) throw new Error('Diese Fassung ist nicht neuer.');
      if (oeffneProgramm(paket, unterschrift, schluessel, neu).huelle > huelle) throw new Error('Diese Fassung braucht ein neueres Grundgerüst.');
      lege(join(ordner, `${neu}.paket`), paket);
      schreibe({ ...lies(), neu: { fassung: neu, unterschrift, versuche: 0 } });
    },
  };
}
export type Selbst = ReturnType<typeof erstelleSelbst>;
