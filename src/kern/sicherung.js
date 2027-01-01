// Komplettsicherung: eine Datei mit Sammlung und Decks. Sie entsteht beim Schließen (und beim Start, falls der PC
// vorher abgestürzt ist) in Daten/Sicherungen und lässt sich in der App wieder einspielen.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { tr } = require('./sprache.js');
const { schreibeText, sichere } = require('./speicher.js');

const FORMAT = 'brewbinder-sicherung';
const NAME = /^Brewbinder \d{4}-\d\d-\d\d \d\d-\d\d-\d\d\.json$/;
const BEHALTEN = 15;
// Sammlung und Decks bilden den Stand; der Rest gehört dazu, löst allein aber keine neue Sicherung aus.
const KERN = ['sammlung.json', 'decks.json'];
const DAZU = ['abgleich.json', 'abgleich-moxfield.json', 'Preisverlauf.json'];

const ordnerVon = (daten) => path.join(daten, 'Sicherungen');

function liesTeil(datei) {
  try {
    return JSON.parse(fs.readFileSync(datei, 'utf8'));
  } catch (f) {
    if (f.code === 'ENOENT') return undefined;
    throw f;
  }
}

const anzahl = (n) => Number.isInteger(n) && n > 0;
const istSammlung = (l) => Array.isArray(l) && l.every((e) => typeof e?.druck === 'string' && anzahl(e.anzahl));
const istDecks = (l) => Array.isArray(l) && l.every((d) => typeof d?.id === 'string' && Array.isArray(d.karten));
const summe = (liste) => (liste ?? []).reduce((s, e) => s + e.anzahl, 0);

/** Lassen sich Sammlung und Decks lesen? Fehlende Dateien sind in Ordnung, beschädigte nicht. */
function lesbar(daten) {
  try {
    const [sammlung = [], decks = []] = KERN.map((n) => liesTeil(path.join(daten, n)));
    return istSammlung(sammlung) && istDecks(decks);
  } catch {
    return false;
  }
}

/** Liest und prüft eine Sicherungsdatei. */
function lies(datei) {
  let s;
  try {
    s = JSON.parse(fs.readFileSync(datei, 'utf8'));
  } catch {
    s = null;
  }
  const teile = s?.dateien;
  if (s?.format !== FORMAT || !teile || !istSammlung(teile['sammlung.json'] ?? []) || !istDecks(teile['decks.json'] ?? [])) throw new Error(tr('Diese Datei ist keine lesbare Brewbinder-Sicherung.'));
  return s;
}

const namen = (daten) => {
  try {
    return fs.readdirSync(ordnerVon(daten)).filter((n) => NAME.test(n)).sort().reverse();
  } catch {
    return [];
  }
};

/** Die Sicherungen, neueste zuerst; unlesbare fehlen. */
function liste(daten) {
  return namen(daten).flatMap((name) => {
    try {
      const { zeit, dateien, stand } = lies(path.join(ordnerVon(daten), name));
      const decks = dateien['decks.json'] ?? [];
      return [{ name, zeit, stand, karten: summe(dateien['sammlung.json']) + decks.reduce((s, d) => s + summe(d.besitz), 0), decks: decks.length }];
    } catch {
      return [];
    }
  });
}

/** Legt eine Sicherung an. null, wenn sich seit der letzten nichts geändert hat, nichts da ist oder die Daten beschädigt sind. */
function erstelle(daten, { version = '', jetzt = new Date() } = {}) {
  if (!lesbar(daten)) return null; // Beschädigte Daten dürfen keine gute Sicherung verdrängen.
  const dateien = {};
  for (const n of KERN) dateien[n] = liesTeil(path.join(daten, n)) ?? [];
  if (KERN.every((n) => !dateien[n].length)) return null;
  const stand = crypto.createHash('sha256').update(JSON.stringify(KERN.map((n) => dateien[n]))).digest('hex');
  const [neueste] = namen(daten);
  try {
    if (neueste && lies(path.join(ordnerVon(daten), neueste)).stand === stand) return null;
  } catch {
    // Die letzte Sicherung ist unlesbar, also eine neue anlegen.
  }
  for (const n of DAZU) {
    try {
      const wert = liesTeil(path.join(daten, n));
      if (wert !== undefined) dateien[n] = wert;
    } catch {
      // Nebensache, die Sicherung entsteht trotzdem.
    }
  }
  const z = (n) => String(n).padStart(2, '0');
  const name = `Brewbinder ${jetzt.getFullYear()}-${z(jetzt.getMonth() + 1)}-${z(jetzt.getDate())} ${z(jetzt.getHours())}-${z(jetzt.getMinutes())}-${z(jetzt.getSeconds())}.json`;
  schreibeText(path.join(ordnerVon(daten), name), JSON.stringify({ format: FORMAT, version, zeit: jetzt.toISOString(), stand, dateien }));
  for (const alt of namen(daten).slice(BEHALTEN)) fs.unlinkSync(path.join(ordnerVon(daten), alt));
  return name;
}

/** Spielt eine gelesene Sicherung ein. Die bisherigen Dateien bleiben als Kopie im Sicherungsordner, auch beschädigte. */
function spieleEin(daten, sicherung, jetzt = new Date()) {
  for (const n of KERN) sichere(path.join(daten, n), ordnerVon(daten), { heute: jetzt, zusatz: `-vor-wiederherstellen-${jetzt.getTime()}` });
  for (const n of KERN) schreibeText(path.join(daten, n), JSON.stringify(sicherung.dateien[n] ?? []));
  for (const n of DAZU) if (sicherung.dateien[n] !== undefined) schreibeText(path.join(daten, n), JSON.stringify(sicherung.dateien[n]));
}

module.exports = { erstelle, liste, lies, lesbar, spieleEin, ordnerVon };
