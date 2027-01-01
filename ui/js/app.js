// Einstieg: Navigation und Ersteinrichtung.

import { tr, SPRACHE, uebersetzeSeite } from './sprache.js';
import { mtg, h, setze, datum, auswahl, melde, versuche, warteAnzeige, verbergeVorschau } from './basis.js';
import { zustand } from './zustand.js';
import { zeigeSammlung } from './sammlung.js';
import { zeigeDecks, zeigeDeck } from './decks.js';
import { zeigeBauer } from './bauer.js';
import { zeigeSpiel } from './spiel.js';
import { zeigeGegner } from './gegner.js';
import { zeigeUeber, zeigeNeues } from './ueber.js';
import { zeigeSicherungen } from './sicherungen.js';
import { schliesseDetail } from './detail.js';
import { stimmung, stimmungFuer } from './stimmung.js';

const ANSICHTEN = { sammlung: zeigeSammlung, decks: zeigeDecks, deck: zeigeDeck, spiel: zeigeSpiel, gegner: zeigeGegner, bauer: zeigeBauer };
const inhalt = document.getElementById('inhalt');

export function gehe(ziel, ...args) {
  verbergeVorschau();
  schliesseDetail();
  if (zustand.ansicht === 'gegner' && ziel !== 'gegner') mtg.gegner('verlassen').catch(() => {});
  zustand.ansicht = ziel;
  const bereich = ['deck', 'spiel', 'gegner'].includes(ziel) ? 'decks' : ziel;
  for (const b of document.querySelectorAll('#leiste [data-ziel]')) {
    if (b.dataset.ziel === bereich) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  inhalt.scrollTop = 0;
  if (ziel === 'spiel') stimmung(null);
  else if (ziel !== 'deck') stimmungFuer(ziel); // Ein Deck zeigt das Artwork seines Commanders.
  ANSICHTEN[ziel](inhalt, ...args);
}
zustand.gehe = gehe;

function zeigeDatenstand() {
  const alt = zustand.status.stand && Date.now() - new Date(zustand.status.stand) > 14 * 86400000;
  setze(document.getElementById('datenstand'),
    h('small', { title: tr('Brewbinder holt neue Preise einmal am Tag von selbst, solange das Programm offen ist.') }, zustand.status.stand ? tr`Preise und Karten vom ${datum(zustand.status.stand)}` : tr('Keine Kartendaten')),
    h('button', { class: alt ? '' : 'leise', onclick: aktualisiereKartendaten }, tr('Kartendaten aktualisieren')),
  );
}

async function aktualisiereKartendaten() {
  const ziel = document.getElementById('datenstand');
  setze(ziel, warteAnzeige(tr('Kartendaten werden geladen …')));
  const ergebnis = await versuche(() => mtg.dienst('kartendatenLaden'));
  zustand.status = await mtg.dienst('status');
  await zustand.ladeSammlung();
  zeigeDatenstand();
  if (ergebnis) melde(tr('Karten und Preise sind auf dem neuesten Stand.'), 'gut');
}

// ---------- Tägliche Aktualisierung ----------
// Scryfall erneuert Karten und Preise einmal am Tag. Brewbinder fragt nach, sobald die eigenen Daten älter als 20 Stunden sind,
// beim Start und danach stündlich; geladen wird nur, wenn es wirklich Neueres gibt. Ohne Internet passiert einfach nichts.
const TAG = 20 * 3600000;
let zuletztGefragt = 0;
async function aktualisiereVonSelbst() {
  const stand = zustand.status?.stand;
  if (!zustand.status?.bereit || !stand || Date.now() - new Date(stand) < TAG || Date.now() - zuletztGefragt < 3 * 3600000) return;
  zuletztGefragt = Date.now();
  const ziel = document.getElementById('datenstand');
  setze(ziel, h('small', {}, tr('Neue Preise werden geladen …')));
  try {
    const ergebnis = await mtg.dienst('kartendatenPruefen');
    zustand.status = await mtg.dienst('status');
    if (ergebnis) {
      await zustand.ladeSammlung();
      melde(tr('Preise und Kartendaten sind jetzt von heute.'), 'gut');
    }
  } catch {
    // Kein Internet oder Scryfall nicht erreichbar: beim nächsten Mal wieder.
  }
  zeigeDatenstand();
}

function zeigeErsteinrichtung() {
  const starten = async () => {
    setze(inhalt, h('section', { class: 'willkommen' }, h('h1', {}, tr('Kartendaten werden eingerichtet')), warteAnzeige(tr('Einen Moment …'))));
    const ok = await versuche(() => mtg.dienst('kartendatenLaden'));
    if (!ok) return zeigeErsteinrichtung();
    await starte();
  };
  setze(inhalt, h('section', { class: 'willkommen' },
    h('h1', {}, tr('Einmal die Kartendaten laden')),
    h('p', {}, tr('Die App braucht das Verzeichnis aller Magic-Karten (rund 65 MB von Scryfall). Danach funktionieren Suche, Sammlung und Decks auch ohne Internet.')),
    h('button', { class: 'haupt', onclick: starten }, tr('Kartendaten laden'))));
}

function zeigeUpdate(stand) {
  document.dispatchEvent(new CustomEvent('update-stand', { detail: stand }));
  setze(document.getElementById('update'),
    stand.art === 'laedt' && h('small', {}, tr`Update ${stand.version} wird geladen: ${stand.prozent} %`),
    stand.art === 'bereit' && [
      h('small', {}, tr`Version ${stand.version} ist bereit.`),
      h('button', { class: 'link', onclick: () => versuche(() => zeigeNeues('update')) }, tr('Was ist neu?')),
      h('button', { class: 'haupt', onclick: () => versuche(mtg.updateNeustart), title: tr('Sonst wird sie beim nächsten Schließen eingespielt.') }, tr('Jetzt neu starten')),
    ]);
}

function zeigeSprachwahl() {
  // Das Programm startet die Oberfläche danach in der neuen Sprache neu.
  setze(document.getElementById('sprachwahl'), auswahl([['de', 'Deutsch'], ['en', 'English']], SPRACHE, (s) => versuche(() => mtg.setzeSprache(s)), 'Sprache / Language'));
}

async function starte() {
  zustand.status = await mtg.dienst('status');
  zeigeDatenstand();
  if (!zustand.status.bereit) return zeigeErsteinrichtung();
  await zustand.ladeSammlung();
  gehe('sammlung');
  setTimeout(aktualisiereVonSelbst, 20000);
  setInterval(aktualisiereVonSelbst, 3600000);
}

for (const b of document.querySelectorAll('#leiste [data-ziel]')) b.addEventListener('click', () => gehe(b.dataset.ziel));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !document.querySelector('dialog[open]')) schliesseDetail();
});

// Ein Klick auf eine freie Fläche schließt die Kartendetails. Wer dabei Text markiert hat, wollte das nicht.
document.addEventListener('click', (e) => {
  if (!e.target.closest('#seite, dialog, button, a, input, select, textarea, label, summary') && getSelection().isCollapsed) schliesseDetail();
});

document.getElementById('sicherungen').addEventListener('click', () => versuche(zeigeSicherungen));
document.getElementById('ueber').addEventListener('click', () => versuche(zeigeUeber));

uebersetzeSeite();
zeigeSprachwahl();
mtg.beiUpdate(zeigeUpdate);
versuche(async () => zeigeUpdate(await mtg.updateStand()));
versuche(starte).then(() => versuche(() => zeigeNeues('einmal')));
