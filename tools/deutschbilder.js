// Erzeugt src/kern/deutschbilder.json.gz: zu jedem Druck, den es auch auf Deutsch gibt, die Scryfall-Id des deutschen Bildes.
// Aufruf vor einer Veröffentlichung, wenn neue Sets erschienen sind: node tools/deutschbilder.js (rund 400 kleine Abfragen, etwa 7 Minuten)
// Mit --pruefen wird nur die vorhandene Liste noch einmal auf Platzhalter durchgesehen.

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { hole } = require('../src/kern/netz.js');
const { kurzeId, langeId } = require('../src/kern/druckbilder.js');

const ZIEL = path.join(__dirname, '..', 'src', 'kern', 'deutschbilder.json.gz');
const ZEILE = /^[^,]*,[^,]*,([^,]+),([^,]+),de,.*,([0-9a-f-]{36})$/;
const PROBEN = 6;
const zaehle = (sets) => Object.values(sets).reduce((s, nummern) => s + Object.keys(nummern).length, 0);

async function ladeListe() {
  const sets = {};
  let url = `https://api.scryfall.com/cards/search?${new URLSearchParams({ q: 'lang:de', unique: 'prints', order: 'set', include_extras: 'true', format: 'csv' })}`;
  for (let seite = 1; url; seite++) {
    const antwort = await hole(url);
    for (const zeile of (await antwort.text()).split(/\r?\n/).slice(1)) {
      const [, set, nr, id] = zeile.match(ZEILE) ?? [];
      if (id) (sets[set.toLowerCase()] ??= {})[nr] = kurzeId(id);
      else if (zeile.trim()) console.log('Unverständlich:', zeile);
    }
    url = antwort.headers.get('x-scryfall-has-more') === 'true' ? antwort.headers.get('x-scryfall-next-page') : null;
    if (seite % 50 === 0) console.log(`Seite ${seite}: ${zaehle(sets)} Drucke`);
  }
  return sets;
}

/** Die Ids aus der Liste, zu denen Scryfall kein echtes Bild hat, sondern nur einen Platzhalter */
async function platzhalter(kurze) {
  const aus = new Set();
  for (let i = 0; i < kurze.length; i += 75) {
    const gefragt = kurze.slice(i, i + 75);
    const { data } = await (await hole('https://api.scryfall.com/cards/collection', { methode: 'POST', json: { identifiers: gefragt.map((k) => ({ id: langeId(k) })) } })).json();
    await new Promise((r) => setTimeout(r, 700)); // Sammelabfragen bremst Scryfall stärker.
    const gut = new Set(data.filter((k) => ['highres_scan', 'lowres'].includes(k.image_status)).map((k) => kurzeId(k.id)));
    for (const k of gefragt) if (!gut.has(k)) aus.add(k);
  }
  return aus;
}

/** Platzhalter treten setweise auf: Je Set genügen ein paar Proben, auffällige Sets werden ganz geprüft. */
async function ohnePlatzhalter(sets) {
  const proben = Object.values(sets).flatMap((nummern) => {
    const alle = Object.values(nummern);
    return [...new Set(Array.from({ length: PROBEN }, (_, i) => alle[Math.round((i * (alle.length - 1)) / (PROBEN - 1))]))];
  });
  const schlecht = await platzhalter(proben);
  const auffaellig = Object.keys(sets).filter((s) => Object.values(sets[s]).some((k) => schlecht.has(k)));
  const weg = await platzhalter(auffaellig.flatMap((s) => Object.values(sets[s])));
  console.log(`Auffällige Sets: ${auffaellig.join(', ') || 'keine'}; ${weg.size} Platzhalter entfernt`);
  return Object.fromEntries(Object.entries(sets).map(([s, nummern]) => [s, Object.fromEntries(Object.entries(nummern).filter(([, k]) => !weg.has(k)))]).filter(([, n]) => Object.keys(n).length));
}

(async () => {
  const roh = process.argv.includes('--pruefen') ? JSON.parse(zlib.gunzipSync(fs.readFileSync(ZIEL))) : { stand: new Date().toISOString().slice(0, 10), sets: await ladeListe() };
  const sets = await ohnePlatzhalter(roh.sets);
  if (zaehle(sets) < 40000) throw new Error(`Nur ${zaehle(sets)} Bilder gefunden`);
  fs.writeFileSync(ZIEL, zlib.gzipSync(JSON.stringify({ stand: roh.stand, sets }), { level: 9 }));
  console.log(`${zaehle(sets)} Bilder aus ${Object.keys(sets).length} Sets, ${Math.round(fs.statSync(ZIEL).size / 1024)} KB`);
})();
