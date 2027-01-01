// Auswahl einer Ausgabe: Edition und Artwork als Bilder, dazu Foil, Sprache, Zustand und Anzahl.

import { tr } from './sprache.js';
import { mtg, h, setze, euro, kartenbild, auswahl, dialog, versuche } from './basis.js';
import { ZUSTAENDE, SPRACHEN, FOIL, SELTENHEIT } from './zustand.js';

/**
 * start:  vorausgewählte Werte { druck, foil, sprache, zustand, anzahl }
 * max:    höchste Anzahl
 * felder: 'alle' oder 'ausgabe' (ohne Sprache und Zustand)
 * knopf:  Beschriftung; beiWahl({ druck, foil, sprache, zustand, anzahl }) wird beim Klick aufgerufen
 * zusatz: weiteres Element über den Knöpfen
 * abbrechen: gesetzt beim Bearbeiten vorhandener Exemplare; dann Kartenbild links, Angaben rechts, Editionen nur auf Wunsch
 */
const feld = (titel, inhalt) => h('label', { class: 'feld' }, h('span', {}, titel), inhalt);

export async function druckwahl({ karte, name, start = {}, max = 999, felder = 'alle', knopf, beiWahl, zusatz = null, abbrechen = null }) {
  const bearbeiten = Boolean(abbrechen);
  const drucke = await versuche(() => mtg.dienst('drucke', karte));
  if (!drucke) return null;
  const papier = drucke.filter((d) => d.papier || d.id === start.druck);
  const liste = papier.length ? papier : drucke;
  const werte = { anzahl: 1, foil: 'normal', ...start, sprache: start.sprache || 'en', zustand: start.zustand || 'near_mint' };
  let wahl = liste.find((d) => d.id === start.druck) ?? liste[0];
  const form = h('div', { class: bearbeiten ? 'exemplar' : 'angaben' });
  const bild = h('div', { class: 'exemplarbild' });
  // Beim Bearbeiten von Sammlungskarten ist die Edition selten das Ziel: Die Auswahl klappt erst auf Wunsch auf.
  let gitterOffen = !bearbeiten || felder === 'ausgabe' || liste.length === 1;
  // Beim Bearbeiten mehrerer Exemplare: nur einen Teil ändern, etwa 1 von 3 auf Deutsch.
  const teilen = max > 1 && max < 999;
  const teilung = h('p', { class: 'teilung' });
  const zeigeTeilung = () => {
    if (!teilen) return;
    const n = Math.min(Math.max(Math.trunc(werte.anzahl) || 1, 1), max);
    if (felder === 'ausgabe') return setze(teilung, n === max
      ? tr`Alle ${max} bekommen dieses Artwork. Willst du verschiedene mischen, stell eine kleinere Zahl ein.`
      : tr`${n} von ${max} bekommen dieses Artwork, ${max - n} bleiben, wie sie sind.`);
    setze(teilung, n === max
      ? tr`Alle ${max} Exemplare werden geändert. Willst du sie aufteilen, etwa nach Sprache, stell eine kleinere Zahl ein.`
      : tr`${n} von ${max} bekommen die neuen Angaben, ${max - n} bleiben, wie sie sind. Danach stehen beide getrennt in deiner Sammlung.`);
  };

  const zeichne = () => {
    const moeglich = FOIL.filter((_, i) => wahl.finish & (1 << i));
    if (moeglich.length && !moeglich.some(([f]) => f === werte.foil)) werte.foil = moeglich[0][0];
    const ausgabe = [h('strong', {}, wahl.setName), tr` · Nr. ${wahl.nr} · ${SELTENHEIT[wahl.seltenheit] ?? wahl.seltenheit} · ${euro(werte.foil === 'normal' ? wahl.eur ?? wahl.eurFoil : wahl.eurFoil ?? wahl.eur)}`];
    const anzahl = max > 1 && feld(teilen ? tr`Wie viele von ${max}?` : tr('Anzahl'), h('input', { type: 'number', min: 1, max, value: werte.anzahl, 'aria-label': tr('Anzahl'), oninput: (e) => {
      werte.anzahl = Number(e.target.value);
      zeigeTeilung();
    } }));
    const foil = feld(tr('Ausführung'), auswahl(moeglich.length ? moeglich : FOIL, werte.foil, (w) => { werte.foil = w; zeichne(); }, tr('Ausführung')));
    const sprache = felder === 'alle' && feld(tr('Sprache'), auswahl(SPRACHEN, werte.sprache, (w) => (werte.sprache = w), tr('Sprache')));
    const zust = felder === 'alle' && feld(tr('Zustand'), auswahl(ZUSTAENDE, werte.zustand, (w) => (werte.zustand = w), tr('Zustand')));
    const los = h('button', { class: 'haupt', onclick: () => beiWahl({ druck: wahl.id, foil: werte.foil, sprache: werte.sprache, zustand: werte.zustand, anzahl: werte.anzahl }) }, knopf);
    if (!bearbeiten) setze(form, h('p', {}, ausgabe), anzahl, foil, sprache, zust, los, teilen && teilung);
    else {
      setze(bild, kartenbild(wahl.id, name, { sofort: true }));
      setze(form,
        h('h3', {}, name),
        h('div', { class: 'abschnitt' }, h('span', { class: 'titel' }, tr('Edition')), h('p', {}, ausgabe),
          liste.length > 1 && felder === 'alle' && h('button', { class: 'klein', 'aria-expanded': String(gitterOffen), onclick: klappe }, gitterOffen ? tr('Editionen ausblenden') : tr`Andere Edition oder Artwork wählen (${liste.length})`)),
        h('div', { class: 'felder' }, sprache, zust, foil, anzahl),
        teilen && teilung,
        zusatz,
        h('div', { class: 'knoepfe aktionen' }, h('button', { onclick: abbrechen }, tr('Abbrechen')), los));
    }
    zeigeTeilung();
  };
  const knoepfe = liste.map((d) => h('button', { class: 'druck', 'aria-pressed': String(d === wahl), title: tr`${d.setName}, Nr. ${d.nr}`, onclick: (e) => {
    for (const b of knoepfe) b.setAttribute('aria-pressed', String(b === e.currentTarget));
    wahl = d;
    zeichne();
  } }, kartenbild(d.id, name), h('small', {}, `${d.set.toUpperCase()} ${d.nr}`), h('small', {}, d.datum.slice(0, 4))));
  const gitter = h('div', { class: 'druckgitter', hidden: !gitterOffen }, knoepfe);
  // Von einem Standardland gibt es Hunderte Ausgaben.
  const filter = liste.length > 30 && felder === 'ausgabe' && h('input', { type: 'search', class: 'druckfilter', placeholder: tr`${liste.length} Ausgaben: Edition suchen`, 'aria-label': tr('Edition suchen'), oninput: (e) => {
    const t = e.target.value.trim().toLowerCase();
    liste.forEach((d, i) => (knoepfe[i].hidden = !`${d.setName} ${d.set} ${d.nr} ${d.datum.slice(0, 4)}`.toLowerCase().includes(t)));
  } });
  const zeigeWahl = () => gitterOffen && start.druck && knoepfe[liste.indexOf(wahl)].scrollIntoView({ block: 'center' });
  function klappe() {
    gitterOffen = !gitterOffen;
    gitter.hidden = !gitterOffen;
    zeichne();
    zeigeWahl();
  }
  zeichne();
  const el = bearbeiten
    ? h('div', { class: 'druckwahl bearbeiten' }, h('div', { class: 'exemplarkopf' }, bild, form), filter, gitter)
    : h('div', { class: 'druckwahl' }, h('h3', {}, name), form, gitter);
  return { el, zeigeWahl };
}

/** Dialog, um für vorhandene Exemplare Edition, Artwork, Foil, Sprache oder Zustand zu ändern. beiWahl liefert true, wenn es geklappt hat. */
export async function oeffneAusgabewechsel({ beiWahl, titel = tr('Exemplar ändern'), ...angaben }) {
  const wahl = await druckwahl({ ...angaben, max: angaben.start.anzahl, knopf: tr('Übernehmen'), abbrechen: () => d.zu(), beiWahl: async (neu) => {
    if (await beiWahl(neu)) d.zu();
  } });
  if (!wahl) return;
  const d = dialog(titel, h('div', { class: 'drucke' }, wahl.el), { breit: true });
  wahl.zeigeWahl();
}
