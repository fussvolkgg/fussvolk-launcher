/** Liest die Dateien, in denen WoW die Daten der Addons ablegt, und schreibt kleine Tabellen für unser Addon. Es wird nie etwas ausgeführt. */

export type Wert = string | number | boolean | null | Tabelle;
export type Tabelle = Map<string | number, Wert>;

const WORT = /[A-Za-z_]\w*/y;
const ZAHL = /[+-]?(?:0x[\da-f]+|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|inf|nan)/iy;
const LUECKE = /(?:\s+|--[^\n]*)*/y;

/** Wirft, sobald etwas nicht passt, etwa bei einer halb geschriebenen Datei. */
export function liesLua(text: string): Record<string, Wert> {
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const fehler = (was: string): never => {
    throw new Error(`Die Datei ist nicht lesbar: ${was} an Stelle ${i}.`);
  };
  const nimm = (muster: RegExp): string => {
    muster.lastIndex = i;
    const treffer = muster.exec(text)?.[0] ?? '';
    i += treffer.length;
    return treffer;
  };
  const luecke = () => void nimm(LUECKE);
  const erwarte = (zeichen: string) => {
    luecke();
    if (text[i] !== zeichen) fehler(`${zeichen} fehlt`);
    i++;
  };

  function zeichenkette(): string {
    const ende = text[i++]!;
    // Zahlen nach einem Schrägstrich sind einzelne Bytes, deshalb wird erst am Ende daraus Text.
    const teile: Buffer[] = [];
    let ab = i;
    const bisHier = () => teile.push(Buffer.from(text.slice(ab, i), 'utf8'));
    for (;;) {
      const c = text[i];
      if (c === undefined) fehler('eine Zeichenkette hört nicht auf');
      if (c === ende) break;
      if (c !== '\\') {
        i++;
        continue;
      }
      bisHier();
      i++;
      const zahl = nimm(/\d{1,3}/y);
      if (zahl) teile.push(Buffer.from([Number(zahl) & 255]));
      else {
        const z = text[i++] ?? fehler('eine Zeichenkette hört nicht auf');
        teile.push(Buffer.from(({ n: '\n', r: '\r', t: '\t' } as Record<string, string>)[z] ?? z, 'utf8'));
      }
      ab = i;
    }
    bisHier();
    i++;
    return Buffer.concat(teile).toString('utf8');
  }

  function wert(tiefe: number): Wert {
    luecke();
    const c = text[i];
    if (c === '{') return tabelle(tiefe + 1);
    if (c === '"' || c === "'") return zeichenkette();
    const zahl = nimm(ZAHL);
    if (zahl) return Number(zahl);
    const wort = nimm(WORT);
    if (wort === 'true' || wort === 'false') return wort === 'true';
    return wort === 'nil' ? null : fehler('ein Wert fehlt');
  }

  function tabelle(tiefe: number): Tabelle {
    if (tiefe > 50) fehler('zu tief verschachtelt');
    const t: Tabelle = new Map();
    let naechste = 1;
    i++;
    for (;;) {
      luecke();
      if (text[i] === '}') break;
      if (text[i] === '[') {
        i++;
        const schluessel = wert(tiefe);
        erwarte(']');
        erwarte('=');
        if (typeof schluessel !== 'string' && typeof schluessel !== 'number') return fehler('ein Name fehlt');
        t.set(schluessel, wert(tiefe));
      } else {
        const ab = i;
        const name = nimm(WORT);
        luecke();
        if (name && text[i] === '=') {
          i++;
          t.set(name, wert(tiefe));
        } else {
          i = ab;
          t.set(naechste++, wert(tiefe));
        }
      }
      luecke();
      if (text[i] === ',' || text[i] === ';') i++;
      else if (text[i] !== '}') fehler('} fehlt');
    }
    i++;
    return t;
  }

  const alles: Record<string, Wert> = {};
  for (luecke(); i < text.length; luecke()) {
    const name = nimm(WORT) || fehler('ein Name fehlt');
    erwarte('=');
    alles[name] = wert(0);
  }
  return alles;
}

export const alsTabelle = (w: Wert | undefined): Tabelle => (w instanceof Map ? w : new Map());
/** Die durchgezählten Einträge der Reihe nach. */
export const alsListe = (w: Wert | undefined): Wert[] => [...alsTabelle(w)].filter(([k]) => typeof k === 'number').sort(([a], [b]) => Number(a) - Number(b)).map(([, v]) => v);

/** Schreibt eine flache Tabelle. Alles außer einfachen Zeichen wird umschrieben, damit nie etwas anderes daraus wird als Text. */
export function schreibeLua(name: string, werte: Record<string, string | number | boolean | null | undefined>): string {
  const text = (w: string) => `"${[...Buffer.from(w, 'utf8')].map((b) => (b >= 32 && b < 127 && b !== 34 && b !== 92 ? String.fromCharCode(b) : `\\${String(b).padStart(3, '0')}`)).join('')}"`;
  const zeilen = Object.entries(werte).flatMap(([k, w]) => {
    // Die Werte kommen vom Server. Alles außer Text, Zahl und Ja oder Nein fällt weg, sonst könnte dort Programmcode für das Addon stehen.
    const wert = typeof w === 'string' ? text(w) : typeof w === 'number' ? String(Number.isFinite(w) ? w : 0) : typeof w === 'boolean' ? String(w) : undefined;
    return wert === undefined ? [] : [`\t${k} = ${wert},`];
  });
  return `-- Vom FUSSVOLK Launcher geschrieben, wird immer wieder ersetzt.\n${name} = {\n${zeilen.join('\n')}\n}\n`;
}
