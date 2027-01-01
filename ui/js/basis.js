// Gemeinsame Bausteine der Oberfläche. Text gelangt nur über Textknoten in die Seite, nie als HTML.

import { tr, GEBIET, SPRACHE } from './sprache.js';

export const { mtg } = window;

const sichtbar = (kinder) => kinder.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false);

/** h('button', { class: 'x', onclick: f }, 'Text', weiteresElement) */
export function h(art, eigenschaften = {}, ...kinder) {
  const el = document.createElement(art);
  for (const [k, w] of Object.entries(eigenschaften)) {
    if (w === null || w === undefined || w === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), w);
    else if (k === 'stil') Object.entries(w).forEach(([s, v]) => el.style.setProperty(s, v));
    else if (k === 'daten') Object.assign(el.dataset, w);
    else if (['value', 'checked', 'disabled', 'selected', 'hidden', 'open'].includes(k)) el[k] = w;
    else el.setAttribute(k, w === true ? '' : w);
  }
  el.append(...sichtbar(kinder));
  return el;
}

/** Ersetzt den Inhalt eines Elements. Wie bei h() dürfen Listen und leere Werte (bedingung && element) dabei sein. */
export const setze = (el, ...kinder) => el.replaceChildren(...sichtbar(kinder));

export const zahl = (n) => n.toLocaleString(GEBIET);
export const euro = (n) => (n === null || n === undefined ? tr('kein Preis') : n.toLocaleString(GEBIET, { style: 'currency', currency: 'EUR' }));
export const prozent = (x) => tr`${Math.round(x * 100)} %`;
export const mehrzahl = (n, eins, viele) => `${zahl(n)} ${n === 1 ? eins : viele}`;
export const datum = (iso) => new Date(iso).toLocaleDateString(GEBIET, { day: 'numeric', month: 'long', year: 'numeric' });

// Die Sprache steht mit in der Adresse, sonst zeigt das Fenster nach dem Umschalten noch die gemerkten Bilder.
export const bildAdresse = (druck, groesse = 'grid', seite = 'front') => `karte://bild/${groesse}/${seite}/${druck}?${SPRACHE}`;

/** Kartenbild; lässt es sich nicht laden, steht stattdessen der Name da. */
export function kartenbild(druck, name, { groesse = 'grid', seite = 'front', sofort = false } = {}) {
  const img = h('img', { src: bildAdresse(druck, groesse, seite), alt: name, loading: sofort ? null : 'lazy', decoding: 'async', draggable: 'false' });
  img.addEventListener('error', () => img.replaceWith(h('span', { class: 'bildersatz' }, name)), { once: true });
  return img;
}

/** Zweite Zeile unter einem Suchtreffer: der Name in der anderen Sprache, sonst der Kartentyp */
export const zweitzeile = (k) => (k.deutsch ? k.name : k.englisch !== k.name ? k.englisch : k.typDeutsch ?? k.typ);

/** Manakosten wie {2}{W/U} als Symbole. */
export function mana(kosten) {
  const huelle = h('span', { class: 'mana', 'aria-label': kosten });
  for (const teil of (kosten ?? '').split(' // ')) {
    if (huelle.childNodes.length) huelle.append(h('i', {}, '/'));
    for (const [, s] of teil.matchAll(/\{([^}]+)\}/g)) huelle.append(symbol(s));
  }
  return huelle;
}

export function symbol(s) {
  const code = s.replaceAll('/', '').toUpperCase();
  return /^[A-Z0-9]{1,5}$/.test(code) ? h('img', { src: `karte://symbol/${code}`, alt: s, class: 'symbol' }) : h('span', {}, s);
}

/** Regeltext mit Symbolen und Absätzen. */
export const regeltext = (text) => text.split('\n').map((zeile) => (zeile === '//' ? h('hr') : h('p', {}, zeile.split(/(\{[^}]+\})/).map((t) => (/^\{.+\}$/.test(t) ? symbol(t.slice(1, -1)) : t)))));

export const farbpunkte = (ident) => h('span', { class: 'mana' }, ident ? [...ident].map(symbol) : symbol('C'));

/** Die letzten Fehlermeldungen für den Fehlerbericht. */
export const fehlerliste = [];
export function merkeFehler(text) {
  fehlerliste.push(`${new Date().toISOString().slice(0, 19)} ${text}`);
  if (fehlerliste.length > 15) fehlerliste.shift();
}

export function melde(text, art = 'info') {
  if (art === 'fehler') merkeFehler(text);
  const el = h('div', { class: `meldung ${art}` }, text);
  const bereich = document.getElementById('meldungen');
  bereich.append(el);
  // Neu einblenden legt die Meldungen auch über einen gerade geöffneten Dialog.
  bereich.hidePopover();
  bereich.showPopover();
  setTimeout(() => el.remove(), art === 'fehler' ? 9000 : 4000);
}

