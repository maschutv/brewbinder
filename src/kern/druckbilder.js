// Welcher Druck hat ein deutsches Bild? Die Liste liegt der App bei (tools/deutschbilder.js),
// neuere Sets kommen beim Laden der Kartendaten dazu (deutsch.js).

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { liesJson } = require('./speicher.js');

const GRUNDSTOCK = path.join(__dirname, 'deutschbilder.json.gz');

/** Scryfall-Ids in 22 statt 36 Zeichen */
const kurzeId = (id) => Buffer.from(id.replaceAll('-', ''), 'hex').toString('base64url');
const langeId = (kurz) => Buffer.from(kurz, 'base64url').toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');

/** { set: { nr: kurze Id des deutschen Bildes } } */
function liesDruckbilder(ordner) {
  const sets = fs.existsSync(GRUNDSTOCK) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(GRUNDSTOCK))).sets : {};
  for (const [set, neu] of Object.entries(liesJson(path.join(ordner, 'deutschbilder.json'), {}))) sets[set] = { ...sets[set], ...neu };
  return sets;
}

module.exports = { kurzeId, langeId, liesDruckbilder };
