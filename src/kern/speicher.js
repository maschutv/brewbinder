// Dateien sicher schreiben: erst in eine Nebendatei, dann umbenennen.
// Ein Absturz mitten im Schreiben kann so nie die Sammlung beschädigen.

const fs = require('node:fs');
const path = require('node:path');

function liesJson(datei, ersatz = null) {
  let roh;
  try {
    roh = fs.readFileSync(datei, 'utf8');
  } catch (f) {
    if (f.code === 'ENOENT') return ersatz;
    throw f;
  }
  return JSON.parse(roh);
}

function schreibeText(datei, text) {
  fs.mkdirSync(path.dirname(datei), { recursive: true });
  const neben = `${datei}.neu`;
  const fd = fs.openSync(neben, 'w');
  try {
    fs.writeFileSync(fd, text);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(neben, datei);
}

const schreibeJson = (datei, wert) => schreibeText(datei, JSON.stringify(wert));

/** Legt höchstens eine Sicherung je Tag an (vor der ersten Änderung) und behält die letzten `behalten`. */
function sichere(datei, ordner, { behalten = 15, heute = new Date(), zusatz = '' } = {}) {
  if (!fs.existsSync(datei)) return null;
  fs.mkdirSync(ordner, { recursive: true });
  const stamm = path.basename(datei, '.json');
  const tag = heute.toISOString().slice(0, 10);
  const ziel = path.join(ordner, `${stamm}-${tag}${zusatz}.json`);
  if (!fs.existsSync(ziel)) fs.copyFileSync(datei, ziel);
  const alle = fs.readdirSync(ordner).filter((n) => n.startsWith(`${stamm}-`)).sort();
  for (const alt of alle.slice(0, Math.max(0, alle.length - behalten))) fs.unlinkSync(path.join(ordner, alt));
  return ziel;
}

module.exports = { liesJson, schreibeJson, schreibeText, sichere };
