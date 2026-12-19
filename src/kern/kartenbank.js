// Die Kartenbank im Speicher: alle Magic-Karten und ihre Drucke, mit schneller Suche.

const path = require('node:path');
const { liesJson, schreibeJson } = require('./speicher.js');
const { LEGAL_BIT, format } = require('./formate.js');
const { normal } = require('./text.js');
const { rollenVon } = require('../deckbau/rollen.js');

class Kartenbank {
  constructor(ordner) {
    this.ordner = ordner;
    this.leeren();
  }

  leeren() {
    this.stand = null;
    this.karten = [];
    this.tags = [];
    this.sets = {};
    this.nachId = new Map();
    this.nachName = new Map();
    this.drucke = new Map();
    this.druckeJeKarte = new Map();
    this.nachNummer = null;
  }

  get bereit() {
    return this.karten.length > 0;
  }

  laden() {
    const roh = liesJson(path.join(this.ordner, 'karten.json'));
    const druckDatei = liesJson(path.join(this.ordner, 'drucke.json'));
    if (!roh || !druckDatei) return false;
    this.leeren();
    this.stand = roh.stand;
    this.tags = roh.tags;
    this.karten = roh.karten;
    for (const k of this.karten) {
      k.tags = k.tags.map((nr) => this.tags[nr]);
      k.rollen = rollenVon(k);
      k.such = normal(k.name);
      this.nachId.set(k.id, k);
    }
    // Bei gleichem Namen gewinnt die Karte, die in Turnierformaten erlaubt ist.
    const eintragen = (name, k) => {
      const alt = this.nachName.get(name);
      if (!alt || (!alt.legal && k.legal)) this.nachName.set(name, k);
    };
    for (const k of this.karten) eintragen(k.such, k);
    for (const k of this.karten) {
      if (!k.such.includes(' // ')) continue;
      const [vorn] = k.such.split(' // ');
      if (!this.nachName.has(vorn)) this.nachName.set(vorn, k);
    }
    this.sets = druckDatei.sets;
    for (const d of druckDatei.drucke) this.druckAufnehmen(d);
    for (const d of liesJson(path.join(this.ordner, 'zusatzdrucke.json'), [])) if (!this.drucke.has(d[0])) this.druckAufnehmen(d);
    return true;
  }

  druckAufnehmen([id, karte, set, nr, seltenheit, finish, eur, eurFoil, datum, rueck, papier]) {
    const druck = { id, karte, set, nr, seltenheit, finish, eur, eurFoil, datum, rueck: Boolean(rueck), papier: Boolean(papier) };
    this.drucke.set(id, druck);
    this.nachNummer?.set(`${set}|${nr}`, druck);
    if (!this.druckeJeKarte.has(karte)) this.druckeJeKarte.set(karte, []);
    this.druckeJeKarte.get(karte).push(druck);
  }

  /** Merkt sich Drucke, die im englischen Paket fehlen (z. B. rein fremdsprachige Auflagen). */
  zusatzdruckSpeichern(roh) {
    const datei = path.join(this.ordner, 'zusatzdrucke.json');
    const alle = liesJson(datei, []);
    if (!alle.some((d) => d[0] === roh[0])) schreibeJson(datei, [...alle, roh]);
    if (!this.drucke.has(roh[0])) this.druckAufnehmen(roh);
  }

  karte(id) {
    return this.nachId.get(id) ?? null;
  }

  findeName(name) {
    const n = normal(name).replace(/\s*\/{1,2}\s*/g, ' // ');
    return this.nachName.get(n) ?? this.nachName.get(n.split(' // ')[0]) ?? null;
  }

  /** Druck über Set und Sammlernummer, z. B. aus einer Deckliste. */
  findeDruck(set, nr) {
    this.nachNummer ??= new Map([...this.drucke.values()].map((d) => [`${d.set}|${d.nr}`, d]));
    return this.nachNummer.get(`${set.toLowerCase()}|${nr}`) ?? null;
  }

  setName(code) {
    return this.sets[code]?.[0] ?? code.toUpperCase();
  }

  /** Namenssuche für Eingabefelder: erst Namensanfang, dann Wortanfang, dann irgendwo; jeweils Beliebtes zuerst. */
  sucheNamen(text, { anzahl = 20, formatId = null, filter = null } = {}) {
    const n = normal(text);
    if (n.length < 2) return [];
    const bit = formatId && format(formatId).legal ? LEGAL_BIT[format(formatId).legal] : 0;
    const treffer = [];
    for (const k of this.karten) {
      const pos = k.such.indexOf(n);
      if (pos < 0 || (bit && !((k.legal | k.beschr) & bit)) || (filter && !filter(k))) continue;
      const klasse = k.such === n ? 0 : pos === 0 ? 1 : k.such[pos - 1] === ' ' ? 2 : 3;
      treffer.push([klasse * 1e6 + (k.rang ?? 9e5), k]);
    }
    return treffer.sort((a, b) => a[0] - b[0]).slice(0, anzahl).map(([, k]) => k);
  }
}

module.exports = { Kartenbank };
