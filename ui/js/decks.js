// Ansichten „Decks“ (Übersicht) und einzelnes Deck.

import { tr } from './sprache.js';
import { mtg, h, setze, bildAdresse, farbpunkte, auswahl, dialog, bestaetige, melde, versuche, verzoegert, mehrzahl, menue } from './basis.js';
import { zustand, deckEintraege } from './zustand.js';
import { deckFlaeche } from './deckansicht.js';
import { kopfleiste } from './kopfleiste.js';
import { inForge, forgeDialog } from './forge.js';
import { zeigeDruck } from './drucken.js';
import { stimmung } from './stimmung.js';

const formatWahl = (wert, beiWechsel) => auswahl(zustand.status.formate.map((f) => [f.id, f.name + (f.arena ? ' (Arena)' : '')]), wert, beiWechsel, 'Format');

export async function zeigeDecks(ziel) {
  const liste = await versuche(() => mtg.dienst('deckliste'));
  if (!liste) return;
  const deckKachel = (d) => h('button', { class: 'deckkarte', onclick: () => zustand.gehe('deck', d.id) },
    h('span', { class: 'kunst' }, d.bild && h('img', { src: bildAdresse(d.bild, 'art'), alt: '', loading: 'lazy' })),
    h('span', { class: 'text' }, h('strong', {}, d.name), h('span', {}, `${zustand.format(d.format).name} · ${mehrzahl(d.anzahl, tr('Karte'), tr('Karten'))}`, farbpunkte(d.ident)),
      h('span', { class: `stand ${d.fehler ? 'warn' : d.fehlt ? '' : 'gut'}` }, d.fehler ? tr('Noch nicht spielbereit') : d.fehlt ? mehrzahl(d.fehlt, tr('Karte fehlt dir'), tr('Karten fehlen dir')) : tr('Spielbereit, alles vorhanden'))));
  setze(ziel,
    kopfleiste(ziel, h('header', { class: 'seitenkopf' }, h('div', {}, h('h1', {}, 'Decks'), h('p', { class: 'zusammen' }, liste.length ? mehrzahl(liste.length, 'Deck', 'Decks') : tr('Noch keine Decks gespeichert'))),
      h('div', { class: 'knoepfe' }, h('button', { onclick: oeffneDateiimport }, tr('TXT-Dateien importieren')), h('button', { onclick: oeffneListenimport }, tr('Deckliste einfügen')), h('button', { onclick: neuesDeck }, tr('Leeres Deck')), h('button', { title: tr('Decks an Forge übergeben, Forge oder Adventure starten'), onclick: forgeDialog }, 'Forge'), h('button', { class: 'haupt', onclick: () => zustand.gehe('bauer') }, tr('Deck bauen lassen'))))),
    liste.length ? h('div', { class: 'deckgitter' }, liste.map(deckKachel)) : h('div', { class: 'leer' }, h('p', {}, tr('Lass dir ein Deck aus deiner Sammlung bauen, importiere deine Decks aus ManaBox oder Moxfield (TXT) oder füge eine Liste aus dem Internet ein.'))));
}

function neuesDeck() {
  let format = 'commander';
  const name = h('input', { type: 'text', value: tr('Neues Deck'), maxlength: 120, 'aria-label': tr('Name des Decks') });
  const d = dialog(tr('Leeres Deck anlegen'), h('div', { class: 'inhalt formular' }, h('label', {}, 'Name', name), h('label', {}, 'Format', formatWahl(format, (w) => (format = w))),
    h('div', { class: 'knoepfe' }, h('button', { class: 'haupt', onclick: async () => {
      const neu = await versuche(() => mtg.dienst('deckSpeichern', { name: name.value, format, karten: [] }));
      if (neu) {
        d.zu();
        zustand.gehe('deck', neu.id);
      }
    } }, tr('Deck anlegen')))));
  name.select();
}

