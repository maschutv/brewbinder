// Alle unterstützten Formate mit ihren Bauregeln.
//
// legal:    Schlüssel der Legalitätsangabe bei Scryfall (null = keine Prüfung)
// groesse:  Mindestgröße des Hauptdecks, bei Kommandeur-Formaten die genaue Größe samt Kommandeur
// kopien:   erlaubte Kopien je Karte (Standardländer ausgenommen)
// kommandeur: Art der Anführer-Karte, siehe src/kern/kommandeur.js
// turnier:  MTGO-Format, aus dem Turnierlisten als Vorlage dienen; fremd = Näherung aus verwandtem Format

const { tr } = require('./sprache.js');

const FORMATE = [
  { id: 'commander', name: 'Commander', legal: 'commander', groesse: 100, kopien: 1, side: 0, kommandeur: 'commander' },
  { id: 'duel', name: 'Duel Commander', legal: 'duel', groesse: 100, kopien: 1, side: 0, kommandeur: 'commander' },
  { id: 'paupercommander', name: 'Pauper Commander', legal: 'paupercommander', groesse: 100, kopien: 1, side: 0, kommandeur: 'pauper' },
  { id: 'predh', name: 'PreDH', legal: 'predh', groesse: 100, kopien: 1, side: 0, kommandeur: 'commander' },
  { id: 'brawl', name: 'Brawl', legal: 'brawl', groesse: 100, kopien: 1, side: 0, kommandeur: 'brawl', arena: true },
  { id: 'competitivebrawl', name: 'Competitive Brawl', legal: 'competitivebrawl', groesse: 100, kopien: 1, side: 0, kommandeur: 'brawl', arena: true },
  { id: 'standardbrawl', name: 'Standard Brawl', legal: 'standardbrawl', groesse: 60, kopien: 1, side: 0, kommandeur: 'brawl' },
  { id: 'oathbreaker', name: 'Oathbreaker', legal: 'oathbreaker', groesse: 60, kopien: 1, side: 0, kommandeur: 'oathbreaker' },
  { id: 'tlr', name: 'Tiny Leaders', legal: 'tlr', groesse: 50, kopien: 1, side: 10, kommandeur: 'tiny', maxMw: 3 },

  { id: 'standard', name: 'Standard', legal: 'standard', groesse: 60, kopien: 4, side: 15, turnier: 'standard' },
  { id: 'future', name: 'Future Standard', legal: 'future', groesse: 60, kopien: 4, side: 15, turnier: 'standard', fremd: true },
  { id: 'pioneer', name: 'Pioneer', legal: 'pioneer', groesse: 60, kopien: 4, side: 15, turnier: 'pioneer' },
  { id: 'modern', name: 'Modern', legal: 'modern', groesse: 60, kopien: 4, side: 15, turnier: 'modern' },
  { id: 'legacy', name: 'Legacy', legal: 'legacy', groesse: 60, kopien: 4, side: 15, turnier: 'legacy' },
  { id: 'vintage', name: 'Vintage', legal: 'vintage', groesse: 60, kopien: 4, side: 15, turnier: 'vintage' },
  { id: 'pauper', name: 'Pauper', legal: 'pauper', groesse: 60, kopien: 4, side: 15, turnier: 'pauper' },
  { id: 'premodern', name: 'Premodern', legal: 'premodern', groesse: 60, kopien: 4, side: 15, turnier: 'premodern' },
  { id: 'oldschool', name: 'Old School 93/94', legal: 'oldschool', groesse: 60, kopien: 4, side: 15 }, // keine brauchbare Vorlage
  { id: 'penny', name: 'Penny Dreadful', legal: 'penny', groesse: 60, kopien: 4, side: 15, turnier: 'standard', fremd: true },
  { id: 'historic', name: 'Historic', legal: 'historic', groesse: 60, kopien: 4, side: 15, turnier: 'pioneer', fremd: true, arena: true },
  { id: 'timeless', name: 'Timeless', legal: 'timeless', groesse: 60, kopien: 4, side: 15, turnier: 'legacy', fremd: true, arena: true },
  { id: 'alchemy', name: 'Alchemy', legal: 'alchemy', groesse: 60, kopien: 4, side: 15, turnier: 'standard', fremd: true, arena: true },
  { id: 'gladiator', name: 'Gladiator', legal: 'gladiator', groesse: 100, kopien: 1, side: 0, turnier: 'pioneer', fremd: true, arena: true },

  { id: 'frei', name: tr('Freies Spiel (60 Karten)'), legal: null, groesse: 60, kopien: 4, side: 15, turnier: 'modern', fremd: true },
  { id: 'limited', name: tr('Limited / Draft (40 Karten)'), legal: null, groesse: 40, kopien: Infinity, side: Infinity },
];

const NACH_ID = new Map(FORMATE.map((f) => [f.id, f]));

// Reihenfolge der Legalitätsbits in der Kartenbank. Nur hinten ergänzen.
const LEGAL_SCHLUESSEL = FORMATE.filter((f) => f.legal).map((f) => f.legal).sort();
const LEGAL_BIT = Object.fromEntries(LEGAL_SCHLUESSEL.map((k, i) => [k, 1 << i]));

function format(id) {
  const f = NACH_ID.get(id);
  if (!f) throw new Error(tr`Unbekanntes Format: ${id}`);
  return f;
}

/** 'ja' | 'eingeschraenkt' | 'nein' */
function legalitaet(karte, formatId) {
  const f = format(formatId);
  if (!f.legal) return 'ja';
  const bit = LEGAL_BIT[f.legal];
  if (karte.beschr & bit) return 'eingeschraenkt';
  return karte.legal & bit ? 'ja' : 'nein';
}

module.exports = { FORMATE, LEGAL_BIT, LEGAL_SCHLUESSEL, format, legalitaet };
