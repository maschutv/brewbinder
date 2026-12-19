// Auswahl einer Ausgabe: Edition und Artwork als Bilder, dazu Foil, Sprache, Zustand und Anzahl.

import { tr } from './sprache.js';
import { mtg, h, setze, euro, kartenbild, auswahl, dialog, versuche } from './basis.js';
import { ZUSTAENDE, SPRACHEN, FOIL, SELTENHEIT } from './zustand.js';

/**
 * start:  vorausgewählte Werte { druck, foil, sprache, zustand, anzahl }
 * max:    höchste Anzahl
 * felder: 'alle' oder 'ausgabe' (ohne Sprache und Zustand)
 * knopf:  Beschriftung; beiWahl({ druck, foil, sprache, zustand, anzahl }) wird beim Klick aufgerufen
 */
export async function druckwahl({ karte, name, start = {}, max = 999, felder = 'alle', knopf, beiWahl }) {
  const drucke = await versuche(() => mtg.dienst('drucke', karte));
  if (!drucke) return null;
  const papier = drucke.filter((d) => d.papier || d.id === start.druck);
  const liste = papier.length ? papier : drucke;
  const werte = { anzahl: 1, foil: 'normal', sprache: 'en', zustand: 'near_mint', ...start };
  let wahl = liste.find((d) => d.id === start.druck) ?? liste[0];
  const form = h('div', { class: 'angaben' });

  const zeichne = () => {
    const moeglich = FOIL.filter((_, i) => wahl.finish & (1 << i));
    if (moeglich.length && !moeglich.some(([f]) => f === werte.foil)) werte.foil = moeglich[0][0];
    setze(form,
      h('p', {}, h('strong', {}, wahl.setName), tr` · Nr. ${wahl.nr} · ${SELTENHEIT[wahl.seltenheit] ?? wahl.seltenheit} · ${euro(werte.foil === 'normal' ? wahl.eur ?? wahl.eurFoil : wahl.eurFoil ?? wahl.eur)}`),
      max > 1 && h('input', { type: 'number', min: 1, max, value: werte.anzahl, 'aria-label': tr('Anzahl'), oninput: (e) => (werte.anzahl = Number(e.target.value)) }),
      auswahl(moeglich.length ? moeglich : FOIL, werte.foil, (w) => { werte.foil = w; zeichne(); }, tr('Ausführung')),
      felder === 'alle' && auswahl(SPRACHEN, werte.sprache, (w) => (werte.sprache = w), tr('Sprache')),
      felder === 'alle' && auswahl(ZUSTAENDE, werte.zustand, (w) => (werte.zustand = w), tr('Zustand')),
      h('button', { class: 'haupt', onclick: () => beiWahl({ druck: wahl.id, foil: werte.foil, sprache: werte.sprache, zustand: werte.zustand, anzahl: werte.anzahl }) }, knopf),
      max > 1 && max < 999 && h('small', {}, tr`Du hast ${max} Exemplare. Die Anzahl bestimmt, wie viele davon geändert werden.`));
  };
  const knoepfe = liste.map((d) => h('button', { class: 'druck', 'aria-pressed': String(d === wahl), title: tr`${d.setName}, Nr. ${d.nr}`, onclick: (e) => {
    for (const b of knoepfe) b.setAttribute('aria-pressed', String(b === e.currentTarget));
    wahl = d;
    zeichne();
  } }, kartenbild(d.id, name), h('small', {}, `${d.set.toUpperCase()} ${d.nr}`), h('small', {}, d.datum.slice(0, 4))));
  zeichne();
  const el = h('div', { class: 'druckwahl' }, h('h3', {}, name), form, h('div', { class: 'druckgitter' }, knoepfe));
  return { el, zeigeWahl: () => start.druck && knoepfe[liste.indexOf(wahl)].scrollIntoView({ block: 'center' }) };
}

/** Dialog, um für vorhandene Exemplare Edition, Artwork oder Foil zu wechseln. beiWahl liefert true, wenn es geklappt hat. */
export async function oeffneAusgabewechsel({ beiWahl, ...angaben }) {
  const wahl = await druckwahl({ ...angaben, max: angaben.start.anzahl, knopf: tr('Übernehmen'), beiWahl: async (neu) => {
    if (await beiWahl(neu)) d.zu();
  } });
  if (!wahl) return;
  const d = dialog(tr('Edition, Artwork und Foil ändern'), h('div', { class: 'drucke' }, wahl.el), { breit: true });
  wahl.zeigeWahl();
}
