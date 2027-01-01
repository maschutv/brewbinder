// Das Stream-Fenster: zeigt das laufende Testspiel für Zuschauer, ohne Bedienung. Was es zeigt, bestimmt zuschauersicht() in spielsicht.js.

import { tr } from './sprache.js';
import { mtg, h, setze, kartenbild, regeltext, symbol } from './basis.js';
import { ZONENNAME, platziereGross } from './spieldialoge.js';

const tisch = document.getElementById('tisch');
const gross = h('div', { class: 'spielvorschau', hidden: true });

/** Bilder bleiben erhalten, damit sie beim Neuzeichnen nicht flackern. */
const bilder = new Map();
let benutzt = new Set();
function bild(k, stelle, groesse = 'grid') {
  if (!k.druck) return h('span', { class: `tokenbild ${k.farben?.length > 1 ? 'mehrfarbig' : `farbe-${k.farben || 'C'}`}` }, h('strong', {}, k.name), h('small', {}, k.text || 'Token'));
  const schluessel = `${stelle}|${k.druck}|${k.seite}|${groesse}`;
  benutzt.add(schluessel);
  if (!bilder.has(schluessel)) bilder.set(schluessel, kartenbild(k.druck, k.name, { groesse, seite: k.seite, sofort: true }));
  return bilder.get(schluessel);
}
const ruecken = () => h('span', { class: 'ruecken' });

const karte = (o) => h('div', { class: `spielkarte ${o.getappt ? 'getappt' : ''}`, daten: { uid: o.uid } }, h('span', { class: 'bild' }, o.karte ? bild(o.karte, o.uid) : ruecken()),
  h('span', { class: 'marken' }, o.marken.map((m) => h('span', {}, m)), o.werte && h('span', { class: 'werte' }, o.werte)));
function platz(p) {
  const el = h('div', { class: `platz ${p.getappt ? 'quer' : ''}`, stil: { '--angelegt': p.zusatz.length } }, p.zusatz.toReversed().map(karte), karte(p));
  if (p.pos) {
    el.style.setProperty('--x', `${p.pos.x * 100}%`);
    el.style.setProperty('--y', `${p.pos.y * 100}%`);
  }
  return el;
}
const reihe = (liste) => h('div', { class: 'reihe' }, liste.map(platz));
const ablage = (zone, anzahl, inhalt) => h('div', { class: 'ablage', daten: { zone } }, h('span', { class: 'bild' }, inhalt), h('span', {}, `${ZONENNAME[zone]} ${anzahl}`));

function zeigeStand(s) {
  benutzt = new Set();
  gross.hidden = true;
  const zaehler = (name, wert, immer) => (immer || wert > 0) && h('div', { class: 'zaehler' }, h('span', {}, name), h('output', {}, String(wert)));
  const mana = [...'WUBRGC'].filter((f) => s.pool[f]);
  setze(tisch, h('div', { class: 'testspiel' },
    h('header', { class: 'spielkopf' }, h('strong', { class: 'spieltitel' }, s.name),
      zaehler(tr('Leben'), s.leben, true), zaehler(tr('Gegner'), s.gegner, true), zaehler(tr('Gift'), s.gift), zaehler(tr('Energie'), s.energie), zaehler(tr('Erfahrung'), s.erfahrung),
      h('div', { class: 'manapool' }, mana.map((f) => h('div', { class: 'manafeld voll' }, h('span', { class: 'menge' }, symbol(f), h('output', {}, String(s.pool[f])))))),
      h('strong', { class: 'streamzug' }, s.laeuft ? tr`Zug ${s.zug}` : tr('Vor dem Spiel'))),
    h('div', { class: 'tisch' },
      h('div', { class: 'feldrahmen' }, h('section', { class: 'spielfeld' }, h('div', { class: 'feldflaeche' }, reihe(s.feld.Creature), reihe(s.feld.andere), reihe(s.feld.Land), h('div', { class: 'freie' }, s.feld.frei.map(platz)))),
        s.vorrat.length > 0 && h('section', { class: 'vorrat' }, s.vorrat.map((t) => h('div', { class: `vorratsstueck ${t.anzahl ? '' : 'leer'}`, daten: { token: t.name } },
          h('span', { class: 'bild' }, t.druck ? bild(t, `vorrat-${t.name}`, 'art') : h('span', {}, t.name)), h('output', {}, String(t.anzahl)), h('strong', {}, t.name), h('small', {}, t.getappt > 0 && tr`${t.getappt} getappt`))))),
      h('div', { class: 'unten' },
        h('section', { class: 'spielstapel' },
          s.kommando && h('div', { class: 'ablage kommando' }, h('div', { class: 'kommandokarten' }, s.kommando.map(karte)), h('span', {}, s.kommando.length ? `Commander Tax ${s.kommando.map((o) => o.tax).join(' / ')}` : ZONENNAME.kommando)),
          ablage('bibliothek', s.bibliothek, s.bibliothek > 0 && ruecken()), ablage('friedhof', s.friedhof.anzahl, s.friedhof.oben && bild(s.friedhof.oben, 'friedhof')), ablage('exil', s.exil.anzahl, s.exil.oben && bild(s.exil.oben, 'exil'))),
        h('section', { class: 'streamhand' }, h('div', { class: 'spielhand' }, Array.from({ length: s.hand }, () => h('div', { class: 'platz' }, h('div', { class: 'spielkarte' }, h('span', { class: 'bild' }, ruecken()))))), h('span', {}, `${ZONENNAME.hand} ${s.hand}`)))),
    h('aside', { class: 'spielseite' }, h('h3', {}, tr('Verlauf')), h('ol', { class: 'spielverlauf' }, s.verlauf.toReversed().map((e) => h('li', { class: e.zug ? 'zug' : '' }, e.text)))), gross));
  for (const k of bilder.keys()) if (!benutzt.has(k)) bilder.delete(k);
}

/** Große Karte, wenn der Spieler auf eine offene Karte zeigt; null nimmt sie wieder weg. */
function zeigeGross(z) {
  if (!z) return (gross.hidden = true);
  const stelle = (z.uid && tisch.querySelector(`[data-uid="${z.uid}"]`)) || [...tisch.querySelectorAll('[data-token], [data-zone]')].find((e) => e.dataset.token === z.stelle || e.dataset.zone === z.stelle);
  if (!stelle) return (gross.hidden = true);
  const k = z.karte;
  gross.style.setProperty('--gross', z.groesse);
  setze(gross, k.druck ? [kartenbild(k.druck, k.name, { seite: k.seite, sofort: true }), kartenbild(k.druck, k.name, { groesse: 'display', seite: k.seite, sofort: true })]
    : h('div', { class: 'tokentext' }, h('strong', {}, k.name), h('small', {}, k.typ), regeltext(k.text), k.werte && h('strong', {}, k.werte)));
  return platziereGross(gross, stelle);
}

setze(tisch, h('div', { class: 'streampause' }, h('img', { src: 'symbol.png', alt: '', width: 120, height: 120 }), h('h1', {}, 'Brewbinder'), h('p', {}, tr('Gleich geht es los.'))));
mtg.beiStream(({ stand, zeige }) => {
  if (stand) zeigeStand(stand);
  if (zeige !== undefined) zeigeGross(zeige);
});
