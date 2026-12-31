import { existsSync, readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { dirname, join } from 'node:path';

/** Findet WoW: Forever. Gelesen wird nur, wo Battle.net es vermerkt hat und ob der Ordner wirklich dazu gehört. */

/** So heißt das Spiel bei Battle.net (Vermerk und .flavor.info, nachgesehen an einer Installation am 27.12.2026). */
const PRODUKT = 'wowf';
const ORDNER = '_forever_';

/** Liest die Felder einer Protobuf-Nachricht, soweit wir sie brauchen: Nummer und Inhalt der Felder mit fester Länge. */
function felder(daten: Buffer): [number, Buffer][] {
  const gefunden: [number, Buffer][] = [];
  let i = 0;
  const zahl = () => {
    let wert = 0;
    for (let schub = 0; schub < 56; schub += 7) {
      const b = daten[i++];
      if (b === undefined) throw new Error('unvollständig');
      wert += (b & 127) * 2 ** schub;
      if (b < 128) return wert;
    }
    throw new Error('zu lang');
  };
  while (i < daten.length) {
    const kopf = zahl();
    const art = kopf & 7;
    if (art === 0) zahl();
    else if (art === 1) i += 8;
    else if (art === 5) i += 4;
    else if (art === 2) {
      const laenge = zahl();
      if (i + laenge > daten.length) throw new Error('unvollständig');
      gefunden.push([kopf >>> 3, daten.subarray(i, i + laenge)]);
      i += laenge;
    } else throw new Error('unbekannt');
  }
  return gefunden;
}

/** Stammordner von WoW laut product.db. Passt der Aufbau nicht mehr, wird anders gesucht. */
export function ausVermerk(daten: Buffer): string | undefined {
  try {
    for (const [nr, eintrag] of felder(daten)) {
      if (nr !== 1) continue;
      const teile = felder(eintrag);
      const text = (n: number) => teile.find(([f]) => f === n)?.[1];
      if (text(1)?.toString() !== PRODUKT && text(2)?.toString() !== PRODUKT) continue;
      const einstellungen = text(3);
      const pfad = einstellungen && felder(einstellungen).find(([f]) => f === 1)?.[1].toString();
      if (pfad) return pfad;
    }
  } catch {
    // Unlesbar heißt: nicht gefunden.
  }
  return undefined;
}

/** Ist das der Ordner von WoW: Forever? */
export function istForever(ordner: string): boolean {
  try {
    return existsSync(join(ordner, 'Wow.exe')) && readFileSync(join(ordner, '.flavor.info'), 'utf8').split(/\r?\n/)[1]?.trim() === PRODUKT;
  } catch {
    return false;
  }
}

/** Nimmt auch den Ordner darüber oder darunter an, wenn jemand sich beim Auswählen vertut. */
export function ausAuswahl(ordner: string): string | undefined {
  if (istForever(join(ordner, ORDNER))) return join(ordner, ORDNER);
  if (istForever(join(ordner, 'World of Warcraft', ORDNER))) return join(ordner, 'World of Warcraft', ORDNER);
  for (let o = ordner, i = 0; i < 6; i++, o = dirname(o)) {
    if (istForever(o)) return o;
    if (istForever(join(o, ORDNER))) return join(o, ORDNER);
  }
  return undefined;
}

export function findeSpiel(umgebung: NodeJS.ProcessEnv = process.env): string | undefined {
  const vermerk = join(umgebung.ProgramData ?? 'C:\\ProgramData', 'Battle.net', 'Agent', 'product.db');
  let stamm: string | undefined;
  try {
    stamm = ausVermerk(readFileSync(vermerk));
  } catch {
    // Battle.net ist nicht an der üblichen Stelle.
  }
  const orte = [
    stamm,
    ...[umgebung['ProgramFiles(x86)'], umgebung.ProgramFiles].flatMap((p) => (p ? [join(p, 'World of Warcraft'), join(p, 'Battle.net', 'World of Warcraft')] : [])),
    ...[...'CDEFGH'].flatMap((l) => ['World of Warcraft', 'Games\\World of Warcraft', 'Spiele\\World of Warcraft', 'Battle.net\\World of Warcraft'].map((o) => `${l}:\\${o}`)),
  ];
  return orte.flatMap((o) => (o ? [join(o, ORDNER)] : [])).find(istForever);
}

/** So startet auch die Verknüpfung, die Battle.net selbst anlegt. */
export function startbefehl(spiel: string): { datei: string; angaben: string[] } | undefined {
  const datei = join(dirname(spiel), 'World of Warcraft Launcher.exe');
  return existsSync(datei) ? { datei, angaben: [`--productcode=${PRODUKT}`] } : undefined;
}

/** Läuft gerade WoW? Lässt sich das nicht sagen, gilt es als laufend: Dann wartet eine Aktualisierung lieber. */
export function laeuftSpiel(): Promise<boolean> {
  return new Promise((antwort) => {
    // Mit vollem Pfad, sonst könnte Windows ein gleichnamiges Programm aus dem Startordner nehmen.
    execFile(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tasklist.exe'), ['/FI', 'IMAGENAME eq Wow.exe', '/NH', '/FO', 'CSV'], { windowsHide: true, timeout: 10_000 }, (fehler, aus) => antwort(fehler ? true : /"Wow\.exe"/i.test(aus)));
  });
}
