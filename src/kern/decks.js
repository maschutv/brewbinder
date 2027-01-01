// Deckverwaltung: speichern, prüfen, Besitz und Drucke der Karten in Decks.
//
// Ein Deck: { id, name, format, notiz, erstellt, geaendert, karten: [{ karte, anzahl, zone, druck?, foil? }], besitz }
// druck/foil: gewählte Ausgabe; fehlen sie, wird das Exemplar aus der Sammlung gezeigt.
// besitz: [{ karte, druck, foil, anzahl, sprache?, zustand? }] oder null; Sprache und Zustand fehlen, solange sie Englisch und Near Mint sind. Karten, die der Nutzer mit diesem Deck besitzt und die nicht
// in der Sammlungsliste stehen. Neue Karten im Deck werden nicht zu Besitz; herausgenommene wandern in die Sammlungsliste.
// Zonen: 'kommandeur' | 'haupt' | 'side' | 'vielleicht'

const crypto = require('node:crypto');
const { tr } = require('./sprache.js');
const path = require('node:path');
const { liesJson, schreibeJson, sichere } = require('./speicher.js');
const { format, legalitaet } = require('./formate.js');
const { anzeigename } = require('./deutsch.js');
const { darfAnfuehren, passtZusammen, istHintergrund, istPlaneswalker } = require('./kommandeur.js');
const { istStandardland } = require('../deckbau/rollen.js');

const FOIL = ['normal', 'foil', 'etched'];
const ZUSTAENDE = ['mint', 'near_mint', 'excellent', 'good', 'light_played', 'played', 'poor'];
/** Sprache und Zustand eines Exemplars, ohne die Grundwerte; ungültige Angaben fallen weg. */
const merkmale = ({ sprache, zustand }) => ({
  ...(typeof sprache === 'string' && /^[a-z]{2,4}$/.test(sprache) && sprache !== 'en' && { sprache }),
  ...(ZUSTAENDE.includes(zustand) && zustand !== 'near_mint' && { zustand }),
});
/** Kennung eines Besitz-Eintrags, wie Sammlung und Oberfläche sie sehen. */
const besitzUid = (deckId, e) => {
  const m = merkmale(e);
  return `deck:${deckId}:${e.druck}:${e.foil}:${m.sprache ?? 'en'}:${m.zustand ?? 'near_mint'}`;
};
const ZONEN = ['kommandeur', 'haupt', 'side', 'vielleicht'];
const ZAHLWORT = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
function maxKopien(karte, formatId) {
  if (istStandardland(karte) || /A deck can have any number of cards named/.test(karte.text)) return Infinity;
  const begrenzt = karte.text.match(/A deck can have up to (\w+) cards named/);
  if (begrenzt) return ZAHLWORT[begrenzt[1]] ?? 1;
  if (legalitaet(karte, formatId) === 'eingeschraenkt') return 1;
  return format(formatId).kopien;
}

