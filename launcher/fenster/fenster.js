// Zeichnet das Fenster aus dem, was der Launcher meldet. Alles Fremde wird entschärft.
const $ = (s) => document.querySelector(s);
class Html { constructor(t) { this.t = t; } }
const roh = (w) => (Array.isArray(w) ? w.map(roh).join('') : w instanceof Html ? w.t : w === null || w === undefined || w === false ? '' : String(w).replace(/[&<>"']/g, (z) => `&#${z.charCodeAt(0)};`));
const html = (teile, ...werte) => new Html(teile.reduce((b, t, i) => b + roh(werte[i - 1]) + t));

let sicht;
/** Was gerade läuft und was zuletzt schiefging, je Tat. */
let laeuft = '';
let fehler = '';
/** Bewusst gewählter Schritt der Einrichtung. */
let gewaehlt;
let gezeigt = '';

const knopf = (tat, text, { klasse = 'knopf', wert, laufend = 'Einen Moment …' } = {}) =>
  html`<button type="button" class="${klasse}" data-tat="${tat}"${wert === undefined ? '' : html` data-wert="${wert}"`}${laeuft ? html` disabled` : ''}>${laeuft === tat ? laufend : text}</button>`;
const problem = () => (fehler ? html`<p class="fehler" role="alert">${fehler}</p>` : '');
const rahmen = (inhalt, art = '') => html`<div class="rahmen ${art}"><div class="kasten">${inhalt}</div></div>`;
const liste = (zeilen) => html`<ol class="punkte">${zeilen.map((z) => html`<li><span>${z}</span></li>`)}</ol>`;
const klasse = (k) => `k-${k.toLowerCase().replace('ä', 'ae')}`;

const tag = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
const uhrzeit = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });
const amTag = (s) => tag.format(s * 1000);
function wann(s) {
  const d = new Date(s * 1000);
  const heute = new Date();
  const gestern = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() - 1);
  const um = `${uhrzeit.format(d)} Uhr`;
  return d.toDateString() === heute.toDateString() ? `Heute, ${um}` : d.toDateString() === gestern.toDateString() ? `Gestern, ${um}` : `${amTag(s)}, ${um}`;
}

/* Anmelden */

const anmelden = (s) => html`<div class="tor"><img src="/logo.webp" alt="" width="2026" height="855">${rahmen(html`<div class="mitte">${s.anmeldung
  ? html`<h1>Bestätige im Browser</h1><p>Dort steht derselbe Code. Danach geht es hier von selbst weiter.</p><p class="code" aria-label="Code">${s.anmeldung.code}</p>${problem()}<div class="tun">${knopf('anmelden', 'Browser erneut öffnen', { klasse: 'leicht' })}${knopf('anmeldungAbbrechen', 'Abbrechen', { klasse: 'leicht' })}</div>`
  : html`<h1>Willkommen</h1><p>Der Launcher installiert dein Addon, hält es aktuell und überträgt Tode und Fortschritt.</p>${problem()}${knopf('anmelden', 'Mit Twitch anmelden', { laufend: 'Browser wird geöffnet …' })}<p class="leise">Die Anmeldung läuft in deinem Browser. Dein Passwort sieht der Launcher nie.</p>`}</div>`, 'schmal')}</div>`;

/* Einrichtung */

const erledigt = (text) => html`<p class="erledigt"><strong>${text}</strong></p>`;
/** Ein nachgezeichneter Ausschnitt aus OBS: Die Musik liegt nicht auf Spur 2, die Twitch speichert. */
const tonspuren = html`<table class="spuren"><caption>Erweiterte Audioeigenschaften</caption><thead><tr><th scope="col">Quelle</th><th scope="col">Spur 1<span>Stream</span></th><th scope="col">Spur 2<span>Aufzeichnung</span></th></tr></thead><tbody>${[['Mikrofon', 1], ['Spiel', 1], ['Musik', 0]].map(([n, an]) => html`<tr><th scope="row">${n}</th><td><i class="an">an</i></td><td><i class="${an ? 'an' : 'aus'}">${an ? 'an' : 'aus'}</i></td></tr>`)}</tbody></table>`;

