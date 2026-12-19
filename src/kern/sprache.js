// Sprache der Anzeigetexte. Deutsch steht im Quelltext, en.json enthält die Übersetzungen dazu.
//
//   tr('Deck bauen')            einfacher Text
//   tr`${n} von ${m} Karten`    Text mit Werten; Schlüssel im Wörterbuch: "{0} von {1} Karten"

const { workerData } = require('node:worker_threads');

const WOERTER = { de: {}, en: require('./en.json') };
const SPRACHEN = Object.keys(WOERTER);

// Arbeitsfäden bekommen die Sprache beim Start mitgegeben, der Hauptprozess setzt sie selbst.
let aktuell = SPRACHEN.includes(workerData?.sprache) ? workerData.sprache : 'de';

const setzeSprache = (s) => {
  if (!SPRACHEN.includes(s)) throw new Error(`Unbekannte Sprache: ${s}`);
  aktuell = s;
};
const sprache = () => aktuell;
const gebietsschema = () => (aktuell === 'en' ? 'en-GB' : 'de-DE');

const ersetze = (woerter, text, werte) => {
  if (typeof text === 'string') return woerter[text] ?? text;
  const schluessel = text.reduce((s, teil, i) => `${s}{${i - 1}}${teil}`);
  return (woerter[schluessel] ?? schluessel).replace(/\{(\d+)\}/g, (_m, i) => werte[i]);
};
const tr = (text, ...werte) => ersetze(WOERTER[aktuell], text, werte);

module.exports = { tr, sprache, setzeSprache, gebietsschema, SPRACHEN, WOERTER };