/** Liefert alle Regelverstöße eines Decks als lesbare Sätze; leere Liste = spielbereit. */
function pruefe(deck, bank) {
  const f = format(deck.format);
  const fehler = [];
  const jeZone = Object.fromEntries(ZONEN.map((z) => [z, deck.karten.filter((e) => e.zone === z).map((e) => ({ ...e, k: bank.karte(e.karte) })).filter((e) => e.k)]));
  const summe = (z) => jeZone[z].reduce((s, e) => s + e.anzahl, 0);
  const kommandeure = jeZone.kommandeur.map((e) => e.k);
  const gesamt = summe('haupt') + summe('kommandeur');

  if (f.kommandeur) {
    if (gesamt !== f.groesse) fehler.push(tr`${gesamt} von ${f.groesse} Karten`);
    if (f.kommandeur === 'oathbreaker') {
      const eid = kommandeure.filter(istPlaneswalker);
      const zauber = kommandeure.filter((k) => /\b(Instant|Sorcery)\b/.test(k.typ));
      if (eid.length !== 1 || zauber.length !== 1 || kommandeure.length !== 2) fehler.push(tr('Oathbreaker braucht genau einen Planeswalker und einen Signature Spell (Spontanzauber oder Hexerei)'));
    } else {
      if (!kommandeure.length) fehler.push(tr('Es fehlt ein Commander'));
      else if (kommandeure.length > 2) fehler.push(tr('Höchstens zwei Commander'));
      else if (kommandeure.length === 2 && !passtZusammen(...kommandeure)) fehler.push(tr`${anzeigename(kommandeure[0])} und ${anzeigename(kommandeure[1])} dürfen nicht gemeinsam anführen`);
      else if (kommandeure.length === 1 && istHintergrund(kommandeure[0])) fehler.push(tr('Ein Hintergrund braucht einen Commander mit „Bestimme einen Hintergrund“'));
      for (const k of kommandeure) if (!darfAnfuehren(k, deck.format)) fehler.push(tr`${anzeigename(k)} darf in ${f.name} kein Commander sein`);
    }
    if (kommandeure.length) {
      const ident = new Set(kommandeure.flatMap((k) => [...k.ident]));
      for (const { k } of [...jeZone.haupt, ...jeZone.side]) if ([...k.ident].some((c) => !ident.has(c))) fehler.push(tr`${anzeigename(k)} passt nicht zur Farbidentität`);
    }
  } else if (gesamt < f.groesse) fehler.push(tr`${gesamt} von mindestens ${f.groesse} Karten`);
  if (summe('side') > f.side) fehler.push(tr`Sideboard: ${summe('side')} von höchstens ${f.side} Karten`);

  const kopien = new Map();
  for (const z of ['kommandeur', 'haupt', 'side']) for (const e of jeZone[z]) kopien.set(e.k, (kopien.get(e.k) ?? 0) + e.anzahl);
  for (const [k, n] of kopien) {
    const max = maxKopien(k, deck.format);
    if (legalitaet(k, deck.format) === 'nein') fehler.push(tr`${anzeigename(k)} ist in ${f.name} nicht legal`);
    else if (n > max) fehler.push(tr`${anzeigename(k)}: ${n} Exemplare, erlaubt ${max}`);
    if (f.maxMw && k.mw > f.maxMw) fehler.push(tr`${anzeigename(k)}: Manabetrag über ${f.maxMw}`);
  }
  return fehler;
}

/** Fasst gleiche Einträge zusammen. Verschiedene Drucke einer Karte bleiben getrennt. */
function verdichte(karten) {
  const m = new Map();
  for (const { karte, anzahl, zone, druck, foil } of karten) {
    const s = [zone, karte, druck, foil].join('|');
    if (m.has(s)) m.get(s).anzahl += anzahl;
    else m.set(s, { karte, anzahl, zone, ...(druck && { druck }), ...(foil && { foil }) });
  }
  return [...m.values()];
}

/** Karten einer Zone als [[karte, n]], verschiedene Drucke zusammengezählt. */
function zonenliste(deck, zone, bank) {
  const m = new Map();
  for (const e of deck.karten) {
    const k = e.zone === zone && bank.karte(e.karte);
    if (k) m.set(k, (m.get(k) ?? 0) + e.anzahl);
  }
  return [...m];
}

class Decks {
  constructor(ordner, bank) {
    this.datei = path.join(ordner, 'decks.json');
    this.sicherungen = path.join(ordner, 'Sicherungen');
    this.bank = bank;
    this.liste = liesJson(this.datei, []);
  }

  hole(id) {
    const d = this.liste.find((x) => x.id === id);
    if (!d) throw new Error(tr('Dieses Deck gibt es nicht mehr.'));
    return d;
  }

  /** besitz weglassen = unverändert, null = Deck zählt nicht (mehr) zur Sammlung */
  speichern({ id = null, name, format: formatId, karten, notiz = '', besitz }) {
    format(formatId);
    const sauber = verdichte(karten.filter((e) => ZONEN.includes(e.zone) && Number.isInteger(e.anzahl) && e.anzahl > 0 && e.anzahl < 1000 && this.bank.karte(e.karte)).map((e) => this.mitAusgabe(e)));
    const jetzt = new Date().toISOString();
    const felder = { name: String(name ?? '').trim().slice(0, 120) || tr('Neues Deck'), format: formatId, notiz: String(notiz).slice(0, 5000), karten: sauber, geaendert: jetzt };
    if (besitz !== undefined) felder.besitz = this.alsBesitz(besitz ?? []);
    let deck;
    if (id) deck = Object.assign(this.hole(id), felder);
    else this.liste.push((deck = { id: crypto.randomUUID(), erstellt: jetzt, ...felder }));
    this.sichern();
    return deck;
  }