const regelwerk = () => html`<div class="tun links">${knopf('seite', 'Vollständiges Regelwerk lesen', { klasse: 'leicht', wert: 'regelwerk' })}</div>`;

const SCHRITTE = [
  {
    id: 'regeln', name: 'Bedingungen', titel: 'Bedingungen', fertig: (s) => s.stand.fertig.regeln,
    links: (s) => html`<h2>Bedingungen</h2>${liste(s.stand.bedingungen)}`,
    rechts: (s) => (s.stand.fertig.regeln
      ? html`<h2>Zugestimmt</h2>${liste(s.stand.zustimmungen.map(([, t]) => t))}${regelwerk()}`
      : html`<h2>Deine Zustimmung</h2><form data-formular="zustimmen" class="zustimmen">${s.stand.zustimmungen.map(([n, t]) => html`<label class="haken"><input type="checkbox" name="${n}" required><span>${t}</span></label>`)}${problem()}<button class="knopf"${laeuft ? html` disabled` : ''}>Zustimmen</button></form>${regelwerk()}`),
  },
  {
    id: 'discord', name: 'Discord', titel: 'Discord verbinden', satz: 'Dort trifft sich die Gilde, und dort bekommst du Hilfe.', fertig: (s) => s.stand.fertig.discord !== false,
    wege: ['„Meine Schmiede“ öffnet sich im Browser.', 'Du verbindest dort dein Discord-Konto.', 'Hier erscheint nach wenigen Sekunden der Haken.'],
    tun: () => knopf('seite', '„Meine Schmiede“ öffnen', { wert: 'meine' }), gut: 'Du bist auf dem Discord von FUSSVOLK.',
  },
  {
    id: 'clips', name: 'Clips', titel: 'Clips freigeben', satz: 'So entstehen die Clips von deinen Toden und Meilensteinen von selbst.', fertig: (s) => s.stand.fertig.clips,
    wege: ['Twitch öffnet sich im Browser und fragt nach deiner Erlaubnis.', 'Du bestätigst.', 'Hier erscheint nach wenigen Sekunden der Haken.'],
    tun: () => knopf('clips', 'Clips freigeben'), gut: 'Deine Clips sind freigegeben.',
  },
  {
    id: 'aufzeichnung', name: 'Aufzeichnung', titel: 'Übertragungen speichern', satz: 'Ohne gespeicherte Übertragung gibt es keinen Clip.', fertig: (s) => s.stand.fertig.aufzeichnung,
    wege: ['Öffne die Einstellung bei Twitch.', 'Schalte das Speichern vergangener Übertragungen ein.', 'Nach deinem nächsten Stream erscheint hier der Haken.', 'Du hast länger nicht gestreamt? Unter „Meine Schmiede“ kannst du den Schritt trotzdem abschließen.'],
    tun: () => html`${knopf('seite', 'Einstellung öffnen', { wert: 'uebertragungen' })}${knopf('pruefen', 'Jetzt prüfen', { klasse: 'leicht', laufend: 'Wird geprüft …' })}`, gut: 'Dieser Schritt ist erledigt. Lass das Speichern bei Twitch immer eingeschaltet.',
  },
  {
    id: 'tonspur', name: 'Tonspur', titel: 'Musik auf eine eigene Tonspur', satz: 'Musik mit fremden Rechten kann eine gespeicherte Übertragung stummschalten. Dann hat auch dein Clip keinen Ton.', fertig: (s) => s.stand.fertig.tonspur,
    wege: ['Öffne in OBS Einstellungen, dann Ausgabe.', 'Schalte die Twitch-VOD-Spur ein. Sie nutzt Spur 2.', 'Öffne im Menü Bearbeiten die erweiterten Audioeigenschaften.', 'Nimm bei der Musik den Haken bei Spur 2 heraus.'],
    bild: tonspuren, tun: () => knopf('tonspur', 'Ist eingestellt'), gut: 'Deine Tonspuren sind eingestellt.',
  },
  {
    id: 'spiel', name: 'Spiel und Addon', titel: 'WoW: Forever und Addon', fertig: (s) => !!s.spiel.ordner && s.addon.stand === 'aktuell',
    satz: 'Der Launcher findet das Spiel und installiert unser Addon.',
    wege: ['Das Spiel wird gesucht.', 'Das Addon wird installiert.', 'Dein Freischaltcode wird eingetragen.'],
    tun: (s) => (!s.spiel.ordner
      ? html`<p>WoW: Forever wurde nicht gefunden. Installiere es über Battle.net oder wähle den Ordner selbst aus.</p>${knopf('waehleOrdner', 'Ordner auswählen')}${knopf('suche', 'Erneut suchen', { klasse: 'leicht' })}`
      : s.addon.stand === 'fehler' ? html`<p class="fehler" role="alert">${s.addon.fehler}</p>${knopf('installiere', 'Erneut versuchen')}`
      : s.addon.stand === 'keins' ? html`<p>Das Spiel ist gefunden. Das Addon wird von selbst installiert, sobald es freigegeben ist.</p>`
      : s.addon.stand === 'wartet' ? html`<p>Schließe WoW: Forever, dann wird das Addon eingespielt.</p>` : html`<p>Das Addon wird installiert.</p>`),
    gut: 'Das Spiel ist gefunden, das Addon ist installiert.',
    dazu: (s) => (s.spiel.ordner ? html`<p class="pfad">${s.spiel.ordner}</p>` : ''),
  },
  {
    id: 'probeclip', name: 'Probeclip', titel: 'Probeclip', satz: 'Ein kurzer Clip zeigt, ob alles richtig eingestellt ist.', fertig: (s) => s.stand.fertig.probeclip,
    wege: ['Starte deinen Stream und warte etwa eine Minute.', 'Klicke auf Probeclip erstellen.', 'Den Clip kannst du danach bei Twitch löschen.'],
    tun: () => knopf('probeclip', 'Probeclip erstellen', { laufend: 'Twitch erstellt den Clip …' }), gut: 'Der Clip hat geklappt. Alles ist richtig eingestellt.',
    danach: () => knopf('seite', 'Clip bei Twitch löschen', { klasse: 'leicht', wert: 'clips' }),
  },
];
const naechster = (s) => SCHRITTE.find((x) => !x.fertig(s) && !s.uebergangen.includes(x.id));

