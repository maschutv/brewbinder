// Ansicht „Deckbauer“: Format wählen, Kommandeur oder Turnierdeck wählen, Wünsche angeben, Deck erhalten.

import { tr, GEBIET } from './sprache.js';
import { mtg, h, setze, zahl, euro, prozent, kartenbild, farbpunkte, auswahl, melde, versuche, verzoegert, nurLetzte, warteAnzeige, verbergeVorschau } from './basis.js';
import { zustand, deckEintraege } from './zustand.js';
import { deckFlaeche } from './deckansicht.js';
import { kopiereDeck } from './decks.js';

const wahl = { format: 'commander', kommandeure: [], thema: '', stufe: 3, kombos: false, nurFreie: false, maxPreis: '', zukauf: 0, budget: '' };
const STUFEN = {
  2: ['Core (Bracket 2)', tr('Entspannte Runden: keine Game Changer, keine Two-Card-Combos')],
  3: ['Upgraded (Bracket 3)', tr('Starkes Deck mit höchstens drei Game Changern')],
  4: ['Optimized (Bracket 4)', tr('So stark wie möglich: niedrige Manakurve, Tutoren, keine Grenzen')],
};
const betrag = (s) => {
  const n = Number(String(s).replace(',', '.'));
  return s === '' || !Number.isFinite(n) || n < 0 ? null : n;
};

export async function zeigeBauer(ziel, { kommandeur = null } = {}) {
  if (kommandeur) {
    const k = await versuche(() => mtg.dienst('karteDetail', kommandeur));
    if (!zustand.format(wahl.format).kommandeur) wahl.format = 'commander';
    if (k) Object.assign(wahl, { kommandeure: [k], thema: '' });
  }
  const koerper = h('div', { class: 'bauer' });
  const formate = zustand.status.formate.filter((f) => f.kommandeur || f.turnier);
  const formatKnopf = (f) => h('button', { 'aria-pressed': String(f.id === wahl.format), onclick: () => {
    if (f.kommandeur !== zustand.format(wahl.format).kommandeur) wahl.kommandeure = [];
    wahl.format = f.id;
    zeigeBauer(ziel);
  } }, f.name);
  setze(ziel,
    h('header', { class: 'seitenkopf' }, h('div', {}, h('h1', {}, tr('Deckbauer')), h('p', { class: 'zusammen' }, tr('Baut aus deiner Sammlung und vergleicht mit echten Decks: EDHREC für Commander, MTGO-Turniere für die anderen Formate.')))),
    h('div', { class: 'formatwahl' },
      h('div', { role: 'group', 'aria-label': tr('Formate mit Commander') }, h('span', {}, tr('Mit Commander')), formate.filter((f) => f.kommandeur).map(formatKnopf)),
      h('div', { role: 'group', 'aria-label': tr('Formate ohne Commander') }, h('span', {}, tr('Ohne Commander')), formate.filter((f) => !f.kommandeur).map(formatKnopf))),
    koerper);
  if (!zustand.format(wahl.format).kommandeur) return zeigeArchetypen(ziel, koerper);
  return wahl.kommandeure.length && (zustand.format(wahl.format).kommandeur !== 'oathbreaker' || wahl.kommandeure.length === 2) ? zeigeWuensche(ziel, koerper) : zeigeKommandeure(ziel, koerper);
}

// ---------- Kommandeur ----------

