// Merkt sich je Preistag den Wert der Sammlung und die Preise der eigenen Drucke.
// Daraus entstehen der Wertverlauf und die Liste der Karten, die teurer oder billiger geworden sind.

const path = require('node:path');
const { liesJson, schreibeJson } = require('./speicher.js');
const { anzeigename } = require('./deutsch.js');

const TAGE = 31; // So viele Preistage bleiben je Karte erhalten; der Gesamtwert bleibt immer.
const WOCHE = 7 * 86400000;
const KLEINIGKEIT = 0.25; // Kleinere Unterschiede sind Rauschen.

class Preisverlauf {
  constructor(ordner, bank, sammlung) {
    this.datei = path.join(ordner, 'Preisverlauf.json');
    Object.assign(this, { bank, sammlung });
    this.stand = null;
  }

  lies() {
    if (!this.stand) {
      let roh = null;
      try {
        roh = liesJson(this.datei);
      } catch {
        // Ein beschädigter Verlauf beginnt neu; die Sammlung selbst hängt nicht daran.
      }
      this.stand = Array.isArray(roh?.punkte) && Array.isArray(roh?.tage) && roh.preise ? roh : { punkte: [], tage: [], preise: {} };
    }
    return this.stand;
  }

  schluessel(e) {
    return `${e.druck}${e.foil === 'normal' ? '' : '*'}`;
  }

  /** Hält den Stand zum Tag der aktuellen Preise fest. Ein schon bekannter Tag wird aufgefrischt, weil Karten dazugekommen sein können. */
  halteFest() {
    const tag = (this.bank.quelle ?? this.bank.stand ?? '').slice(0, 10);
    const eintraege = [...this.sammlung.eintraege, ...this.sammlung.deckKarten()];
    if (!tag || !eintraege.length) return;
    const s = this.lies();
    if (s.punkte.length && s.punkte.at(-1).tag > tag) return; // Uhr oder Daten sind zurückgesprungen.
    let wert = 0;
    let stueck = 0;
    const heute = new Map();
    for (const e of eintraege) {
      const p = this.sammlung.preis(e);
      stueck += e.anzahl;
      wert += (p ?? 0) * e.anzahl;
      if (p !== null && p !== undefined) heute.set(this.schluessel(e), p);
    }
    const punkt = { tag, wert: Math.round(wert * 100) / 100, stueck };
    if (s.punkte.at(-1)?.tag === tag) s.punkte[s.punkte.length - 1] = punkt;
    else s.punkte.push(punkt);

    if (s.tage.at(-1) !== tag) s.tage.push(tag);
    const n = s.tage.length;
    for (const [k, p] of heute) {
      const reihe = (s.preise[k] ??= []);
      while (reihe.length < n) reihe.push(null);
      reihe[n - 1] = p;
    }
    const zuViel = Math.max(0, n - TAGE);
    s.tage = s.tage.slice(zuViel);
    for (const [k, reihe] of Object.entries(s.preise)) {
      const rest = reihe.slice(zuViel);
      if (rest.some((p) => p !== null)) s.preise[k] = rest;
      else delete s.preise[k];
    }
    schreibeJson(this.datei, s);
  }

  /** Liefert { punkte, seit, gewinner, verlierer }; verglichen wird mit dem Stand von vor einer Woche oder dem ältesten bekannten. */
  auswertung(anzahl = 12) {
    this.halteFest();
    const { punkte, tage, preise } = this.lies();
    const ergebnis = { punkte, seit: null, gewinner: [], verlierer: [] };
    if (tage.length < 2) return ergebnis;
    const jetzt = tage.length - 1;
    const grenze = Date.parse(tage[jetzt]) - WOCHE;
    const damals = Math.max(0, tage.findLastIndex((t) => Date.parse(t) <= grenze));
    const stueck = new Map();
    for (const e of [...this.sammlung.eintraege, ...this.sammlung.deckKarten()]) stueck.set(this.schluessel(e), (stueck.get(this.schluessel(e)) ?? 0) + e.anzahl);
    const liste = [];
    for (const [k, n] of stueck) {
      const alt = preise[k]?.[damals] ?? null;
      const neu = preise[k]?.[jetzt] ?? null;
      const druck = this.bank.drucke.get(k.replace('*', ''));
      if (alt === null || neu === null || !druck || Math.abs(neu - alt) < KLEINIGKEIT) continue;
      liste.push({ druck: druck.id, karte: druck.karte, name: anzeigename(this.bank.karte(druck.karte)), set: this.bank.setName(druck.set), foil: k.endsWith('*'), anzahl: n, alt, neu });
    }
    const sortiert = (richtung) => liste.filter((x) => (x.neu - x.alt) * richtung > 0).sort((a, b) => Math.abs(b.neu - b.alt) * b.anzahl - Math.abs(a.neu - a.alt) * a.anzahl).slice(0, anzahl);
    return { ...ergebnis, seit: tage[damals], gewinner: sortiert(1), verlierer: sortiert(-1) };
  }
}

module.exports = { Preisverlauf };