function einrichtung(s) {
  const x = SCHRITTE.find((y) => y.id === gewaehlt) ?? naechster(s);
  const band = html`<nav class="band" aria-label="Einrichtung"><ol>${SCHRITTE.map((y) => html`<li><button type="button" data-schritt="${y.id}"${y === x ? html` aria-current="step"` : ''}${y.fertig(s) ? html` class="fertig"` : ''}>${y.name}${y.fertig(s) ? html`<span class="unsichtbar">, erledigt</span>` : ''}</button></li>`)}</ol></nav>`;
  const zahl = SCHRITTE.filter((y) => y.fertig(s)).length;
  if (!x) {
    const alle = zahl === SCHRITTE.length;
    return html`${band}${rahmen(html`<div class="mitte"><img class="siegel" src="/siegel.webp" alt="" width="150" height="150"><h1>${alle ? 'Alles ist eingerichtet' : 'Fürs Erste fertig'}</h1><p>${alle ? 'Lass den Launcher beim Spielen einfach laufen. Er meldet sich, wenn etwas fehlt.' : 'Was noch offen ist, steht im Hauptfenster. Du kannst es jederzeit nachholen.'}</p>${knopf('fertig', 'Zum Hauptfenster')}</div>`, 'schmal')}`;
  }
  const da = x.fertig(s);
  const links = x.links?.(s) ?? html`<h2>${x.titel}</h2><p>${x.satz}</p>${da ? erledigt(x.gut) : ''}${x.dazu?.(s) ?? ''}${da ? '' : problem()}<div class="tun links">${da ? x.danach?.(s) ?? '' : x.tun(s)}</div>`;
  const rechts = x.rechts?.(s) ?? html`${x.bild ?? ''}<ol class="punkte gross">${x.wege.map((w) => html`<li><span>${w}</span></li>`)}</ol>`;
  return html`${band}${rahmen(html`<div class="text">${links}</div><div class="text">${rechts}</div>`, 'zwei')}
<div class="tun">${da ? html`<button type="button" class="knopf" data-weiter>Weiter</button>` : x.id === 'regeln' ? '' : knopf('uebergehe', 'Später erledigen', { klasse: 'leicht', wert: x.id })}${s.eingerichtet ? html`<button type="button" class="leicht" data-schritt="">Zum Hauptfenster</button>` : ''}</div>`;
}