function kartenwahl({ titel, laden, beiWahl, zusatz = null, mitAlle = true }) {
  const gitter = h('div', { class: 'gitter mittel' });
  const suche = nurLetzte();
  let text = '';
  let nurSammlung = true;
  const lade = () => suche(() => laden(text, nurSammlung), (liste) => setze(gitter, ...(liste.length
    ? liste.slice(0, 300).map((k) => h('button', { class: `karte ${k.besitz === 0 ? 'fremd' : ''}`, title: k.name, onclick: () => beiWahl(k) }, h('span', { class: 'bild' }, kartenbild(k.druck, k.name)), h('span', { class: 'unter' }, h('span', { class: 'name' }, k.name), k.besitz === 0 && h('span', { class: 'preis' }, euro(k.preis)))))
    : [h('div', { class: 'leer' }, h('p', {}, tr('Keine passende Karte gefunden.')))])));
  lade();
  return [h('div', { class: 'schritt' }, h('h2', {}, titel), zusatz,
    h('input', { type: 'search', placeholder: tr('Nach Namen suchen'), 'aria-label': tr('Nach Namen suchen'), oninput: verzoegert((e) => { text = e.target.value; lade(); }) }),
    mitAlle && h('label', { class: 'haken' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { nurSammlung = e.target.checked; lade(); } }), tr('nur aus meiner Sammlung'))), gitter];
}

function zeigeKommandeure(ziel, koerper, partnerVon = null) {
  const art = zustand.format(wahl.format).kommandeur;
  if (art === 'oathbreaker' && wahl.kommandeure.length === 1) {
    const [eid] = wahl.kommandeure;
    return setze(koerper, ...kartenwahl({
      titel: tr`Signature Spell für ${eid.name} wählen`, mitAlle: false,
      laden: async (text) => (await mtg.dienst('signaturzauber', { oathbreaker: eid.karte })).filter((k) => k.name.toLowerCase().includes(text.toLowerCase())),
      beiWahl: (k) => { wahl.kommandeure = [eid, k]; zeigeBauer(ziel); },
    }));
  }
  setze(koerper, ...kartenwahl({
    titel: partnerVon ? tr`Partner für ${partnerVon.name} wählen` : art === 'oathbreaker' ? tr('Planeswalker wählen') : tr('Commander wählen'),
    zusatz: partnerVon && h('button', { onclick: () => zeigeBauer(ziel) }, tr('Ohne Partner weiter')),
    laden: (text, nurSammlung) => mtg.dienst('kommandeure', { format: wahl.format, nurSammlung, text, partnerVon: partnerVon?.karte ?? null }),
    beiWahl: (k) => {
      wahl.kommandeure = partnerVon ? [partnerVon, k] : [k];
      wahl.thema = '';
      zeigeBauer(ziel);
    },
  }));
}

// ---------- Wünsche ----------

const kaufWuensche = () => [
  h('label', {}, tr('Vorschläge bis höchstens (€ je Karte)'), h('input', { type: 'text', inputmode: 'decimal', placeholder: tr('egal'), value: wahl.maxPreis, oninput: (e) => (wahl.maxPreis = e.target.value) })),
  h('label', {}, tr('Davon gleich einbauen'), auswahl([[0, tr('Nichts, nur meine Sammlung')], [5, tr('Bis zu 5 Karten')], [10, tr('Bis zu 10 Karten')], [20, tr('Bis zu 20 Karten')], [40, tr('Bis zu 40 Karten')]], wahl.zukauf, (w) => (wahl.zukauf = Number(w)), tr('Zukauf'))),
  h('label', {}, tr('Budget dafür (€)'), h('input', { type: 'text', inputmode: 'decimal', placeholder: tr('egal'), value: wahl.budget, oninput: (e) => (wahl.budget = e.target.value) })),
  h('label', { class: 'haken' }, h('input', { type: 'checkbox', checked: wahl.nurFreie, onchange: (e) => (wahl.nurFreie = e.target.checked) }), tr('Karten aus meinen anderen Decks nicht verwenden')),
];
const kaufOptionen = () => ({ nurFreie: wahl.nurFreie, maxPreis: betrag(wahl.maxPreis), zukauf: wahl.zukauf, zukaufBudget: betrag(wahl.budget) });

