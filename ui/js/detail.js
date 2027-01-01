// Seitenfenster mit allen Angaben zu einer Karte.

import { tr, SPRACHE } from './sprache.js';
import { mtg, h, setze, euro, kartenbild, mana, regeltext, versuche, zahl } from './basis.js';
import { zustand, ZUSTAENDE, SPRACHEN, FOIL, nameAus } from './zustand.js';
import { oeffneHinzufuegen } from './hinzufuegen.js';
import { oeffneAusgabewechsel } from './druckwahl.js';
import { passtInDecks, waehleKommandeurFuer } from './passung.js';
import { zeigeDruck } from './drucken.js';

const seite = document.getElementById('seite');
let offen = null;

export function schliesseDetail() {
  seite.hidden = true;
  offen = null;
}

/** uid: bestimmter Eintrag der Sammlung, sonst druck und foil; wechsleArtwork: gesetzt, wenn die Karte aus einem Deck geöffnet wurde */
export async function zeigeDetail(id, { druck = null, foil = null, uid = null, wechsleArtwork = null } = {}) {
  const k = await versuche(() => mtg.dienst('karteDetail', id));
  if (!k) return;
  offen = { id, druck, foil, uid, wechsleArtwork };
  const eigene = zustand.sammlung.filter((e) => e.karte === id);
  const gezeigt = eigene.find((e) => e.uid === uid) ?? (druck ? eigene.find((e) => e.druck === druck && (!foil || e.foil === foil)) : eigene[0])
    ?? { druck: druck ?? k.druck, rueck: k.rueck, foil: foil ?? 'normal' };
  let hinten = false;
  const bild = h('div', { class: `grossbild ${gezeigt.foil !== 'normal' ? 'foil' : ''}` }, kartenbild(gezeigt.druck, k.name, { groesse: 'display', sofort: true }));
  const wende = () => {
    hinten = !hinten;
    setze(bild, kartenbild(gezeigt.druck, k.name, { groesse: 'display', seite: hinten ? 'back' : 'front', sofort: true }));
  };

  const aendere = async (e, n) => {
    await versuche(() => mtg.dienst('setzeAnzahl', e.uid, n));
    await zustand.ladeSammlung();
    if (offen?.id === id) zeigeDetail(id, { uid: e.uid });
  };
  const wechsle = (e) => oeffneAusgabewechsel({
    karte: id, name: k.name, start: e, felder: 'alle',
    beiWahl: async (neu) => {
      const neueUid = await versuche(() => mtg.dienst('aendereEintrag', e.uid, neu));
      if (!neueUid) return false;
      await zustand.ladeSammlung();
      if (e.deck) document.dispatchEvent(new Event('deck-geaendert'));
      zeigeDetail(id, { uid: neueUid });
      return true;
    },
  });
  const eintrag = (e) => h('li', { class: e === gezeigt ? 'gezeigt' : '' },
    h('div', {}, h('button', { class: 'link', title: tr('Dieses Exemplar zeigen'), onclick: () => zeigeDetail(id, { uid: e.uid }) }, e.setName),
      h('small', {}, tr`Nr. ${e.nr} · `, h('b', { class: e.foil !== 'normal' ? 'foiltext' : '' }, nameAus(FOIL, e.foil)), [e.zustand && nameAus(ZUSTAENDE, e.zustand), e.sprache && e.sprache !== 'en' && nameAus(SPRACHEN, e.sprache), euro(e.preis)].filter(Boolean).map((t) => ` · ${t}`)),
      e.deck && h('small', {}, tr('im Deck '), h('button', { class: 'link', onclick: () => zustand.gehe('deck', e.deck.id) }, e.deck.name)),
      h('button', { class: 'exemplar-aendern', title: tr('Edition, Foil, Sprache oder Zustand ändern'), onclick: () => wechsle(e) }, h('span', { 'aria-hidden': 'true' }, '✎'), tr('Bearbeiten'))),
    e.deck ? h('span', { class: 'zaehler' }, h('span', {}, `${e.anzahl}×`)) : h('div', { class: 'zaehler' }, h('button', { 'aria-label': tr('Eine weniger'), onclick: () => aendere(e, e.anzahl - 1) }, '−'), h('span', {}, e.anzahl), h('button', { 'aria-label': tr('Eine mehr'), onclick: () => aendere(e, e.anzahl + 1) }, '+')));

  const passt = passtInDecks(id, { titel: true, hoechstens: 3 });
  const genannt = await Promise.race([passt.fertig, new Promise((r) => setTimeout(r, 200))]); // Meist ist die Antwort sofort da, dann springt nichts.
  if (offen?.id !== id) return;

  const weitereDecks = k.decks.filter((d) => !genannt?.includes(d.id)); // etwa im Maybeboard oder in Formaten ohne Commander
  const formate = k.legal.filter((f) => f.stand !== 'nein');
  setze(seite,
    h('button', { class: 'leise schliessen', onclick: schliesseDetail, 'aria-label': tr('Details schließen') }, '✕'),
    bild,
    gezeigt.rueck && h('button', { class: 'breit', onclick: wende }, tr('Karte umdrehen')),
    wechsleArtwork && h('button', { class: 'breit', title: tr('Ändert nur, wie die Karte in diesem Deck aussieht. Besitzen musst du die Ausgabe nicht.'), onclick: wechsleArtwork }, tr('Anderes Artwork fürs Deck')),
    h('h2', {}, k.name), k.englisch !== k.name && h('small', {}, k.englisch), h('div', { class: 'kosten' }, mana(k.kosten)),
    h('p', { class: 'typzeile' }, k.typDeutsch ?? k.typ), h('div', { class: 'regeln' }, regeltext(k.textDeutsch ?? k.text), (k.sta ?? k.loy) !== null && h('p', { class: 'werte' }, k.sta !== null ? `${k.sta}/${k.wid}` : tr`Loyalität ${k.loy}`)),
    k.textDeutsch && h('details', { class: 'original' }, h('summary', {}, tr('Aktueller englischer Regeltext')), h('div', { class: 'regeln' }, regeltext(k.text))),
    passt.el,
    k.kommandeur && h('button', { class: 'haupt breit', onclick: () => zustand.gehe('bauer', { kommandeur: id }) }, tr('Deck um diesen Commander bauen')),
    eigene.length > 0 && !k.typ.split(' // ')[0].includes('Land') && k.legal.some((f) => f.id === 'commander' && f.stand !== 'nein') && h('button', { class: k.kommandeur ? 'breit' : 'haupt breit', title: tr('Sucht unter deinen Commandern den passenden und baut die Karte auf jeden Fall ein.'), onclick: () => waehleKommandeurFuer(id, k.name) }, tr('Deck um diese Karte bauen')),
    h('h3', {}, tr('In deiner Sammlung')),
    eigene.length ? h('ul', { class: 'besitz' }, eigene.map(eintrag)) : h('p', { class: 'leise' }, tr('Diese Karte besitzt du noch nicht.')),
    h('button', { class: 'breit', onclick: () => oeffneHinzufuegen(id, k.name) }, tr('Exemplar hinzufügen')),
    h('button', { class: 'breit', title: tr('In Originalgröße drucken oder als PDF speichern'), onclick: () => zeigeDruck({ titel: k.name, karten: [{ name: k.name, druck: gezeigt.druck, rueck: gezeigt.rueck, anzahl: 1 }] }) }, tr('Karte drucken')),
    weitereDecks.length > 0 && [h('h3', {}, tr('In deinen Decks')), h('ul', { class: 'verweise' }, weitereDecks.map((d) => h('li', {}, h('button', { class: 'link', onclick: () => zustand.gehe('deck', d.id) }, d.name))))],
    h('h3', {}, tr('Überblick')),
    h('p', {}, tr`Günstigster Druck: ${euro(k.preis)}`, k.rang && h('br'), k.rang && tr`EDHREC-Rang: ${zahl(k.rang)}`, k.rollen.length > 0 && h('br'), k.rollen.length > 0 && tr`Rolle im Deck: ${k.rollen.map((r) => zustand.status.rollen[r]).join(', ')}`, k.gc && [h('br'), tr('Steht auf der Game-Changer-Liste')]),
    h('p', { class: 'formate' }, formate.length ? `Legal in ${formate.map((f) => f.name + (f.stand === 'eingeschraenkt' ? tr(' (eingeschränkt)') : '')).join(', ')}` : tr('In keinem Format legal')),
    h('div', { class: 'knoepfe' },
      h('button', { onclick: () => versuche(() => mtg.link(`https://www.cardmarket.com/${SPRACHE}/Magic/Products/Search?searchString=${encodeURIComponent(k.englisch.split(' // ')[0])}`)) }, 'Cardmarket'),
      h('button', { onclick: () => versuche(() => mtg.link(`https://scryfall.com/search?q=${encodeURIComponent(`!"${k.englisch}"`)}`)) }, 'Scryfall')),
  );
  seite.hidden = false;
  seite.scrollTop = 0;
}

document.addEventListener('sammlung-geaendert', () => {
  if (offen && !document.querySelector('dialog[open]')) zeigeDetail(offen.id, offen);
});