/* Hauptfenster */

const BILDER = ['wald', 'moor', 'kueste', 'berge', 'hoehle'];
/** Jeder Charakter behält sein Bild. */
const bild = (name) => `/bild/${BILDER[[...name].reduce((n, z) => n + z.charCodeAt(0), 0) % BILDER.length]}-0.webp`;

const STARTKLAR = [
  ['charakter', 'Name eingetragen', 'Erstelle deinen Charakter und trage seinen Namen auf „Meine Schmiede“ ein. Spiele erst los, wenn du in der Gilde bist.'],
  ['live', 'Stream erkannt', 'Geh live, bevor du mit dem Charakter das Spiel betrittst.'],
  ['gilde', 'In der Gilde', 'Nimm die Einladung an und bestätige die Regeln im Addon.'],
  ['uebertragung', 'Erste Übertragung', 'Sie kommt, sobald du zur Charakterauswahl wechselst.'],
];
function startklar(s) {
  if (!s.stand.gestartet || s.stand.gefallen || s.uebergangen.includes('startklar')) return '';
  if (s.startklar.length === STARTKLAR.length) return html`<section class="geschafft"><h2>Du bist bereit.</h2><p>Charakter, Stream, Gilde und Übertragung sind erkannt.</p>${knopf('uebergehe', 'Ausblenden', { klasse: 'leicht', wert: 'startklar' })}</section>`;
  return html`<ol class="weg vier" aria-label="Startklar">${STARTKLAR.map(([id, was, dazu]) => html`<li${s.startklar.includes(id) ? html` class="fertig"` : ''}><h2>${was}</h2><p>${s.startklar.includes(id) ? 'Erledigt' : dazu}</p></li>`)}</ol>`;
}

const spielen = (s) => (s.spiel.laeuft
  ? html`<button type="button" class="knopf gross" disabled>Das Spiel läuft</button>`
  : html`<button type="button" class="knopf gross" data-tat="spielen"${laeuft || !s.spiel.ordner ? html` disabled` : ''}>${laeuft === 'spielen' ? 'Wird gestartet …' : 'Spielen'}</button>`);
const lampe = (a) => html`<div class="lampe ${a.farbe}"><i aria-hidden="true"></i><div role="status"><strong>${a.titel}</strong><p>${a.satz}</p></div></div>`;

function kohlen(glut) {
  const weg = Math.max(0, Math.min(100, glut));
  const muster = (n) => html`<pattern id="${n}" patternUnits="userSpaceOnUse" y="24" width="804" height="50"><image href="/bild/kohle-${n}.webp" width="804" height="50"/></pattern>`;
  return html`<svg class="kohlen" aria-hidden="true">${muster('kalt')}${muster('heiss')}<linearGradient id="verlauf"><stop offset="${Math.max(0, 1 - 3 / (weg || 1))}" stop-color="#fff"/><stop offset="1"/></linearGradient><mask id="brennt"><rect y="20" width="${weg}%" height="54" fill="url(#verlauf)"/></mask>${weg ? html`<image class="flamme" href="/bild/flamme.webp" x="${weg - 1}%" y="0" width="52" height="52"/>` : ''}<rect y="24" width="100%" height="50" fill="url(#kalt)"/><g class="glimmt"><rect y="24" width="100%" height="50" fill="url(#heiss)" mask="url(#brennt)"/></g></svg>`;
}

