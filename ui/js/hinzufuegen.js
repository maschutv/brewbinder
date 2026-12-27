// Dialog „Karten hinzufügen“: Karte suchen, Druck wählen, Ausführung angeben. Bleibt für die nächste Karte offen.

import { tr } from './sprache.js';
import { mtg, h, setze, kartenbild, dialog, melde, versuche, verzoegert, nurLetzte, verbergeVorschau } from './basis.js';
import { zustand } from './zustand.js';
import { druckwahl } from './druckwahl.js';
import { bereiteDecksVor, passtInDecks } from './passung.js';

// Sprache und Zustand bleiben für die nächste Karte erhalten, weil man meist ganze Stapel gleich einträgt.
const merker = { sprache: 'en', zustand: 'near_mint' };

export function oeffneHinzufuegen(id = null, name = '') {
  const treffer = h('div', { class: 'treffer' });
  const rechts = h('div', { class: 'drucke' }, h('p', { class: 'leise' }, tr('Suche links eine Karte, dann wählst du hier den passenden Druck.')));
  const suche = nurLetzte();

  const zeigeTreffer = (liste, text) => {
    setze(treffer, ...liste.map((k) => h('button', { class: 'zeile', onclick: (e) => {
      treffer.querySelector('[aria-current]')?.removeAttribute('aria-current');
      e.currentTarget.setAttribute('aria-current', 'true');
      waehleKarte(k.karte, k.name);
    } }, kartenbild(k.druck, k.name, { groesse: 'thumb' }), h('span', {}, h('strong', {}, k.deutsch ?? k.name), h('small', {}, k.deutsch ? k.name : k.typ)), k.besitz > 0 && h('span', { class: 'hat' }, `${k.besitz}×`))));
    if (!liste.length) setze(treffer, h('p', { class: 'leise' }, tr`Keine Karte mit dem Namen „${text}“ gefunden.`));
  };
  const eingabe = h('input', { type: 'search', placeholder: tr('Kartenname'), value: name, 'aria-label': tr('Kartenname'), oninput: verzoegert((e) => {
    const text = e.target.value.trim();
    if (text.length < 2) return setze(treffer);
    suche(() => mtg.dienst('suche', text), (l) => zeigeTreffer(l, text));
  }) });

  async function waehleKarte(karte, kartenname) {
    setze(decks, h('h3', {}, tr('Passt in deine Decks')), h('p', { class: 'fuer' }, kartenname), passtInDecks(karte, { vorDeck: () => d.zu() }).el);
    const wahl = await druckwahl({ karte, name: kartenname, start: { ...merker }, knopf: tr('Zur Sammlung hinzufügen'), beiWahl: async (neu) => {
      Object.assign(merker, { sprache: neu.sprache, zustand: neu.zustand });
      if (!(await versuche(() => mtg.dienst('einfuegen', neu)))) return;
      melde(tr`${neu.anzahl}× ${kartenname} zur Sammlung hinzugefügt.`, 'gut');
      await zustand.ladeSammlung();
      eingabe.select();
      eingabe.focus();
    } });
    if (wahl) setze(rechts, wahl.el);
  }

  // Daneben steht, in welche der eigenen Decks die angeklickte Karte passt. Ohne Commander-Deck bleibt der Platz den Drucken.
  const decks = h('section', { class: 'passtspalte', hidden: true, 'aria-label': tr('Passt in deine Decks') }, h('h3', {}, tr('Passt in deine Decks')),
    h('p', { class: 'leise' }, tr('Klick links eine Karte an. Hier siehst du dann sofort, in welches deiner Decks sie passt. Eintragen musst du sie dafür nicht.')));
  const d = dialog(tr('Karten hinzufügen'), h('div', { class: 'hinzufuegen' }, h('div', { class: 'suche' }, eingabe, treffer), rechts, decks), { breit: true, beimSchliessen: verbergeVorschau });
  bereiteDecksVor().then((anzahl) => {
    decks.hidden = !anzahl;
    d.el.classList.toggle('mitdecks', anzahl > 0);
  });
  eingabe.focus();
  if (id) waehleKarte(id, name);
}
