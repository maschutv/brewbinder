// Dialog „Karten hinzufügen“: Karte suchen, Druck wählen, Ausführung angeben. Bleibt für die nächste Karte offen.

import { tr } from './sprache.js';
import { mtg, h, setze, kartenbild, dialog, melde, versuche, verzoegert, nurLetzte } from './basis.js';
import { zustand } from './zustand.js';
import { druckwahl } from './druckwahl.js';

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
    if (text.length >= 3 && liste.length) treffer.append(h('button', { class: 'link', onclick: () => sucheDeutsch(text) }, tr('Nach deutschem Namen suchen')));
  };
  const sucheDeutsch = (text) => {
    setze(treffer, h('p', { class: 'leise' }, tr('Suche nach deutschem Namen …')));
    suche(() => mtg.dienst('sucheFremdsprachig', text), (l) => (l.length ? zeigeTreffer(l, '') : setze(treffer, h('p', { class: 'leise' }, tr`Keine Karte mit dem Namen „${text}“ gefunden.`))));
  };
  const eingabe = h('input', { type: 'search', placeholder: tr('Kartenname'), value: name, 'aria-label': tr('Kartenname'), oninput: verzoegert((e) => {
    const text = e.target.value.trim();
    if (text.length < 2) return setze(treffer);
    // Ohne englischen Treffer ist es vermutlich ein deutscher Name.
    suche(() => mtg.dienst('suche', text), (l) => (l.length || text.length < 4 ? zeigeTreffer(l, text) : sucheDeutsch(text)));
  }) });

  async function waehleKarte(karte, kartenname) {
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

  dialog(tr('Karten hinzufügen'), h('div', { class: 'hinzufuegen' }, h('div', { class: 'suche' }, eingabe, treffer), rechts), { breit: true });
  eingabe.focus();
  if (id) waehleKarte(id, name);
}
