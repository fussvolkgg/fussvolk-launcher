import { createHash, createPublicKey, sign, verify, type KeyObject } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { schreibeLua } from './lua.ts';

/** Packt, prüft und installiert unser Addon. Angefasst wird nur unser eigener Ordner unter Interface/AddOns. */

export const NAME = 'Fussvolk';
/** Diese Datei schreibt der Launcher für das Addon. Sie gehört nicht zum Paket. */
export const NACHRICHT = 'Launcher.lua';
const GROESSTE = 60_000_000;
const PFAD = /^(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*$/;
/** Nur was ein Addon braucht, nie ein Programm. */
const ARTEN = /\.(?:lua|toc|xml|tga|blp|ttf|ogg|mp3|txt)$/;
const FASSUNG = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

/** Größer als null, wenn `a` die neuere Fassung ist. */
export function vergleiche(a: string, b: string): number {
  const [x, y] = [a.split('.').map(Number), b.split('.').map(Number)];
  return x[0]! - y[0]! || x[1]! - y[1]! || x[2]! - y[2]!;
}

export interface Paket {
  fassung: string;
  /** Wer dieses Paket kennt, nimmt nichts Älteres mehr an. So kann auch ein übernommener Server keine zurückgezogene Fassung unterschieben. */
  mindest: string;
  dateien: Map<string, Buffer>;
}

export function packe(ordner: string, fassung: string, mindest?: string): Buffer {
  const dateien = new Map<string, Buffer>();
  for (const e of readdirSync(ordner, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const pfad = join(e.parentPath, e.name).slice(ordner.length + 1).replaceAll('\\', '/');
    dateien.set(pfad, readFileSync(join(ordner, pfad)));
  }
  return packeDateien('addon', dateien, fassung, mindest);
}
/** Die Art steht mit im Paket, damit ein Addon nie als Programm durchgeht. */
export const packeDateien = (art: 'addon' | 'launcher', dateien: Map<string, Buffer>, fassung: string, mindest = '0.0.0'): Buffer =>
  gzipSync(JSON.stringify({ art, fassung, mindest, dateien: Object.fromEntries([...dateien].sort(([a], [b]) => (a < b ? -1 : 1)).map(([pfad, daten]) => [pfad, daten.toString('base64')])) }), { level: 9 });
export const unterschreibe = (paket: Buffer, geheim: KeyObject): string => sign(null, paket, geheim).toString('base64');

/** Öffnet ein Paket nur, wenn es von uns unterschrieben ist und die erwartete Fassung enthält. */
export function oeffne(paket: Buffer, unterschrift: string, oeffentlich: string, fassung: string): Paket {
  const inhalt = oeffnePaket('addon', ARTEN, paket, unterschrift, oeffentlich, fassung);
  if (!inhalt.dateien.has(`${NAME}.toc`)) throw new Error('Das Paket ist unvollständig.');
  return inhalt;
}
export function oeffnePaket(art: 'addon' | 'launcher', arten: RegExp, paket: Buffer, unterschrift: string, oeffentlich: string, fassung: string): Paket {
  const schluessel = createPublicKey({ key: Buffer.from(oeffentlich, 'base64'), format: 'der', type: 'spki' });
  if (!verify(null, paket, schluessel, Buffer.from(unterschrift, 'base64'))) throw new Error('Die Unterschrift stimmt nicht. Es wurde nichts verändert.');
  const inhalt = JSON.parse(gunzipSync(paket, { maxOutputLength: GROESSTE }).toString('utf8')) as { art: string; fassung: string; mindest: string; dateien: Record<string, string> };
  if (inhalt.art !== art || inhalt.fassung !== fassung || !FASSUNG.test(fassung) || !FASSUNG.test(inhalt.mindest)) throw new Error('Das Paket passt nicht zur angekündigten Fassung.');
  const dateien = new Map<string, Buffer>();
  for (const [pfad, daten] of Object.entries(inhalt.dateien)) {
    if (!PFAD.test(pfad) || !arten.test(pfad)) throw new Error('Das Paket enthält einen unerlaubten Pfad.');
    dateien.set(pfad, Buffer.from(daten, 'base64'));
  }
  return { fassung, mindest: inhalt.mindest, dateien };
}

export const pruefsumme = (dateien: Iterable<[string, Buffer]>): string => {
  const h = createHash('sha256');
  for (const [pfad, daten] of [...dateien].sort(([a], [b]) => (a < b ? -1 : 1))) h.update(`${pfad}\0${daten.length}\0`).update(daten);
  return h.digest('hex');
};

const orte = (spiel: string) => {
  const addons = join(spiel, 'Interface', 'AddOns');
  // Ordner mit Punkt im Namen haben keine passende .toc, WoW übergeht sie.
  return { addons, ziel: join(addons, NAME), neu: join(addons, `${NAME}.neu`), alt: join(addons, `${NAME}.alt`) };
};
const weg = (ordner: string) => rmSync(ordner, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

/** Räumt nach einem Abbruch auf: Fehlt das Addon, kommt der alte Stand zurück. */
export function raeumeAuf(spiel: string): void {
  const { ziel, neu, alt } = orte(spiel);
  if (existsSync(alt)) existsSync(ziel) ? weg(alt) : renameSync(alt, ziel);
  if (existsSync(neu)) weg(neu);
}

/** Tauscht den ganzen Ordner in einem Schritt. Klappt etwas nicht, bleibt der alte Stand. */
export function installiere(spiel: string, paket: Paket): void {
  const { ziel, neu, alt } = orte(spiel);
  raeumeAuf(spiel);
  for (const [pfad, daten] of paket.dateien) {
    mkdirSync(dirname(join(neu, pfad)), { recursive: true });
    writeFileSync(join(neu, pfad), daten);
  }
  const nachricht = join(ziel, NACHRICHT);
  if (existsSync(nachricht)) writeFileSync(join(neu, NACHRICHT), readFileSync(nachricht));
  if (existsSync(ziel)) renameSync(ziel, alt);
  try {
    renameSync(neu, ziel);
  } catch (fehler) {
    if (existsSync(alt)) renameSync(alt, ziel);
    weg(neu);
    throw fehler;
  }
  try {
    weg(alt);
  } catch {
    // Wird beim nächsten Mal aufgeräumt.
  }
}

/** Was gerade installiert ist. Die Prüfsumme zeigt, ob eine Datei fehlt oder verändert ist. */
export function leseInstalliert(spiel: string): { fassung: string; summe: string } | undefined {
  const { ziel } = orte(spiel);
  try {
    const dateien: [string, Buffer][] = [];
    for (const e of readdirSync(ziel, { recursive: true, withFileTypes: true })) {
      if (!e.isFile()) continue;
      const pfad = join(e.parentPath, e.name).slice(ziel.length + 1).replaceAll('\\', '/');
      if (pfad !== NACHRICHT) dateien.push([pfad, readFileSync(join(ziel, pfad))]);
    }
    const toc = dateien.find(([p]) => p === `${NAME}.toc`)?.[1].toString('utf8') ?? '';
    return { fassung: /^## Version:\s*(\S+)/m.exec(toc)?.[1] ?? '', summe: pruefsumme(dateien) };
  } catch {
    return undefined;
  }
}

/** Gibt dem Addon Freischaltcode, Glut und alles Weitere vom Server mit. Es liest das beim nächsten Laden. Liefert, ob sich etwas geändert hat. */
export function hinterlasse(spiel: string, werte: Parameters<typeof schreibeLua>[1]): boolean {
  const { ziel } = orte(spiel);
  const datei = join(ziel, NACHRICHT);
  if (!existsSync(ziel)) return false;
  const text = schreibeLua('FussvolkLauncher', werte);
  if (existsSync(datei) && readFileSync(datei, 'utf8') === text) return false;
  writeFileSync(`${datei}.neu`, text);
  renameSync(`${datei}.neu`, datei);
  return true;
}