  /** Übernimmt Druck und Foil nur, wenn sie zur Karte passen. */
  mitAusgabe({ druck, foil, ...e }) {
    return { ...e, ...(this.bank.drucke.get(druck)?.karte === e.karte && { druck }), ...(FOIL.includes(foil) && { foil }) };
  }

  alsBesitz(karten) {
    const m = new Map();
    for (const roh of karten) {
      const k = this.bank.karte(roh.karte);
      if (!k || roh.zone === 'vielleicht' || !Number.isInteger(roh.anzahl) || roh.anzahl < 1 || roh.anzahl > 999) continue;
      const { druck = k.druck, foil = 'normal' } = this.mitAusgabe(roh);
      const extra = merkmale(roh);
      const s = `${druck}|${foil}|${extra.sprache ?? ''}|${extra.zustand ?? ''}`;
      if (m.has(s)) m.get(s).anzahl += roh.anzahl;
      else m.set(s, { karte: k.id, druck, foil, anzahl: roh.anzahl, ...extra });
    }
    return m.size ? [...m.values()] : null;
  }

  /** Schaltet um, ob der aktuelle Inhalt des Decks zusätzlich zur Sammlungsliste als Besitz zählt. */
  setzeBesitz(id, an) {
    const deck = this.hole(id);
    deck.besitz = an ? this.alsBesitz(deck.karten) : null;
    this.sichern();
    return deck;
  }

  /**
   * Wählt für Exemplare einer Karte im Deck eine andere Ausgabe. Mit auchBesitz wechseln die Exemplare, die über das Deck zum Besitz gehören, dort mit.
   * alt: { karte, druck, foil } wie angezeigt; neu: { druck, foil, anzahl? }; zone = null: in jeder Zone
   */
  setzeAusgabe(id, alt, neu, zone = null, auchBesitz = true) {
    const deck = this.hole(id);
    const ziel = { druck: neu.druck, foil: neu.foil };
    if (this.bank.drucke.get(ziel.druck)?.karte !== alt.karte || !FOIL.includes(ziel.foil)) throw new Error(tr('Diese Ausgabe passt nicht zur Karte.'));
    // Im Deck zählt nur die Ausgabe; der Besitz merkt sich auch Sprache und Zustand, sofern sie mitkommen.
    const imDeck = (e) => ({ ...e, ...ziel });
    const alsBesitz = ({ sprache, zustand, ...e }) => {
      const vorher = merkmale({ sprache, zustand });
      return { ...e, ...ziel, ...('sprache' in neu || 'zustand' in neu ? merkmale({ ...vorher, ...neu }) : vorher) };
    };
    const wechsle = (liste, passt, n, setze) => {
      let offen = n;
      const neueListe = liste.flatMap((e) => {
        const m = passt(e) ? Math.min(offen, e.anzahl) : 0;
        if (!m) return [e];
        offen -= m;
        return m === e.anzahl ? [setze(e)] : [{ ...e, anzahl: e.anzahl - m }, { ...setze(e), anzahl: m }];
      });
      return [neueListe, n - offen];
    };
    const gleich = (e) => e.karte === alt.karte && (e.druck ?? alt.druck) === alt.druck && (e.foil ?? (e.druck ? 'normal' : alt.foil)) === alt.foil;
    // Kommt alt aus dem Besitz, ist genau dieses Exemplar gemeint, also auch in Sprache und Zustand.
    const genau = (e) => gleich(e) && (!('sprache' in alt) || besitzUid('', e) === besitzUid('', { ...alt, druck: e.druck, foil: e.foil }));
    const wunsch = Number.isInteger(neu.anzahl) && neu.anzahl > 0 ? neu.anzahl : 9999;
    // Nur Sprache oder Zustand geändert: Die Liste des Decks bleibt, wie sie ist.
    const gleicheAusgabe = ziel.druck === alt.druck && ziel.foil === alt.foil;
    const [karten, geaendert] = gleicheAusgabe ? [deck.karten, wunsch] : wechsle(deck.karten, (e) => gleich(e) && (!zone || e.zone === zone), wunsch, imDeck);
    deck.karten = verdichte(karten);
    if (deck.besitz && auchBesitz) {
      const n = zone ? geaendert : wunsch;
      const [besitz, gefunden] = wechsle(deck.besitz, genau, n, alsBesitz);
      // Zeigt das Deck eine andere Ausgabe als die eigene, ist jedes eigene Exemplar der Karte gemeint.
      deck.besitz = this.alsBesitz(gefunden || !zone ? besitz : wechsle(deck.besitz, (e) => e.karte === alt.karte, n, alsBesitz)[0]);
    }
    deck.geaendert = new Date().toISOString();
    this.sichern();
    return deck;
  }

