// Suchfeld mit Kartenbildern, aus denen eine Karte gewählt wird.

import { tr } from './sprache.js';
import { h, setze, euro, kartenbild, verzoegert, nurLetzte } from './basis.js';

/** laden(text, nurSammlung) liefert die Karten; beiWahl(karte) */
export function kartenwahl({ titel, laden, beiWahl, zusatz = null, mitAlle = true }) {
  const gitter = h('div', { class: 'gitter mittel' });
  const suche = nurLetzte();
  let text = '';
  let nurSammlung = true;
  const lade = () => suche(() => laden(text, nurSammlung), (liste) => setze(gitter, ...(liste.length
    ? liste.slice(0, 300).map((k) => h('button', { class: `karte ${k.besitz === 0 ? 'fremd' : ''}`, title: k.name, onclick: () => beiWahl(k) }, h('span', { class: 'bild' }, kartenbild(k.druck, k.name)), h('span', { class: 'unter' }, h('span', { class: 'name' }, k.deutsch ?? k.name), k.besitz === 0 && h('span', { class: 'preis' }, euro(k.preis)))))
    : [h('div', { class: 'leer' }, h('p', {}, tr('Keine passende Karte gefunden.')))])));
  lade();
  return [h('div', { class: 'schritt' }, h('h2', {}, titel), zusatz,
    h('input', { type: 'search', placeholder: tr('Nach Namen suchen'), 'aria-label': tr('Nach Namen suchen'), oninput: verzoegert((e) => { text = e.target.value; lade(); }) }),
    mitAlle && h('label', { class: 'haken' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { nurSammlung = e.target.checked; lade(); } }), tr('nur aus meiner Sammlung'))), gitter];
}
