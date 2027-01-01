// Arbeitsfaden für die Bilderkennung. Zwei davon laufen: einer erkennt laufend Karten, der andere bestimmt in Ruhe die Edition.

const fs = require('node:fs');
const path = require('node:path');
const { parentPort, workerData } = require('node:worker_threads');
const { liesKatalog } = require('./katalog.js');
const { Erkennung } = require('./erkennung.js');
const { verkleinere, entzerre } = require('./kartenrand.js');
const { waehleAusgabe, grau, B, H } = require('./edition.js');
const { bestimmeSprache } = require('./kartensprache.js');
const { liesJson } = require('../kern/speicher.js');

let erkennung = null;
let drucke = null;
function lade() {
  if (erkennung) return;
  drucke = new Map(liesJson(path.join(workerData.kartenOrdner, 'drucke.json')).drucke.map((d) => [d[0], { karte: d[1], finish: d[5] }]));
  erkennung = new Erkennung(liesKatalog(fs.readFileSync(workerData.katalog)), (id) => drucke.get(id)?.karte);
}

const ganz = (bild) => {
  const klein = verkleinere(bild, B);
  return { ...klein, grau: grau(entzerre(klein, [[0, 0], [klein.b, 0], [klein.b, klein.h], [0, klein.h]], B, H, 1)) };
};

const AUFGABEN = {
  bereit: () => {
    lade();
    return erkennung.k.anzahl;
  },
  /** ausgaben: die möglichen normalen Drucke (oder Foils, wenn es keine normalen gibt), foils: die möglichen, falls die Karte ein Foil ist */
  erkenne: ({ bild }) => {
    lade();
    const r = erkennung.erkenne(bild);
    if (!r) return null;
    const alle = erkennung.ausgaben(r.merkmale, r.id, { anzahl: 40 }).filter((a) => drucke.has(a.id));
    const mit = (finish) => alle.filter((a) => drucke.get(a.id).finish & finish).slice(0, 16).map((a) => a.id);
    const [normale, foils] = [mit(1), mit(6)];
    return { karte: drucke.get(r.id)?.karte ?? null, wert: r.wert, vorsprung: r.vorsprung, ecken: r.ecken, ausgaben: normale.length ? normale : foils.length ? foils : alle.slice(0, 16).map((a) => a.id), foils };
  },
  edition: ({ bild, ecken, ausgaben }) => waehleAusgabe(verkleinere(bild, bild.breite), ecken, ausgaben.map((a) => ({ id: a.id, bild: ganz(a.bild).grau }))),
  sprache: ({ bild, ecken, en, de, ...wahl }) => bestimmeSprache(verkleinere(bild, bild.breite), ecken, ganz(en), de && ganz(de), wahl),
};

parentPort.on('message', ({ nr, art, daten }) => {
  try {
    parentPort.postMessage({ nr, wert: AUFGABEN[art](daten) });
  } catch (f) {
    parentPort.postMessage({ nr, fehler: f.message });
  }
});
