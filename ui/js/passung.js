// Was bringt eine Karte den eigenen Decks? Anzeige beim Auswählen, Commander-Wahl für „Deck um diese Karte bauen“, Wirkung eines Imports.

import { tr } from './sprache.js';
import { mtg, h, setze, dialog, bildAdresse, farbpunkte, versuche, warteAnzeige, mitVorschau, verbergeVorschau, mehrzahl, prozent } from './basis.js';
import { zustand } from './zustand.js';

const kurz = (name) => name.split(' // ')[0];
const ohneTitel = (name) => kurz(name).split(',')[0]; // „Miirym, Sentinel Wyrm“ → „Miirym“

/** Bereitet die eigenen Decks im Hintergrund vor. Liefert, wie viele sich vergleichen lassen. */
export const bereiteDecksVor = async () => (await mtg.dienst('passtInDecks').catch(() => null))?.decks ?? 0;

/**
 * Zeigt, in welche der eigenen Decks eine Karte passt. Der Inhalt kommt nach; fertig liefert dann die Ids der Decks, in denen sie schon steckt.
 * titel: mit eigener Überschrift
 * hoechstens: so viele Decks zeigen, der Rest auf Knopfdruck
 * vorDeck: wird aufgerufen, bevor ein angeklicktes Deck aufgeht
 */
export function passtInDecks(id, { titel = false, hoechstens = Infinity, vorDeck = () => {} } = {}) {
  const kopf = titel && h('h3', {}, tr('Passt in deine Decks'));
  const el = h('div', { class: 'passt', 'aria-live': 'polite' }, kopf, h('p', { class: 'leise' }, tr('Deine Decks werden verglichen …')));
  const zumDeck = (d, inhalt = d.name) => h('button', { class: 'link', title: tr('Deck öffnen'), onclick: () => { vorDeck(); verbergeVorschau(); zustand.gehe('deck', d.id); } }, inhalt);
  const zeile = (d) => h('li', { class: d.art }, h('img', { src: bildAdresse(d.kommandeur.druck, 'art'), alt: '' }), h('div', {},
    h('strong', {}, zumDeck(d)),
    h('span', {}, d.anteil ? tr`${Math.max(1, Math.round(100 * d.anteil))} % aller Decks mit ${ohneTitel(d.kommandeur.name)} spielen diese Karte.` : d.grund),
    d.art === 'auch' ? h('small', {}, tr('Deine Karten in diesem Deck sind aber stärker.'))
      : d.raus ? h('small', {}, tr('Dafür könnte raus: '), mitVorschau(h('b', {}, kurz(d.raus.name)), d.raus.druck)) : h('small', {}, tr('In diesem Deck ist noch Platz.'))));
  const fertig = mtg.dienst('passtInDecks', id).then(({ decks, liste, standardland }) => {
    if (!decks) return setze(el);
    if (standardland) return setze(el, kopf, h('p', { class: 'leise' }, tr('Standardländer passen in jedes Deck mit ihrer Farbe.')));
    const passend = liste.filter((d) => d.art !== 'drin');
    const schon = liste.filter((d) => d.art === 'drin');
    const ul = h('ul', {}, passend.slice(0, hoechstens).map(zeile));
    const rest = passend.slice(hoechstens);
    const steckt = schon.length > 0 && h('p', { class: 'schon' }, tr('Steckt schon in: '), schon.map((d, i) => [i > 0 && ', ', zumDeck(d)]));
    setze(el, kopf, !passend.length && steckt, passend.length ? ul : schon.length < decks && h('p', { class: 'leise' }, schon.length ? tr('Sonst passt sie in keins deiner Decks besonders gut.') : tr('Diese Karte passt in keins deiner Decks besonders gut.')),
      rest.length > 0 && h('button', { class: 'klein', onclick: (e) => { e.currentTarget.remove(); ul.append(...rest.map(zeile)); } }, tr`${mehrzahl(rest.length, tr('weiteres Deck'), tr('weitere Decks'))} zeigen`),
      passend.length > 0 && steckt);
    return schon.map((d) => d.id);
  }, () => setze(el, kopf, h('p', { class: 'leise' }, tr('Deine Decks konnten nicht verglichen werden.'))));
  return { el, fertig };
}

