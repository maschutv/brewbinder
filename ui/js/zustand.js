// Gemeinsamer Zustand der Oberfläche.

import { tr } from './sprache.js';
import { mtg } from './basis.js';

export const zustand = {
  status: null,
  sammlung: [],
  gehe: null,

  async ladeSammlung() {
    this.sammlung = await mtg.dienst('sammlung');
    document.dispatchEvent(new Event('sammlung-geaendert'));
  },

  format(id) {
    return this.status.formate.find((f) => f.id === id);
  },
};

export const ZUSTAENDE = [
  ['mint', 'Mint'], ['near_mint', 'Near Mint'], ['excellent', 'Excellent'], ['good', 'Good'], ['light_played', 'Light Played'], ['played', 'Played'], ['poor', 'Poor'],
];
export const SPRACHEN = [
  ['en', tr('Englisch')], ['de', tr('Deutsch')], ['es', tr('Spanisch')], ['fr', tr('Französisch')], ['it', tr('Italienisch')], ['pt', tr('Portugiesisch')], ['ja', tr('Japanisch')], ['ko', tr('Koreanisch')], ['ru', tr('Russisch')], ['zhs', tr('Chinesisch (vereinfacht)')], ['zht', tr('Chinesisch (traditionell)')], ['ph', tr('Phyrexianisch')],
];
export const FOIL = [['normal', tr('Nicht-Foil')], ['foil', 'Foil'], ['etched', 'Etched Foil']];
export const SELTENHEIT = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', mythic: 'Mythic', special: 'Special', bonus: 'Bonus' };
/** Gespeicherte Form eines Deckeintrags: Die Ausgabe gehört nur dazu, wenn sie ausdrücklich gewählt wurde. */
export const deckEintraege = (karten) => karten.map(({ karte, anzahl, zone, gewaehlt, druck, foil }) => ({ karte, anzahl, zone, ...(gewaehlt && { druck, foil }) }));

/** Kartentypen in der Reihenfolge, in der Decks und Sammlung sie zeigen. */
export const GRUPPEN = [['Creature', tr('Kreaturen')], ['Planeswalker', tr('Planeswalker')], ['Battle', tr('Schlachten')], ['Instant', tr('Spontanzauber')], ['Sorcery', tr('Hexereien')], ['Artifact', tr('Artefakte')], ['Enchantment', tr('Verzauberungen')], ['Land', tr('Länder')]];
/** Überschrift, unter der eine Karte steht. Es zählt die Vorderseite; Landkreaturen stehen bei den Ländern. */
export const gruppe = (k) => (k.typ.split(' // ')[0].includes('Land') ? tr('Länder') : GRUPPEN.find(([t]) => k.typ.split(' // ')[0].includes(t))?.[1] ?? tr('Weitere'));
export const nameAus = (liste, wert) => liste.find(([w]) => w === wert)?.[1] ?? wert;