/** Führt eine Aktion aus und zeigt Fehler verständlich an, statt sie zu verschlucken. */
export async function versuche(aktion) {
  try {
    return await aktion();
  } catch (f) {
    melde(f.message, 'fehler');
    return undefined;
  }
}

let fortschrittZiel = null;
mtg.beiFortschritt?.((text) => {
  if (fortschrittZiel?.isConnected) fortschrittZiel.textContent = text;
});

/** Wartehinweis, der die Fortschrittsmeldungen des Dienstes zeigt. */
export function warteAnzeige(text) {
  const zeile = h('p', {}, text);
  fortschrittZiel = zeile;
  return h('div', { class: 'warten', role: 'status' }, h('div', { class: 'mischt', 'aria-hidden': 'true' }, Array.from({ length: 5 }, () => h('i'))), zeile);
}

/** Dialogfenster; liefert { el, zu }. Schließt mit Esc oder über den Schließen-Knopf. */
export function dialog(titel, inhalt, { breit = false, beimSchliessen = null } = {}) {
  const el = h('dialog', { class: breit ? 'breit' : '', 'aria-label': titel });
  const zu = () => el.close();
  el.append(h('header', {}, h('h2', {}, titel), h('button', { class: 'leise', onclick: zu, 'aria-label': tr('Schließen') }, '✕')), inhalt);
  el.addEventListener('close', () => {
    el.remove();
    beimSchliessen?.();
  });
  document.body.append(el);
  el.showModal();
  return { el, zu };
}

/** Sicherheitsfrage; liefert true bei Bestätigung. */
export function bestaetige(titel, inhalt, knopf, art = 'gefahr') {
  return new Promise((antwort) => {
    let ja = false;
    const d = dialog(titel, h('div', { class: 'inhalt' }, typeof inhalt === 'string' ? h('p', {}, inhalt) : inhalt, h('div', { class: 'knoepfe' },
      h('button', { onclick: () => d.zu() }, tr('Abbrechen')),
      h('button', { class: art, onclick: () => { ja = true; d.zu(); } }, knopf))), { beimSchliessen: () => antwort(ja) });
  });
}

/** Knopf mit aufklappendem Menü. punkte: [[text, aktion, klasse?]], leere Einträge fallen weg */
export function menue(text, punkte) {
  const liste = h('div', { class: 'menue', popover: 'auto' }, punkte.filter(Boolean).map(([t, aktion, klasse]) => h('button', { class: klasse, onclick: () => { liste.hidePopover(); aktion(); } }, t)));
  const knopf = h('button', { 'aria-haspopup': 'menu' }, text, h('span', { class: 'mehrpfeil', 'aria-hidden': 'true' }, '▾'));
  knopf.popoverTargetElement = liste;
  liste.addEventListener('beforetoggle', (e) => {
    if (e.newState !== 'open') return;
    const r = knopf.getBoundingClientRect();
    const rechts = r.left > innerWidth / 2;
    liste.style.inset = `${r.bottom + 4}px ${rechts ? `${innerWidth - r.right}px` : 'auto'} auto ${rechts ? 'auto' : `${r.left}px`}`;
  });
  return h('span', { class: 'menuehuelle' }, knopf, liste);
}

/** Zeigt beim Überfahren eines Elements das Kartenbild neben dem Mauszeiger. */
export function mitVorschau(el, druck, seite = 'front') {
  const bild = document.getElementById('vorschau');
  const folge = (e) => {
    const b = 300;
    const hoehe = 418;
    bild.style.left = `${e.clientX + 24 + b > innerWidth ? e.clientX - b - 24 : e.clientX + 24}px`;
    bild.style.top = `${Math.max(8, Math.min(innerHeight - hoehe - 8, e.clientY - hoehe / 2))}px`;
  };
  el.addEventListener('mouseenter', (e) => {
    bild.src = bildAdresse(druck, 'display', seite);
    folge(e);
    bild.showPopover(); // Als Popover liegt das Bild auch über offenen Dialogen.
  });
  el.addEventListener('mousemove', folge);
  el.addEventListener('mouseleave', verbergeVorschau);
  return el;
}

export function verbergeVorschau() {
  document.getElementById('vorschau').hidePopover();
}

/** Wartet mit der Ausführung, bis kurz nichts mehr getippt wurde. */
export function verzoegert(fn, ms = 180) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}

/** Sorgt dafür, dass nur die jeweils letzte Antwort einer Suche angezeigt wird. */
export function nurLetzte() {
  let nr = 0;
  return async (aktion, zeige) => {
    const meine = ++nr;
    const wert = await versuche(aktion);
    if (meine === nr && wert !== undefined) zeige(wert);
  };
}

export const auswahl = (optionen, wert, beiWechsel, label) => h('select', { onchange: (e) => beiWechsel(e.target.value), 'aria-label': label },
  optionen.map(([w, t]) => h('option', { value: w, selected: String(w) === String(wert) }, t)));
