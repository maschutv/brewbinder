// Erzeugt src/kern/tokens.json.gz: alle gedruckten Tokens und Emblems mit Bildnummer und den Karten, die sie erzeugen.
// Aufruf vor einer Veröffentlichung, wenn neue Sets erschienen sind: node tools/tokens.js (rund 20 Abfragen bei Scryfall)

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { holeTokens } = require('../src/kern/tokens.js');

(async () => {
  const tokens = await holeTokens();
  if (tokens.length < 800) throw new Error(`Nur ${tokens.length} Tokens gefunden, der alte Stand bleibt.`);
  const ziel = path.join(__dirname, '..', 'src', 'kern', 'tokens.json.gz');
  fs.writeFileSync(ziel, zlib.gzipSync(JSON.stringify({ stand: new Date().toISOString().slice(0, 10), tokens }), { level: 9 }));
  console.log(`${tokens.length} Tokens, ${Math.round(fs.statSync(ziel).size / 1024)} KB`);
})();