  /** Alle Karten, die über Decks zur Sammlung gehören. */
  eigeneKarten() {
    return this.liste.flatMap((d) => (d.besitz ?? []).map((e) => ({ ...e, sprache: e.sprache ?? 'en', zustand: e.zustand ?? 'near_mint', uid: besitzUid(d.id, e), deck: { id: d.id, name: d.name }, seit: d.erstellt })));
  }

  /**
   * Übergibt Karten, die über ein Deck zum Besitz gehören, aber nicht mehr darin stecken, an die Sammlungsliste.
   * ablegen(karten) speichert sie dort, bevor sie hier verschwinden: Bei einem Absturz geht so keine Karte verloren.
   */
  gibHerausgenommeneFrei(ablegen) {
    const frei = [];
    const neu = new Map();
    for (const d of this.liste) {
      if (!d.besitz) continue;
      const imDeck = d.karten.filter((e) => e.zone !== 'vielleicht');
      const behalten = new Map(d.besitz.map((e) => [e, 0]));
      const platz = new Map();
      for (const e of imDeck) platz.set(e.karte, (platz.get(e.karte) ?? 0) + e.anzahl);
      const behalte = (e, n) => {
        const m = Math.min(n, e.anzahl - behalten.get(e), platz.get(e.karte) ?? 0);
        behalten.set(e, behalten.get(e) + m);
        platz.set(e.karte, (platz.get(e.karte) ?? 0) - m);
      };
      // Im Deck bleiben zuerst genau die Ausgaben, die dort gewählt sind.
      for (const e of d.besitz) behalte(e, imDeck.filter((x) => x.druck === e.druck && (x.foil ?? 'normal') === e.foil).reduce((s, x) => s + x.anzahl, 0));
      for (const e of d.besitz) behalte(e, e.anzahl);
      const raus = d.besitz.map((e) => ({ ...e, anzahl: e.anzahl - behalten.get(e), seit: d.erstellt })).filter((e) => e.anzahl && this.bank.drucke.has(e.druck));
      if (!raus.length) continue;
      frei.push(...raus);
      const rest = d.besitz.map((e) => (this.bank.drucke.has(e.druck) ? { ...e, anzahl: behalten.get(e) } : e)).filter((e) => e.anzahl);
      neu.set(d, rest.length ? rest : null);
    }
    if (!frei.length) return;
    ablegen(frei);
    for (const [d, besitz] of neu) d.besitz = besitz;
    this.sichern();
  }

  loesche(id) {
    const { id: treffer } = this.hole(id);
    this.liste = this.liste.filter((d) => d.id !== treffer);
    this.sichern();
  }

  sichern() {
    sichere(this.datei, this.sicherungen);
    schreibeJson(this.datei, this.liste);
  }

  /** In welchen anderen Decks steckt eine Karte? Map Karten-ID → [Deckname] */
  orte(ausser = null) {
    const m = new Map();
    for (const d of this.liste) {
      if (d.id === ausser) continue;
      for (const karte of new Set(d.karten.filter((e) => e.zone !== 'vielleicht').map((e) => e.karte))) m.set(karte, [...(m.get(karte) ?? []), d.name]);
    }
    return m;
  }

  /** Wie viele Exemplare jeder Karte stecken schon in anderen Decks? */
  belegt(ausser = null) {
    const m = new Map();
    for (const d of this.liste) {
      if (d.id === ausser) continue;
      for (const e of d.karten) if (e.zone !== 'vielleicht') m.set(e.karte, (m.get(e.karte) ?? 0) + e.anzahl);
    }
    return m;
  }
}

module.exports = { Decks, pruefe, maxKopien, verdichte, zonenliste, ZONEN, besitzUid };
