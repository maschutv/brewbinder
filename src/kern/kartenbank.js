// Die Kartenbank im Speicher: alle Magic-Karten und ihre Drucke, mit schneller Suche.

const path = require('node:path');
const { liesJson, schreibeJson } = require('./speicher.js');
const { LEGAL_BIT, format } = require('./formate.js');
const { normal } = require('./text.js');
const { liesDeutsch } = require('./deutsch.js');
const { langeId } = require('./druckbilder.js');
const { rollenVon } = require('../deckbau/rollen.js');

/** Wie gut passt der Suchtext: 0 ganzer Name, 1 Namensanfang, 2 Wortanfang, 3 irgendwo, 4 gar nicht */
function passung(name, n) {
  const pos = name.indexOf(n);
  return pos < 0 ? 4 : name === n ? 0 : pos === 0 ? 1 : name[pos - 1] === ' ' ? 2 : 3;
}

class Kartenbank {
  constructor(ordner) {
    this.ordner = ordner;
    this.leeren();
  }

  leeren() {
    this.stand = null;
    this.quelle = null;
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
    this.quelle = roh.quelle ?? null;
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
    // Deutsche Namen gelten auch in Decklisten, ein englischer Name geht aber immer vor.
    const { karten: deutsch } = liesDeutsch(this.ordner);
    for (const k of this.karten) {
      const [namen = [], typ = '', text = ''] = deutsch[k.id] ?? [];
      k.deutsch = { namen, such: namen.map(normal), typ, text };
    }
    for (const k of this.karten) for (const n of k.deutsch.such) if (!this.nachName.has(n)) this.nachName.set(n, k);
    for (const k of this.karten) for (const n of k.deutsch.such) if (n.includes(' // ') && !this.nachName.has(n.split(' // ')[0])) this.nachName.set(n.split(' // ')[0], k);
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

  /**
   * Deutsche Kartenbilder. sets: Liste aus druckbilder.js
   * bild: Druck → Id des deutschen Bildes derselben Ausgabe
   * k.muster: der Druck, der für eine Karte steht, die man nicht besitzt; möglichst einer mit deutschem Bild
   */
  deutscheBilder(sets) {
    const bild = new Map();
    for (const d of this.drucke.values()) {
      const kurz = sets[d.set]?.[d.nr];
      if (kurz) bild.set(d.id, langeId(kurz));
    }
    const nummer = (d) => (/^\d+$/.test(d.nr) ? Number(d.nr) : 1e6); // Sonderfassungen haben die hohen Nummern.
    for (const k of this.karten) {
      if (bild.has(k.druck)) continue;
      const muster = (this.druckeJeKarte.get(k.id) ?? []).filter((d) => d.papier && bild.has(d.id)).sort((a, b) => b.datum.localeCompare(a.datum) || nummer(a) - nummer(b))[0];
      if (muster) k.muster = muster.id;
    }
    return bild;
  }

  karte(id) {
    return this.nachId.get(id) ?? null;
  }

  findeName(name) {
    const n = normal(name).replace(/\s*\/{1,2}\s*/g, ' // ');
    return this.nachName.get(normal(name)) ?? this.nachName.get(n) ?? this.nachName.get(n.split(' // ')[0]) ?? null;
  }

  /** Druck über Set und Sammlernummer, z. B. aus einer Deckliste. */
  findeDruck(set, nr) {
    this.nachNummer ??= new Map([...this.drucke.values()].map((d) => [`${d.set}|${d.nr}`, d]));
    return this.nachNummer.get(`${set.toLowerCase()}|${nr}`) ?? null;
  }

  setName(code) {
    return this.sets[code]?.[0] ?? code.toUpperCase();
  }

  /** Namenssuche für Eingabefelder, englisch und deutsch: erst Namensanfang, dann Wortanfang, dann irgendwo; jeweils Beliebtes zuerst. */
  sucheNamen(text, { anzahl = 20, formatId = null, filter = null } = {}) {
    const n = normal(text);
    if (n.length < 2) return [];
    const bit = formatId && format(formatId).legal ? LEGAL_BIT[format(formatId).legal] : 0;
    const treffer = [];
    for (const k of this.karten) {
      const klasse = Math.min(passung(k.such, n), ...k.deutsch.such.map((d) => passung(d, n)));
      if (klasse > 3 || (bit && !((k.legal | k.beschr) & bit)) || (filter && !filter(k))) continue;
      treffer.push([klasse * 1e6 + (k.rang ?? 9e5), k]);
    }
    return treffer.sort((a, b) => a[0] - b[0]).slice(0, anzahl).map(([, k]) => k);
  }

  /** Der deutsche Name, wenn die Karte nur über ihn gefunden wurde. */
  deutscherTreffer(k, text) {
    const n = normal(text);
    return n.length < 2 || k.such.includes(n) ? null : k.deutsch.namen[k.deutsch.such.findIndex((d) => d.includes(n))] ?? null;
  }
}

module.exports = { Kartenbank };
