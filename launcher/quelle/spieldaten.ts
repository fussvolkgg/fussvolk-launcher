import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { alsListe, alsTabelle, liesLua, type Tabelle } from './lua.ts';

/** Liest, was unser Addon gespeichert hat. WoW schreibt die Datei beim Neuladen und beim Ausloggen. */

export interface Charakter {
  name: string;
  klasse: string;
  volk: string;
  stufe: number;
  seit: number;
  gesehen: number;
  gilde: boolean;
  regeln: boolean;
}
export interface Ereignis {
  id: string;
  art: 'tod' | 'zeuge' | 'stufe' | 'dungeon';
  name: string;
  zeit: number;
  [feld: string]: string | number | boolean | null;
}
export interface Spielstand {
  charaktere: Charakter[];
  ereignisse: Ereignis[];
}

/** Alle Dateien unseres Addons, eine je WoW-Konto. */
export function findeDateien(spiel: string): string[] {
  const konten = join(spiel, 'WTF', 'Account');
  try {
    return readdirSync(konten, { withFileTypes: true })
      .filter((k) => k.isDirectory())
      .map((k) => join(konten, k.name, 'SavedVariables', 'Fussvolk.lua'))
      .filter((d) => statSync(d, { throwIfNoEntry: false })?.isFile());
  } catch {
    return [];
  }
}

const text = (t: Tabelle, feld: string) => (typeof t.get(feld) === 'string' ? (t.get(feld) as string).slice(0, 80) : '');
const zahl = (t: Tabelle, feld: string) => {
  const w = t.get(feld);
  return typeof w === 'number' && Number.isFinite(w) ? Math.floor(w) : 0;
};

export function deute(inhalt: string): Spielstand {
  const db = alsTabelle(liesLua(inhalt).FussvolkDB);
  const ereignisse: Ereignis[] = [];
  for (const d of alsListe(db.get('deaths')).map(alsTabelle)) {
    if (!text(d, 'id') || d.get('test')) continue;
    ereignisse.push({
      id: `${d.get('source') === 'self' ? 'tod' : 'zeuge'}-${text(d, 'id')}`,
      art: d.get('source') === 'self' ? 'tod' : 'zeuge',
      name: text(d, 'name'), zeit: zahl(d, 'ts'), klasse: text(d, 'class'), volk: text(d, 'race'), stufe: zahl(d, 'level'), zone: text(d, 'zone'), ursache: text(d, 'killer'),
      gespielt: zahl(d, 'played'), spruch: text(d, 'grabspruch'), karte: zahl(d, 'map'), x: zahl(d, 'x'), y: zahl(d, 'y'), ...(d.get('ohneGilde') === true ? { probe: true } : {}),
    });
  }
  for (const [name, liste] of alsTabelle(db.get('glutLogs'))) {
    for (const e of alsListe(liste).map(alsTabelle)) {
      const art = e.get('kind') === 'level' ? 'stufe' : e.get('kind') === 'dungeon' ? 'dungeon' : undefined;
      if (!art) continue;
      const wert = art === 'stufe' ? zahl(e, 'value') : text(e, 'value');
      ereignisse.push({ id: `${art}-${name}-${zahl(e, 'ts')}-${wert}`, art, name: String(name), zeit: zahl(e, 'ts'), wert });
    }
  }
  const charaktere = [...alsTabelle(db.get('charaktere'))].map(([name, w]) => {
    const c = alsTabelle(w);
    return { name: String(name), klasse: text(c, 'klasse'), volk: text(c, 'volk'), stufe: zahl(c, 'stufe'), seit: zahl(c, 'seit'), gesehen: zahl(c, 'gesehen'), gilde: c.get('gilde') === true, regeln: c.get('regeln') === true };
  });
  return { charaktere, ereignisse: ereignisse.sort((a, b) => a.zeit - b.zeit) };
}

/** Sieht nach, ob WoW etwas Neues geschrieben hat. Eine halb geschriebene Datei wird beim nächsten Mal erneut gelesen. */
export function erstelleWaechter(melde: (stand: Spielstand) => void) {
  const gelesen = new Map<string, string>();
  const zuvor = new Map<string, string>();
  return (spiel: string): void => {
    for (const datei of findeDateien(spiel)) {
      const s = statSync(datei, { throwIfNoEntry: false });
      if (!s) continue;
      const marke = `${s.mtimeMs}/${s.size}`;
      // Erst lesen, wenn sich die Datei seit dem letzten Blick nicht mehr verändert hat.
      const ruhig = zuvor.get(datei) === marke;
      zuvor.set(datei, marke);
      if (!ruhig || gelesen.get(datei) === marke) continue;
      let stand;
      try {
        stand = deute(readFileSync(datei, 'utf8'));
      } catch {
        continue;
      }
      gelesen.set(datei, marke);
      melde(stand);
    }
  };
}