const eigenHaken = (an) => {
  const feld = h('input', { type: 'checkbox', checked: an });
  return [feld, h('label', { class: 'haken' }, feld, tr('Diese Karten besitze ich zusätzlich zur Sammlungsliste')),
    h('p', { class: 'leise' }, tr('Dann gehören sie zu deiner Sammlung und stehen dem Deckbauer zur Verfügung. Schalte das aus, wenn sie schon in deiner Sammlungsliste stehen, sonst zählen sie doppelt.'))];
};
const zeigeUnbekannte = (zeilen) => zeilen.length > 0 && dialog(tr('Nicht erkannte Zeilen'), h('div', { class: 'inhalt' }, h('ul', {}, zeilen.map((z) => h('li', {}, z)))));

async function oeffneDateiimport() {
  const dateien = await versuche(() => mtg.deckdateienOeffnen());
  if (dateien) zeigeDateiimport(dateien);
}

/** dateien: Ergebnis der Dienstanfrage „deckdateien“ */
export function zeigeDateiimport(dateien) {
  const gut = dateien.filter((d) => d.karten.length);
  const leer = dateien.filter((d) => !d.karten.length);
  if (!gut.length) return melde(tr('In den gewählten Dateien wurde keine Karte erkannt.'), 'fehler');
  const [feld, ...haken] = eigenHaken(true);
  const zeile = (d) => {
    d.ersetzt = d.vorhanden;
    return h('li', {},
      h('div', { class: 'angaben' }, h('input', { type: 'text', value: d.name, maxlength: 120, 'aria-label': tr('Name des Decks'), oninput: (e) => (d.name = e.target.value) }), formatWahl(d.format, (w) => (d.format = w)),
        d.vorhanden && auswahl([[d.vorhanden, tr('Vorhandenes Deck ersetzen')], ['', tr('Als neues Deck anlegen')]], d.vorhanden, (w) => (d.ersetzt = w || null), tr('Deck mit gleichem Namen'))),
      h('small', {}, [mehrzahl(d.anzahl, tr('Karte'), tr('Karten')), d.inListe > 0 && tr`davon stehen ${d.inListe} auch in deiner Sammlungsliste`].filter(Boolean).join(', ')),
      d.unbekannt.length > 0 && h('details', { class: 'warn' }, h('summary', {}, mehrzahl(d.unbekannt.length, tr('Zeile nicht erkannt'), tr('Zeilen nicht erkannt'))), d.unbekannt.map((z) => h('p', {}, z))));
  };
  const f = dialog(tr('Decks importieren'), h('div', { class: 'inhalt' },
    h('ul', { class: 'deckimport' }, gut.map(zeile)),
    leer.length > 0 && h('p', { class: 'warn' }, tr`Ohne erkannte Karten: ${leer.map((d) => d.name).join(', ')}`),
    haken,
    h('div', { class: 'knoepfe' }, h('button', { class: 'haupt', onclick: async () => {
      const ids = await versuche(() => mtg.dienst('deckImport', gut.map((d) => ({ id: d.ersetzt, name: d.name, format: d.format, karten: d.karten })), feld.checked));
      if (!ids) return;
      f.zu();
      await zustand.ladeSammlung();
      melde(tr`${mehrzahl(ids.length, 'Deck', 'Decks')} importiert.`, 'gut');
      if (ids.length === 1) zustand.gehe('deck', ids[0]);
      else zustand.gehe('decks');
    } }, tr`${mehrzahl(gut.length, 'Deck', 'Decks')} importieren`))), { breit: true });
}

