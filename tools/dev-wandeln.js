// Entwicklungshilfe: Kartenbank aus bereits geladenen Scryfall-Paketen bauen.
// Aufruf: node tools/dev-wandeln.js <default.jsonl.gz> <tags.jsonl.gz> <zielordner>

const fs = require('node:fs');
const zlib = require('node:zlib');
const { wandle } = require('../src/kern/wandler.js');

const [karten, tags, ziel] = process.argv.slice(2);
const auf = (d) => fs.createReadStream(d).pipe(zlib.createGunzip());
wandle(auf(karten), auf(tags), ziel, console.log).then(console.log);