/** Dialog „Deck um diese Karte bauen“: welche eigenen Commander passen dazu? */
export async function waehleKommandeurFuer(id, name) {
  const inhalt = h('div', { class: 'inhalt' }, warteAnzeige(tr('Deine Commander werden verglichen …')));
  const d = dialog(tr`Deck um ${kurz(name)} bauen`, inhalt, { breit: true, beimSchliessen: verbergeVorschau });
  const liste = await versuche(() => mtg.dienst('kommandeureFuer', id));
  if (!d.el.open) return;
  if (!liste) return d.zu();
  if (!liste.length) return setze(inhalt, h('p', {}, tr('Keiner deiner Commander darf diese Karte in seinem Deck haben, oder es gibt zu ihnen noch keine Deckstatistik.')));
  setze(inhalt, h('p', {}, liste[0].anteil ? tr('Bei diesen Commandern aus deiner Sammlung wird die Karte am meisten gebraucht. Such dir einen aus, die Karte ist dann auf jeden Fall dabei.') : tr('Die Karte wird mit deinen Commandern selten gespielt. Diese passen von den Farben her und zu deiner Sammlung.')),
    h('div', { class: 'radargitter' }, liste.map((k) => h('button', { class: 'radarkarte', onclick: () => { d.zu(); zustand.gehe('bauer', { kommandeur: k.karte, dabei: id }); } },
      h('span', { class: 'kunst' }, h('img', { src: bildAdresse(k.druck, 'art'), alt: '' })),
      h('span', { class: 'text' }, h('strong', {}, kurz(k.name), farbpunkte(k.ident)),
        h('span', {}, k.anteil ? tr`in ${Math.max(1, Math.round(100 * k.anteil))} % der Decks${k.synergie >= 0.1 ? tr`, Synergie +${Math.round(100 * k.synergie)} %` : ''}` : tr('selten gespielt')),
        h('span', { class: 'leise' }, tr`${prozent(k.punkte)} Übereinstimmung mit deiner Sammlung`))))));
}

/** Nach einem Import: Was bringen die neuen Karten? wirkung: { decks, kommandeure } */
export function zeigeWirkung({ decks, kommandeure }) {
  if (!decks.length && !kommandeure.length) return;
  const d = dialog(tr('Das bringen dir die neuen Karten'), h('div', { class: 'inhalt' },
    decks.length > 0 && [h('p', {}, tr('Diese Decks sind durch den Import am meisten gewachsen:')), h('div', { class: 'radargitter' }, decks.map((k) => h('button', { class: 'radarkarte', title: tr('Deck bauen'), onclick: () => { d.zu(); zustand.gehe('bauer', { kommandeur: k.karte }); } },
      h('span', { class: 'kunst' }, h('img', { src: bildAdresse(k.druck, 'art'), alt: '' })),
      h('span', { class: 'text' }, h('strong', {}, kurz(k.name), farbpunkte(k.ident)), h('span', { class: 'bahn' }, h('span', { class: 'fuell', stil: { width: `${Math.round(100 * k.nachher)}%` } })), h('span', { class: 'gut' }, tr`${prozent(k.vorher)} → ${prozent(k.nachher)} Übereinstimmung`)))))],
    kommandeure.length > 0 && h('p', {}, tr`${mehrzahl(kommandeure.length, tr('neuer Commander'), tr('neue Commander'))}: ${kommandeure.slice(0, 5).map((k) => kurz(k.name)).join(', ')}${kommandeure.length > 5 ? ' …' : ''}`),
    h('div', { class: 'knoepfe' }, h('button', { onclick: () => d.zu() }, tr('Schließen')), h('button', { class: 'haupt', onclick: () => { d.zu(); zustand.gehe('bauer'); } }, tr('Zum Deckbauer')))), { breit: true });
}
