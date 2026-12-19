// Erzeugt src/kern/deutsch.json.gz: die gedruckten deutschen Namen, Typen und Regeltexte aller Karten.
// Aufruf vor einer Veröffentlichung, wenn neue Sets erschienen sind: node tools/deutsch.js (lädt rund 220 MB von Scryfall)

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const readline = require('node:readline');
const { Readable } = require('node:stream');
const { hole } = require('../src/kern/netz.js');
const { sammleDeutsch, verdichteDeutsch } = require('../src/kern/deutsch.js');

(async () => {
  const { data } = await (await hole('https://api.scryfall.com/bulk-data')).json();
  const paket = data.find((d) => d.type === 'all_cards');
  const antwort = await hole(paket.jsonl_download_uri, { zeitlimit: 1800000 });
  const karten = new Map();
  for await (const zeile of readline.createInterface({ input: Readable.fromWeb(antwort.body).pipe(zlib.createGunzip()), crlfDelay: Infinity })) {
    if (zeile.startsWith('{') && zeile.includes('"lang":"de"')) sammleDeutsch(karten, JSON.parse(zeile));
  }
  if (karten.size < 25000) throw new Error(`Nur ${karten.size} Karten gefunden`);
  const ziel = path.join(__dirname, '..', 'src', 'kern', 'deutsch.json.gz');
  fs.writeFileSync(ziel, zlib.gzipSync(JSON.stringify({ stand: paket.updated_at.slice(0, 10), karten: verdichteDeutsch(karten) }), { level: 9 }));
  console.log(`${karten.size} Karten, ${Math.round(fs.statSync(ziel).size / 1024)} KB`);
})();
