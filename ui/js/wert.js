// Wertverlauf der Sammlung: eine Linie über die Preistage und die Karten, die sich am stärksten bewegt haben.

import { tr, GEBIET } from './sprache.js';
import { mtg, h, setze, euro, zahl, dialog, versuche, kartenbild, mitVorschau, verbergeVorschau } from './basis.js';
import { zeigeDetail } from './detail.js';

const SVG = 'http://www.w3.org/2000/svg';
const s = (art, eigenschaften, ...kinder) => {
  const el = document.createElementNS(SVG, art);
  for (const [k, w] of Object.entries(eigenschaften)) el.setAttribute(k, w);
  el.append(...kinder);
  return el;
};
const tag = (iso, lang = false) => new Date(iso).toLocaleDateString(GEBIET, { day: 'numeric', month: lang ? 'long' : 'short', ...(lang && { year: 'numeric' }), timeZone: 'UTC' });
const mitZeichen = (n) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${euro(Math.abs(n))}`;

/** Glatte Achsenwerte (1, 2, 2,5 oder 5 mal Zehnerpotenz), etwa vier Linien. */
function stufen(von, bis) {
  const roh = (bis - von) / 3;
  const potenz = 10 ** Math.floor(Math.log10(roh));
  const schritt = [1, 2, 2.5, 5, 10].map((x) => x * potenz).find((x) => x >= roh);
  const start = Math.floor(von / schritt) * schritt;
  return Array.from({ length: Math.ceil((bis - start) / schritt) + 1 }, (_, i) => start + i * schritt);
}

function linie(punkte) {
  const B = 940;
  const H = 230;
  const rand = { l: 74, r: 18, o: 14, u: 28 };
  const werte = punkte.map((p) => p.wert);
  const spanne = Math.max(Math.max(...werte) - Math.min(...werte), Math.max(...werte) * 0.02, 1);
  const achse = stufen(Math.max(0, Math.min(...werte) - spanne * 0.15), Math.max(...werte) + spanne * 0.15);
  const zeiten = punkte.map((p) => Date.parse(p.tag));
  const x = (t) => rand.l + ((B - rand.l - rand.r) * (t - zeiten[0])) / Math.max(1, zeiten.at(-1) - zeiten[0]);
  const y = (w) => H - rand.u - ((H - rand.o - rand.u) * (w - achse[0])) / (achse.at(-1) - achse[0]);
  const text = (inhalt, e) => s('text', e, inhalt);
  const fadenkreuz = s('line', { class: 'faden', y1: rand.o, y2: H - rand.u, visibility: 'hidden' });
  const marke = s('circle', { class: 'marke', r: 5, cx: x(zeiten.at(-1)), cy: y(werte.at(-1)) });
  const hinweis = h('div', { class: 'charthinweis', hidden: true });
  const jede = Math.max(1, Math.ceil(punkte.length / 6));
  const svg = s('svg', { viewBox: `0 0 ${B} ${H}`, role: 'img', 'aria-label': tr`Wert der Sammlung vom ${tag(punkte[0].tag, true)} bis ${tag(punkte.at(-1).tag, true)}`, tabindex: 0 },
    ...achse.flatMap((w) => [s('line', { class: 'raster', x1: rand.l, x2: B - rand.r, y1: y(w), y2: y(w) }), text(`${zahl(Math.round(w * 100) / 100)} €`, { x: rand.l - 10, y: y(w) + 4, 'text-anchor': 'end' })]),
    ...punkte.flatMap((p, i) => ((punkte.length - 1 - i) % jede ? [] : [text(tag(p.tag), { x: x(zeiten[i]), y: H - 6, 'text-anchor': i === punkte.length - 1 ? 'end' : i ? 'middle' : 'start' })])),
    fadenkreuz, s('polyline', { class: 'linie', points: punkte.map((p, i) => `${x(zeiten[i])},${y(p.wert)}`).join(' ') }), marke);
  let nr = punkte.length - 1;
  const zeige = (i) => {
    nr = i;
    const px = x(zeiten[i]);
    for (const a of ['x1', 'x2']) fadenkreuz.setAttribute(a, px);
    fadenkreuz.setAttribute('visibility', 'visible');
    marke.setAttribute('cx', px);
    marke.setAttribute('cy', y(werte[i]));
    setze(hinweis, h('strong', {}, euro(werte[i])), h('span', {}, tag(punkte[i].tag, true)), h('span', {}, tr`${zahl(punkte[i].stueck)} Karten`));
    hinweis.hidden = false;
    hinweis.style.left = `${(100 * px) / B}%`;
    hinweis.classList.toggle('links', px > B * 0.75);
  };
  const ruhe = () => {
    nr = punkte.length - 1;
    fadenkreuz.setAttribute('visibility', 'hidden');
    marke.setAttribute('cx', x(zeiten[nr]));
    marke.setAttribute('cy', y(werte[nr]));
    hinweis.hidden = true;
  };
  svg.addEventListener('pointermove', (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) * B) / r.width;
    zeige(zeiten.reduce((b, t, i) => (Math.abs(x(t) - px) < Math.abs(x(zeiten[b]) - px) ? i : b), 0));
  });
  svg.addEventListener('pointerleave', ruhe);
  svg.addEventListener('blur', ruhe);
  svg.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) zeige(Math.max(0, Math.min(punkte.length - 1, nr + d)));
  });
  return h('div', { class: 'wertchart' }, svg, hinweis);
}

export async function zeigeWertverlauf() {
  const v = await versuche(() => mtg.dienst('wertverlauf'));
  if (!v?.punkte.length) return;
  const jetzt = v.punkte.at(-1);
  const zeile = (k) => h('li', {}, mitVorschau(h('button', { class: 'zeile', onclick: () => { d.zu(); zeigeDetail(k.karte, { druck: k.druck, foil: k.foil ? 'foil' : 'normal' }); } },
    kartenbild(k.druck, k.name, { groesse: 'thumb' }), h('span', {}, h('strong', {}, k.anzahl > 1 ? `${k.anzahl}× ${k.name}` : k.name), h('small', {}, `${k.set}${k.foil ? ' · Foil' : ''} · ${euro(k.alt)} → ${euro(k.neu)}`)), h('span', { class: k.neu > k.alt ? 'gut' : 'schlecht' }, `${k.neu > k.alt ? '▲' : '▼'} ${mitZeichen(k.neu - k.alt)}`)), k.druck));
  const seite = (titel, liste, leer) => h('section', {}, h('h3', {}, titel), liste.length ? h('ul', { class: 'bewegung' }, liste.map(zeile)) : h('p', { class: 'leise' }, leer));
  const d = dialog(tr('Wert deiner Sammlung'), h('div', { class: 'inhalt' },
    h('div', { class: 'wertkopf' }, h('strong', {}, euro(jetzt.wert)), h('span', {}, tr`${zahl(jetzt.stueck)} Karten, Preise vom ${tag(jetzt.tag, true)}`)),
    v.punkte.length > 1 ? linie(v.punkte) : h('p', {}, tr('Ab heute merkt sich Brewbinder den Wert mit jedem neuen Preisstand. Schau morgen wieder rein, dann siehst du hier die Kurve und welche deiner Karten teurer oder billiger geworden sind.')),
    v.seit && h('div', { class: 'zweispaltig bewegungen' },
      seite(tr`Teurer seit ${tag(v.seit)}`, v.gewinner, tr('Keine deiner Karten ist spürbar teurer geworden.')),
      seite(tr`Billiger seit ${tag(v.seit)}`, v.verlierer, tr('Keine deiner Karten ist spürbar billiger geworden.'))),
    v.punkte.length > 1 && h('details', {}, h('summary', {}, tr('Als Tabelle')), h('dl', { class: 'werteliste' }, v.punkte.toReversed().map((p) => h('div', {}, h('dt', {}, tag(p.tag, true)), h('dd', {}, euro(p.wert)))))),
    h('p', { class: 'leise' }, tr('Der Gesamtwert ändert sich auch, wenn Karten dazukommen oder weggehen. Die beiden Listen vergleichen nur Preise.'))), { breit: true, beimSchliessen: verbergeVorschau });
}