function oeffneListenimport() {
  let format = 'commander';
  const name = h('input', { type: 'text', value: tr('Importiertes Deck'), maxlength: 120, 'aria-label': tr('Name des Decks') });
  const text = h('textarea', { rows: 14, placeholder: 'Commander\n1 Krenko, Mob Boss\n\nDeck\n1 Sol Ring\n36 Mountain', 'aria-label': tr('Deckliste') });
  const hinweis = h('div', { class: 'warn' });
  const [feld, ...haken] = eigenHaken(false);
  const d = dialog(tr('Deckliste einfügen'), h('div', { class: 'inhalt formular' },
    h('p', {}, tr('Funktioniert mit kopierten Listen aus Moxfield, Archidekt, Arena, MTGGoldfish und ManaBox. Danach siehst du sofort, welche Karten dir fehlen.')),
    h('label', {}, 'Name', name), h('label', {}, 'Format', formatWahl(format, (w) => (format = w))), h('label', {}, tr('Deckliste'), text), haken, hinweis,
    h('div', { class: 'knoepfe' }, h('button', { class: 'haupt', onclick: async () => {
      const r = await versuche(() => mtg.dienst('deckAusText', text.value, format));
      if (!r) return;
      if (!r.karten.length) return setze(hinweis, tr('In diesem Text wurde keine Karte erkannt. Jede Zeile braucht die Form „1 Sol Ring“.'));
      const neu = await versuche(() => mtg.dienst('deckSpeichern', { name: name.value, format, karten: r.karten, besitz: feld.checked ? r.karten : null }));
      if (!neu) return;
      d.zu();
      if (feld.checked) await zustand.ladeSammlung();
      zustand.gehe('deck', neu.id);
      zeigeUnbekannte(r.unbekannt);
    } }, tr('Deck importieren')))), { breit: true });
}

export async function kopiereDeck(deck) {
  await versuche(async () => {
    await mtg.kopieren(await mtg.dienst('deckAlsText', { karten: deckEintraege(deck.karten) }));
    melde(tr('Deckliste kopiert. Sie lässt sich in Moxfield, Archidekt und Arena einfügen.'), 'gut');
  });
}

/** Liste kopieren, für Moxfield kopieren oder als Datei für ManaBox und Moxfield speichern. */
function exportDialog(id, entwurf) {
  const d = dialog(tr('Deck exportieren'), h('div', { class: 'inhalt' }, h('div', { class: 'wahl' },
    h('button', { onclick: () => {
      d.zu();
      kopiereDeck(entwurf);
    } }, h('strong', {}, tr('Liste kopieren')), h('span', {}, tr('Nur Anzahl und Name. Passt überall: Moxfield, Archidekt, Arena, MTGO.'))),
    h('button', { onclick: async () => {
      d.zu();
      await versuche(async () => {
        const [{ text }] = await mtg.dienst('deckExport', [id]);
        await mtg.kopieren(text);
        melde(tr('Für Moxfield kopiert, mit Edition, Nummer und Foil. In Moxfield: „New Deck“ und die Liste einfügen.'), 'gut');
      });
    } }, h('strong', {}, tr('Für Moxfield kopieren')), h('span', {}, tr('Mit Edition, Sammlernummer und Foil, damit Moxfield genau deine Drucke zeigt.'))),
    h('button', { onclick: async () => {
      d.zu();
      const datei = await versuche(() => mtg.deckExportieren(id));
      if (datei) melde(tr`Gespeichert unter ${datei}`, 'gut');
    } }, h('strong', {}, tr('Als Datei speichern (TXT)')), h('span', {}, tr('Mit Edition, Nummer und Foil. Lässt sich in ManaBox und Moxfield importieren.'))))), { breit: true });
}