function held(s) {
  const { charakter: c, gefallen: g, gemeldet: m, tode } = s.stand;
  if (c) return html`<div class="held ${klasse(c.klasse)}"><img src="${bild(c.name)}" alt=""><p>${s.stand.live ? html`<span class="an">Live</span>` : ''}<strong>${c.name}</strong>${c.klasse}, Stufe ${c.stufe}${tode ? html`<span class="leise">Versuch ${tode + 1}</span>` : ''}</p></div>`;
  if (g) return html`<div class="grab ${klasse(g.klasse)}"><div class="steine"><div class="kachel"><img src="${bild(g.name)}" alt=""><div class="inschrift"><span class="name">${g.name}</span><span>${g.klasse}, Stufe ${g.stufe}</span><span>${g.zone}</span></div><span class="sockel">${new Date(g.zeitpunkt * 1000).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}</span></div></div></div>`;
  return html`<div class="held leer"><img src="/siegel.webp" alt=""><p>${m ? html`<strong>${m.name}</strong>Wartet auf die Einladung in die Gilde` : html`<strong>${s.stand.eingetragen ?? s.stand.name}</strong>${s.stand.eingetragen ? 'Wartet auf die Einladung in die Gilde' : 'Noch kein Charakter'}`}</p></div>`;
}

function haupt(s) {
  const st = s.stand;
  const a = s.ampel;
  const tot = !st.charakter && st.gefallen;
  const offen = SCHRITTE.filter((x) => !x.fertig(s) && ['discord', 'tonspur', 'probeclip'].includes(x.id));
  const tat = a.tat && (a.tat.name.startsWith('schritt:') ? html`<button type="button" class="knopf" data-schritt="${a.tat.name.slice(8)}">${a.tat.text}</button>` : knopf(a.tat.name, a.tat.text));
  return html`${rahmen(html`${held(s)}<div class="text buehne"><h1>${tot ? `${st.gefallen.name} ist gefallen` : `Willkommen, ${st.name}`}</h1>
${tot ? liste(['Der Tod ist gesichert.', st.gefallen.clip ? 'Der Todesclip ist fertig.' : 'Der Todesclip entsteht automatisch.', 'Für den neuen Versuch erstellst du einen Charakter und trägst seinen Namen auf „Meine Schmiede“ ein.']) : ''}${lampe(a)}${problem()}
<div class="tun">${tat ?? ''}${tat && a.farbe === 'rot' ? '' : spielen(s)}</div>${tat && a.farbe === 'rot' && s.spiel.ordner ? html`<div class="tun">${knopf('spielen', 'Trotzdem spielen', { klasse: 'leicht' })}</div>` : ''}<div class="tun">${knopf('seite', tot ? 'Grabspruch schreiben' : 'Meine Schmiede', { klasse: 'leicht', wert: 'meine' })}${offen.length ? html`<button type="button" class="leicht" data-schritt="${offen[0].id}">Noch offen: ${offen.map((x) => x.name).join(', ')}</button>` : ''}</div></div>`, 'haupt')}
${startklar(s)}
${st.glut === null ? '' : html`<section class="stand" aria-label="Die Glut"><h2>Die Glut</h2><strong>${st.glut} %</strong>${kohlen(st.glut)}</section>`}
<div class="drei"><section><h2>Nächster Termin</h2>${st.termin ? html`<p><strong>${st.termin.titel}</strong></p><p>${amTag(st.termin.beginn)}, ${uhrzeit.format(st.termin.beginn * 1000)} Uhr</p>` : html`<p>Zurzeit steht kein Termin fest.</p>`}</section>
<section><h2>Letzte Übertragung</h2><p><strong>${st.uebertragen === null ? 'Noch keine' : wann(st.uebertragen)}</strong></p><p>${s.offen ? (s.offen === 1 ? 'Ein Eintrag wartet auf die Verbindung.' : `${s.offen} Einträge warten auf die Verbindung.`) : 'Neues kommt an, sobald du zur Charakterauswahl wechselst.'}</p></section>
<section><h2>Version</h2><p>Addon <strong>${s.addon.fassung ?? 'Nicht installiert'}</strong></p><p>Launcher <strong>${s.fassung}</strong></p></section></div>`;
}

