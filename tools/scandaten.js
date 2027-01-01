// Baut src/scan/erkennung.bin aus den Farbzellen von tools/scandaten.py: node tools/scandaten.js <arbeitsordner>

const fs = require('node:fs');
const path = require('node:path');
const { baueKatalog } = require('../src/scan/katalog.js');
const { ZB, ZH } = require('../src/scan/merkmale.js');

const lies = (name) => fs.readFileSync(path.join(process.argv[2], name));
const ids = JSON.parse(lies('ids.json'));
const da = lies('da.bin');
const zellen = lies('zellen.bin');
const n = ZB * ZH;
const katalog = baueKatalog(ids, (i) => (da[i] === 1 ? [0, 1, 2].map((k) => Float32Array.from({ length: n }, (_, p) => zellen[(i * n + p) * 3 + k])) : null));
fs.writeFileSync(path.join(__dirname, '..', 'src', 'scan', 'erkennung.bin'), katalog);
console.log(`${da.filter((x) => x === 1).length} Drucke, ${(katalog.length / 1e6).toFixed(1)} MB`);