export async function zeigeDeck(ziel, id) {
  const deck = await versuche(() => mtg.dienst('deck', id));
  if (!deck) return zustand.gehe('decks');
  stimmung((deck.karten.find((k) => k.zone === 'kommandeur') ?? deck.karten.toSorted((a, b) => b.mw - a.mw)[0])?.druck ?? null);
  const kopf = { name: deck.name, format: deck.format, notiz: deck.notiz };
  const eigenFeld = h('input', { type: 'checkbox', onchange: async (e) => {
    if (await versuche(() => mtg.dienst('deckBesitz', id, e.target.checked))) await zustand.ladeSammlung();
    zeigeDeck(ziel, id);
  } });
  const eigenText = h('span');
  const zeigeEigen = () => {
    eigenFeld.checked = deck.eigen > 0;
    eigenText.textContent = deck.eigen ? tr`${mehrzahl(deck.eigen, tr('Karte'), tr('Karten'))} aus diesem Deck zählen zusätzlich zur Sammlung` : tr('Karten dieses Decks zusätzlich zur Sammlung zählen');
  };
  zeigeEigen();
  const speichere = async (d) => {
    const neu = await mtg.dienst('deckSpeichern', { ...kopf, id, karten: deckEintraege(d.karten) });
    if (neu.eigen !== deck.eigen) {
      // Herausgenommene Karten gehören jetzt nur noch zur Sammlung.
      deck.eigen = neu.eigen;
      zeigeEigen();
      await zustand.ladeSammlung();
    }
    return neu;
  };
  const flaeche = deckFlaeche(deck, { beiAenderung: speichere });
  setze(ziel,
    kopfleiste(ziel, h('header', { class: 'seitenkopf' }, h('div', { class: 'decktitel' }, h('input', { type: 'text', class: 'titel', value: deck.name, maxlength: 120, 'aria-label': tr('Name des Decks'), oninput: verzoegert((e) => {
      kopf.name = e.target.value;
      versuche(() => speichere(flaeche.deck()));
    }, 500) }), formatWahl(deck.format, async (w) => {
      kopf.format = w;
      if (await versuche(() => speichere(flaeche.deck()))) zeigeDeck(ziel, id);
    }), h('label', { class: 'haken', title: tr('Einschalten, wenn dir die Karten dieses Decks gehören, aber nicht in deiner Sammlungsliste stehen.') }, eigenFeld, eigenText)),
      h('div', { class: 'knoepfe' }, h('button', { class: 'haupt', onclick: () => zustand.gehe('spiel', id) }, tr('Testspiel')), h('button', { title: tr('Gegen Computergegner spielen: Brewbinder legt das Deck in Forge ab und startet es.'), onclick: () => inForge([id]) }, tr('In Forge spielen')), h('button', { title: tr('Karten und Tokens in Originalgröße drucken oder als PDF speichern'), onclick: () => zeigeDruck({ titel: kopf.name, karten: flaeche.deck().karten, tokens: flaeche.deck().tokens }) }, tr('Drucken')), menue(tr('Mehr'), [[tr('Exportieren'), () => exportDialog(id, flaeche.deck())], [tr('Duplizieren'), async () => {
        const neu = await versuche(() => mtg.dienst('deckSpeichern', { name: tr`${kopf.name} (Kopie)`.slice(0, 120), format: kopf.format, notiz: kopf.notiz, karten: deckEintraege(flaeche.deck().karten) }));
        if (!neu) return;
        melde(tr('Das ist jetzt die Kopie. Das Original bleibt, wie es ist.'), 'gut');
        zustand.gehe('deck', neu.id);
      }], [tr('Löschen'), async () => {
        if (!(await bestaetige(tr('Deck löschen'), deck.eigen ? tr`„${kopf.name}“ wird gelöscht. ${mehrzahl(deck.eigen, tr('Karte zählt'), tr('Karten zählen'))} danach nicht mehr zu deiner Sammlung.` : tr`„${kopf.name}“ wird gelöscht. Deine Sammlung bleibt unverändert.`, tr('Deck löschen')))) return;
        await versuche(() => mtg.dienst('deckLoeschen', id));
        if (deck.eigen) await zustand.ladeSammlung();
        zustand.gehe('decks');
      }, 'gefahr']]))), flaeche.suche),
    flaeche.el);
  // Im Detailfenster wurde eine Ausgabe geändert, die auch dieses Deck betrifft.
  const neuZeichnen = () => {
    document.removeEventListener('deck-geaendert', neuZeichnen);
    if (flaeche.el.isConnected) zeigeDeck(ziel, id);
  };
  document.addEventListener('deck-geaendert', neuZeichnen);
}