const warten = (s) => html`<div class="tor"><img src="/logo.webp" alt="" width="2026" height="855">${rahmen(html`<div class="mitte"><h1>${s.ampel.titel}</h1><p>${s.ampel.satz}</p></div>`, 'schmal')}</div>`;

/* Fenster im Fenster */

const FENSTER = {
  addons: () => html`<h2>Erlaubte Addons</h2><p>Unser eigenes Addon ist Pflicht. Diese weiteren Addons sind erlaubt.</p><dl class="addons">${sicht.stand.addons.map(([z, n]) => html`<div><dt>${z}</dt><dd>${n}</dd></div>`)}</dl>`,
  problem: () => html`<h2>Problem melden</h2><p>Das Team bekommt deine Beschreibung, die Versionen und die letzten Vorgänge des Launchers.</p><form data-formular="problem"><label class="feld">Was klappt nicht?<textarea name="text" rows="5" minlength="5" maxlength="1000" required></textarea></label>${problem()}<button class="knopf"${laeuft ? html` disabled` : ''}>Absenden</button></form>`,
  gesendet: () => html`<h2>Danke</h2><p>Deine Meldung ist beim Team angekommen.</p>`,
  einstellungen: () => html`<h2>Einstellungen</h2><dl class="addons"><div><dt>Angemeldet als</dt><dd>${sicht.stand?.name ?? ''}</dd></div><div><dt>Spielordner</dt><dd class="pfad">${sicht.spiel.ordner ?? 'Nicht gefunden'}</dd></div></dl>${problem()}<div class="tun links">${knopf('waehleOrdner', 'Anderer Ordner', { klasse: 'leicht' })}<button type="button" class="leicht" data-schritt="regeln">Einrichtung öffnen</button>${knopf('abmelden', 'Abmelden', { klasse: 'leicht' })}</div>`,
};
let offenesFenster;
function zeigeFenster(name) {
  offenesFenster = name;
  const d = $('#dialog');
  if (!name) return d.open && d.close();
  const text = d.querySelector('textarea')?.value;
  d.innerHTML = html`${FENSTER[name]()}<button type="button" class="schliessen" data-zu aria-label="Schließen"><svg class="symbol" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4l12 12M16 4L4 16"/></svg></button>`.t;
  if (text) d.querySelector('textarea')?.setRangeText(text);
  const titel = d.querySelector('h2');
  titel.tabIndex = -1;
  titel.toggleAttribute('autofocus', !d.querySelector('textarea'));
  if (!d.open) d.showModal();
}

/* Ablauf */