async function zeigeWuensche(ziel, koerper) {
  const themenfeld = h('label', {}, tr('Strategie'), h('select', { disabled: true }, h('option', {}, tr('wird geladen …'))));
  const stufen = h('div', { class: 'wahl', role: 'group', 'aria-label': tr('Spielstärke') }, Object.entries(STUFEN).map(([s, [name, text]]) => h('button', { 'aria-pressed': String(Number(s) === wahl.stufe), onclick: (e) => {
    wahl.stufe = Number(s);
    for (const b of stufen.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
  } }, h('strong', {}, name), h('span', {}, text))));
  const [erster, zweiter] = wahl.kommandeure;
  const kannPartner = !zweiter && (await versuche(() => mtg.dienst('kommandeure', { format: wahl.format, nurSammlung: false, text: '', partnerVon: erster.karte })))?.length > 0;
  setze(koerper, h('div', { class: 'wuensche' },
    h('div', { class: 'gewaehlt' }, wahl.kommandeure.map((k) => kartenbild(k.druck, k.name, { groesse: 'display', sofort: true })),
      h('button', { onclick: () => { wahl.kommandeure = []; zeigeBauer(ziel); } }, tr('Anderen wählen')),
      kannPartner && zustand.format(wahl.format).kommandeur !== 'oathbreaker' && h('button', { onclick: () => zeigeKommandeure(ziel, koerper, erster) }, tr('Partner dazunehmen'))),
    h('div', { class: 'formular' }, h('h2', {}, wahl.kommandeure.map((k) => k.name).join(' & ')), h('h3', {}, tr('Spielstärke')), stufen, h('h3', {}, tr('Wünsche')), themenfeld,
      h('label', { class: 'haken' }, h('input', { type: 'checkbox', checked: wahl.kombos, onchange: (e) => (wahl.kombos = e.target.checked) }), tr('Combo aus meiner Sammlung gezielt einbauen')),
      ...kaufWuensche(), h('div', { class: 'knoepfe' }, h('button', { class: 'haupt gross', onclick: () => baue(ziel, () => mtg.dienst('baueCommander', { format: wahl.format, kommandeure: wahl.kommandeure.map((k) => k.karte), thema: wahl.thema || null, stufe: wahl.stufe, kombos: wahl.kombos, ...kaufOptionen() })) }, tr('Deck bauen'))))));
  const themen = (await versuche(() => mtg.dienst('themen', wahl.kommandeure.map((k) => k.karte)))) ?? [];
  setze(themenfeld, tr('Strategie'), auswahl([['', tr('Automatisch (beste Mischung)')], ...themen.map((t) => [t.slug, tr`${t.name} (${zahl(t.decks)} Decks)`])], wahl.thema, (w) => (wahl.thema = w), tr('Strategie')));
}

// ---------- Formate ohne Kommandeur ----------

async function zeigeArchetypen(ziel, koerper) {
  const f = zustand.format(wahl.format);
  const formatId = wahl.format;
  setze(koerper, warteAnzeige(tr('Turnierdecks werden geladen … Beim ersten Mal dauert das einen Moment.')));
  const u = await versuche(() => mtg.dienst('archetypen', { format: formatId, nurFreie: wahl.nurFreie }));
  if (wahl.format !== formatId || !koerper.isConnected) return;
  if (!u) return setze(koerper, h('div', { class: 'leer' }, h('p', {}, tr('Die Turnierdecks konnten nicht geladen werden.')), h('button', { onclick: () => zeigeArchetypen(ziel, koerper) }, tr('Nochmal versuchen'))));
  const zeile = (t) => h('li', {},
    h('div', { class: 'kern' }, t.kern.map((k) => h('span', { class: k.da ? '' : 'fremd', title: `${k.name}${k.da ? '' : tr(' (fehlt dir)')}` }, kartenbild(k.druck, k.name, { groesse: 'thumb' })))),
    h('div', { class: 'typname' }, h('strong', {}, t.name, farbpunkte(t.farben)), h('small', {}, tr`${prozent(t.anteil)} der Turnierdecks${t.besterPlatz ? tr`, beste Platzierung: ${t.besterPlatz}` : ''}`)),
    h('div', { class: 'deckung' }, h('span', { class: 'bahn' }, h('span', { class: 'fuell', stil: { width: prozent(t.deckung).replace(' ', '') } })), h('small', {}, tr`${t.da} von ${t.summe} Karten vorhanden, Rest ca. ${euro(t.fehlKosten)}`)),
    h('button', { class: 'haupt', onclick: () => baue(ziel, () => mtg.dienst('baueTurnier', { format: formatId, archetyp: t.id, ...kaufOptionen() })) }, tr('Bauen')));
  setze(koerper,
    h('div', { class: 'schritt' }, h('h2', {}, tr('Welches Deck passt zu deiner Sammlung?')), h('p', {}, tr`${zahl(u.listen)} ${u.quelle ? tr`${u.quelle}-` : ''}Turnierlisten vom ${new Date(u.von).toLocaleDateString(GEBIET)} bis ${new Date(u.bis).toLocaleDateString(GEBIET)}, sortiert nach dem, was du schon hast.`, u.quelle && tr` Für ${f.name} gibt es keine eigenen Turnierdaten.`)),
    h('details', { class: 'optionen' }, h('summary', {}, tr('Kauf-Optionen')), h('div', { class: 'formular quer' }, kaufWuensche())),
    h('ul', { class: 'archetypen' }, u.typen.map(zeile)));
}

// ---------- Ergebnis ----------

async function baue(ziel, aktion) {
  setze(ziel, h('section', { class: 'willkommen' }, h('h1', {}, tr('Dein Deck wird gebaut')), warteAnzeige(tr('Einen Moment …'))));
  const r = await versuche(aktion);
  if (!r) return zeigeBauer(ziel);
  zeigeErgebnis(ziel, r);
}

function zeigeErgebnis(ziel, r) {
  verbergeVorschau();
  const name = h('input', { type: 'text', class: 'titel', value: r.titel, maxlength: 120, 'aria-label': tr('Name des Decks') });
  const flaeche = deckFlaeche(r, { beiAenderung: (d) => mtg.dienst('deckEntwurf', { name: name.value, format: r.format, karten: d.karten }), vorschlaege: { kaufen: r.vorschlaege }, zusatz: r });
  const quelle = r.turnier
    ? tr`Vorlage: ${r.turnier.event} vom ${new Date(r.turnier.datum).toLocaleDateString(GEBIET)}${r.turnier.platz ? tr`, Platz ${r.turnier.platz}` : ''}. Davon hast du ${r.turnier.da} von ${r.turnier.summe} Karten.`
    : tr`Ausgewählt aus ${zahl(r.pool)} passenden Karten deiner Sammlung${r.statistikDecks ? tr`, abgeglichen mit ${zahl(r.statistikDecks)} echten Decks` : ''}.`;
  setze(ziel,
    h('header', { class: 'seitenkopf' }, h('div', { class: 'decktitel' }, name, h('p', { class: 'zusammen' }, zustand.format(r.format).name, ' · ', quelle)),
      h('div', { class: 'knoepfe' }, h('button', { onclick: () => zeigeBauer(ziel) }, tr('Zurück')), h('button', { onclick: () => kopiereDeck(flaeche.deck()) }, tr('Liste kopieren')), h('button', { class: 'haupt', onclick: async () => {
        const d = await versuche(() => mtg.dienst('deckSpeichern', { name: name.value, format: r.format, karten: deckEintraege(flaeche.deck().karten) }));
        if (!d) return;
        melde(tr('Deck gespeichert.'), 'gut');
        zustand.gehe('deck', d.id);
      } }, tr('Deck speichern')))),
    r.hinweise.length > 0 && h('div', { class: 'hinweise' }, r.hinweise.map((t) => h('p', {}, t))),
    r.profil.length > 0 && h('p', { class: 'strategie' }, h('span', {}, tr('Erkannte Strategie: ')), r.profil.join(', ')),
    flaeche.el);
}