function zeichne() {
  const s = sicht;
  if (!s) return;
  const bereit = s.angemeldet && s.stand;
  if (gewaehlt && !SCHRITTE.some((x) => x.id === gewaehlt)) gewaehlt = undefined;
  const ansicht = !s.angemeldet ? 'anmelden' : !s.stand || s.verbindung === 'gesperrt' ? 'warten' : gewaehlt || !s.eingerichtet ? 'einrichtung' : 'haupt';
  const neu = { anmelden, warten, einrichtung, haupt }[ansicht](s).t;
  const menue = (bereit && s.verbindung !== 'gesperrt' ? html`<button type="button" class="leicht" data-fenster="addons">Erlaubte Addons</button><button type="button" class="leicht" data-fenster="problem">Problem melden</button><button type="button" class="leicht" data-fenster="einstellungen">Einstellungen</button>` : html``).t;
  if ($('#menue').dataset.t !== menue) {
    $('#menue').innerHTML = menue;
    $('#menue').dataset.t = menue;
  }
  if (neu !== gezeigt) {
    // Angekreuztes und die Stelle, an der man gerade ist, bleiben erhalten.
    const haken = [...document.querySelectorAll('#inhalt input:checked')].map((i) => i.name);
    const hier = document.activeElement?.closest('#inhalt [data-tat], #inhalt [data-schritt]');
    const stelle = hier && (hier.dataset.tat ? `[data-tat="${hier.dataset.tat}"]` : `[data-schritt="${hier.dataset.schritt}"]`);
    const wechsel = document.body.dataset.ansicht !== ansicht || document.body.dataset.schritt !== (gewaehlt ?? naechster({ ...s, stand: s.stand ?? { fertig: {} } })?.id ?? '');
    $('#inhalt').innerHTML = gezeigt = neu;
    for (const n of haken) document.querySelector(`#inhalt input[name="${n}"]`)?.toggleAttribute('checked', true);
    document.body.dataset.ansicht = ansicht;
    document.body.dataset.schritt = gewaehlt ?? (s.stand ? naechster(s)?.id ?? '' : '');
    if (wechsel) {
      $('#inhalt').scrollTop = 0;
      $('#inhalt').classList.remove('tritt');
      void $('#inhalt').offsetWidth;
      $('#inhalt').classList.add('tritt');
    }
    if (stelle) $('#inhalt').querySelector(stelle)?.focus({ preventScroll: true });
  }
}

async function tue(name, wert) {
  if (laeuft) return false;
  laeuft = name;
  fehler = '';
  zeichne();
  if (offenesFenster) zeigeFenster(offenesFenster);
  fehler = (await window.launcher.tat(name, wert)) ?? '';
  laeuft = '';
  sicht = await window.launcher.sicht();
  zeichne();
  if (offenesFenster) zeigeFenster(sicht.angemeldet ? offenesFenster : undefined);
  $('#ansage').textContent = fehler;
  return !fehler;
}
function schritt(id) {
  gewaehlt = id || undefined;
  fehler = '';
  zeigeFenster(undefined);
  zeichne();
}

document.addEventListener('click', (e) => {
  const z = e.target.closest?.('button');
  if (e.target === $('#dialog')) return zeigeFenster(undefined);
  if (!z || z.disabled) return;
  if (z.dataset.fenster) {
    fehler = '';
    return zeigeFenster(z.dataset.fenster);
  }
  if ('zu' in z.dataset) return zeigeFenster(undefined);
  if ('schritt' in z.dataset) return schritt(z.dataset.schritt);
  if ('weiter' in z.dataset) {
    const i = SCHRITTE.findIndex((x) => x.id === document.body.dataset.schritt);
    // Nach dem letzten Schritt geht es zu dem, was noch fehlt, sonst ins Hauptfenster.
    return schritt((SCHRITTE.slice(i + 1).find((x) => !x.fertig(sicht)) ?? naechster(sicht))?.id);
  }
  if (z.dataset.tat === 'uebergehe') gewaehlt = undefined;
  if (z.dataset.tat) void tue(z.dataset.tat, z.dataset.wert);
});
$('#dialog').addEventListener('close', () => {
  offenesFenster = undefined;
  if (!laeuft && fehler) {
    fehler = '';
    zeichne();
  }
});
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  if (e.target.dataset.formular === 'zustimmen') void tue('zustimmen', [...f.keys()]);
  else if (await tue('problem', f.get('text'))) zeigeFenster('gesendet');
});

window.launcher.beobachte((s) => {
  const vorher = sicht;
  // Ist ein Schritt gerade fertig geworden, bleibt er stehen, damit man es sieht. Weiter geht es mit einem Klick.
  if (vorher?.stand && s.stand && (gewaehlt || !vorher.eingerichtet)) {
    const x = SCHRITTE.find((y) => y.id === document.body.dataset.schritt);
    if (x && !x.fertig(vorher) && x.fertig(s)) {
      gewaehlt = x.id;
      $('#ansage').textContent = `${x.titel}: erledigt`;
    }
  }
  sicht = s;
  zeichne();
});
window.launcher.sicht().then((s) => {
  sicht = s;
  zeichne();
});
