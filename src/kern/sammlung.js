// Die Sammlung: Besitz als Liste von Einträgen (ein Eintrag = ein Druck in einer Ausführung und einem Zustand).
// Dazu kommen Karten, die der Nutzer in Decks besitzt; sie gehören den Decks (siehe decks.js) und zählen hier überall mit.

const crypto = require('node:crypto');
const { tr } = require('./sprache.js');
const path = require('node:path');
const { liesJson, schreibeJson, sichere } = require('./speicher.js');
const { liesCsv, schreibeCsv, MANABOX_KOPF, MOXFIELD_KOPF } = require('./csv.js');
const { hole } = require('./netz.js');
const { anzeigename } = require('./deutsch.js');
const { istStandardland } = require('../deckbau/rollen.js');

const FOIL = new Set(['normal', 'foil', 'etched']);
const ZUSTAENDE = new Set(['mint', 'near_mint', 'excellent', 'good', 'light_played', 'played', 'poor']);
const wahr = (s) => String(s).toLowerCase() === 'true';

// Moxfield nutzt amerikanische Zustände (NM, LP, MP, HP, DMG), ManaBox die von Cardmarket.
const ZUSTAND_VON_MOXFIELD = {
  m: 'mint', mint: 'mint', nm: 'near_mint', 'near mint': 'near_mint', lp: 'excellent', 'lightly played': 'excellent',
  mp: 'light_played', played: 'light_played', 'moderately played': 'light_played', hp: 'played', 'heavily played': 'played', d: 'poor', dm: 'poor', dmg: 'poor', damaged: 'poor',
};
const ZUSTAND_NACH_MOXFIELD = { mint: 'Mint', near_mint: 'Near Mint', excellent: 'Lightly Played', good: 'Lightly Played', light_played: 'Played', played: 'Heavily Played', poor: 'Damaged' };
const SPRACHCODES = new Set(['en', 'es', 'fr', 'de', 'it', 'pt', 'ja', 'ko', 'ru', 'zhs', 'zht', 'he', 'la', 'grc', 'ar', 'sa', 'ph']);
const SPRACHE_VON_MOXFIELD = {
  english: 'en', spanish: 'es', sp: 'es', french: 'fr', german: 'de', italian: 'it', portuguese: 'pt', japanese: 'ja', jp: 'ja', korean: 'ko', kr: 'ko', russian: 'ru',
  'simplified chinese': 'zhs', cs: 'zhs', 'traditional chinese': 'zht', ct: 'zht', hebrew: 'he', latin: 'la', 'ancient greek': 'grc', arabic: 'ar', sanskrit: 'sa', phyrexian: 'ph',
};
const ZIELE = new Set(['manabox', 'moxfield']);
const ziel = (z) => {
  if (!ZIELE.has(z)) throw new Error(tr('Unbekanntes Programm.'));
  return z;
};

/** Eine Zeile aus Moxfields CSV in die Spalten von ManaBox übersetzen; danach läuft der Import für beide gleich. */
function vonMoxfield(z) {
  const klein = (s) => String(s ?? '').trim().toLowerCase();
  const sprache = klein(z.Language);
  // Moxfield schreibt die Zeit ohne Zone, gemeint ist UTC.
  const zeit = String(z['Last Modified'] ?? '').trim().replace(' ', 'T');
  const datum = new Date(/T\d\d:\d\d(:[\d.]+)?$/.test(zeit) ? `${zeit}Z` : zeit);
  return {
    Name: z.Name, 'Set code': klein(z.Edition), 'Collector number': String(z['Collector Number'] ?? '').trim(), Quantity: z.Count || '1',
    Foil: klein(z.Foil) || 'normal', Condition: ZUSTAND_VON_MOXFIELD[klein(z.Condition)] ?? 'near_mint',
    Language: SPRACHE_VON_MOXFIELD[sprache] ?? (SPRACHCODES.has(sprache) ? sprache : 'en'),
    'Purchase price': z['Purchase Price'] ?? '', Altered: z.Alter ?? '', Proxy: wahr(z['Playtest Card']) || wahr(z.Proxy) ? 'true' : '',
    Added: Number.isNaN(datum.getTime()) ? '' : datum.toISOString(),
  };
}
const ganz = (w, min, max) => {
  const n = Number(w);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(tr`Ungültige Anzahl: ${w}`);
  return n;
};

/** Besitz je Karte; Standardländer gelten als unbegrenzt vorhanden, weil Sammler sie selten erfassen. */
const besitzt = (bestand, karte) => (istStandardland(karte) ? Infinity : bestand.get(karte.id)?.anzahl ?? 0);

class Sammlung {
  /** deckKarten(): die Karten, die über Decks zum Besitz gehören */
  constructor(ordner, bank, deckKarten = () => []) {
    this.deckKarten = deckKarten;
    this.ordner = ordner;
    this.datei = path.join(ordner, 'sammlung.json');
    this.sicherungen = path.join(ordner, 'Sicherungen');
    this.bank = bank;
    this.eintraege = liesJson(this.datei, []);
  }

  speichern() {
    sichere(this.datei, this.sicherungen);
    schreibeJson(this.datei, this.eintraege);
  }

  schluessel(e) {
    return [e.druck, e.foil, e.zustand, e.sprache, e.proxy, e.misprint, e.altered, e.signed].join('|');
  }

  /** Aktueller Marktwert (Cardmarket-Trend über Scryfall). */
  preis(e) {
    const d = this.bank.drucke.get(e.druck);
    if (!d) return null;
    return e.foil === 'normal' ? d.eur ?? d.eurFoil : d.eurFoil ?? d.eur;
  }

  /** Map Karten-ID → { anzahl, druck, foil } über alle Drucke hinweg, samt Karten in Decks. */
  bestand() {
    return this.zaehle([...this.eintraege, ...this.deckKarten()]);
  }

  /** Wie bestand(), aber nur die Sammlungsliste ohne Karten in Decks. */
  listenbestand() {
    return this.zaehle(this.eintraege);
  }

  zaehle(eintraege) {
    const b = new Map();
    for (const e of eintraege) {
      const d = this.bank.drucke.get(e.druck);
      if (!d) continue;
      const alt = b.get(d.karte);
      if (alt) alt.anzahl += e.anzahl;
      else b.set(d.karte, { anzahl: e.anzahl, druck: e.druck, foil: e.foil });
    }
    return b;
  }

  ansicht() {
    const ausDecks = this.deckKarten().map((e) => ({ zustand: null, sprache: null, hinzugefuegt: e.seit, kaufpreis: null, name: '', set: '', setName: '', nr: '', seltenheit: '', ...e }));
    return [...this.eintraege, ...ausDecks].map((e) => {
      const d = this.bank.drucke.get(e.druck);
      const k = d && this.bank.karte(d.karte);
      return {
        uid: e.uid, deck: e.deck ?? null, anzahl: e.anzahl, foil: e.foil, zustand: e.zustand, sprache: e.sprache, seit: e.hinzugefuegt, kauf: e.kaufpreis,
        druck: e.druck, name: k ? anzeigename(k) : e.name, englisch: k?.name ?? e.name, karte: k?.id ?? null, set: d?.set ?? e.set.toLowerCase(), setName: e.setName || this.bank.setName(d?.set ?? e.set.toLowerCase()),
        nr: e.nr || d?.nr || '', seltenheit: d?.seltenheit ?? e.seltenheit, rueck: d?.rueck ?? false, preis: this.preis(e),
        mw: k?.mw ?? 0, typ: k?.typ ?? '', farben: k?.farben ?? '', ident: k?.ident ?? '', text: k?.text ?? '', deutsch: k ? { name: k.deutsch.namen.join(' '), text: `${k.deutsch.typ} ${k.deutsch.text}` } : null,
        legal: k?.legal ?? 0, beschr: k?.beschr ?? 0, kommandeur: k?.kommandeur ?? false, rang: k?.rang ?? null,
      };
    });
  }

  neuerEintrag({ druck, anzahl, foil = 'normal', zustand = 'near_mint', sprache = 'en', kaufpreis = null }) {
    const d = this.bank.drucke.get(druck);
    if (!d) throw new Error(tr('Dieser Druck ist nicht in der Kartenbank.'));
    if (!FOIL.has(foil) || !ZUSTAENDE.has(zustand) || !/^[a-z]{2,4}$/.test(sprache)) throw new Error(tr('Ungültige Angaben zur Karte.'));
    return {
      uid: crypto.randomUUID(), druck, anzahl: ganz(anzahl, 1, 9999), foil, zustand, sprache, kaufpreis,
      waehrung: 'EUR', hinzugefuegt: new Date().toISOString(), proxy: false, misprint: false, altered: false, signed: false,
      name: this.bank.karte(d.karte).name, set: d.set.toUpperCase(), setName: this.bank.setName(d.set), nr: d.nr, seltenheit: d.seltenheit, manabox: '',
    };
  }

  einfuegen(angaben) {
    const uid = this.ablegen(this.neuerEintrag(angaben));
    this.speichern();
    return uid;
  }

  /** Nimmt Karten auf, die aus einem Deck herausgenommen wurden. */
  uebernimm(karten) {
    for (const { druck, foil, anzahl, seit, sprache, zustand } of karten) this.ablegen({ ...this.neuerEintrag({ druck, foil, anzahl, sprache, zustand }), hinzugefuegt: seit });
    this.speichern();
  }

  ablegen(neu) {
    const gleich = this.eintraege.find((e) => this.schluessel(e) === this.schluessel(neu));
    if (gleich) gleich.anzahl += neu.anzahl;
    else this.eintraege.push(neu);
    return (gleich ?? neu).uid;
  }

  /** Ändert Edition, Artwork, Foil, Zustand oder Sprache für einige oder alle Exemplare eines Eintrags. */
  aendere(uid, { anzahl, druck, foil, zustand, sprache }) {
    const alt = this.eintraege.find((e) => e.uid === uid);
    if (!alt) throw new Error(tr('Dieser Eintrag ist nicht mehr in der Sammlung.'));
    const n = ganz(anzahl ?? alt.anzahl, 1, alt.anzahl);
    if (this.bank.drucke.get(druck)?.karte !== this.bank.drucke.get(alt.druck)?.karte) throw new Error(tr('Diese Ausgabe passt nicht zur Karte.'));
    const { name, set, setName, nr, seltenheit, manabox } = this.neuerEintrag({ druck, anzahl: n, foil, zustand, sprache });
    const ausgabe = druck === alt.druck ? {} : { name, set, setName, nr, seltenheit, manabox };
    const neu = { ...alt, uid: crypto.randomUUID(), druck, anzahl: n, foil, zustand, sprache, ...ausgabe };
    if (this.schluessel(neu) === this.schluessel(alt)) return uid;
    const stelle = this.eintraege.indexOf(alt);
    if (n === alt.anzahl) this.eintraege.splice(stelle, 1);
    else alt.anzahl -= n;
    const gleich = this.eintraege.find((e) => this.schluessel(e) === this.schluessel(neu));
    if (gleich) gleich.anzahl += n;
    else this.eintraege.splice(stelle, 0, neu);
    this.speichern();
    return (gleich ?? neu).uid;
  }

  setzeAnzahl(uid, anzahl) {
    const i = this.eintraege.findIndex((e) => e.uid === uid);
    if (i < 0) throw new Error(tr('Dieser Eintrag ist nicht mehr in der Sammlung.'));
    const n = ganz(anzahl, 0, 9999);
    if (n === 0) this.eintraege.splice(i, 1);
    else this.eintraege[i].anzahl = n;
    this.speichern();
  }

  /** Liest einen Sammlungs-Export von ManaBox oder Moxfield; das Format wird an den Spalten erkannt. Ändert noch nichts. */
  async lies(text) {
    let zeilen = liesCsv(text);
    const kopf = zeilen[0] ?? {};
    const quelle = 'Count' in kopf && 'Name' in kopf && !('Quantity' in kopf) ? 'moxfield' : 'manabox';
    if (quelle === 'moxfield') zeilen = zeilen.map(vonMoxfield);
    else if (!zeilen.length || !('Name' in kopf) || !('Scryfall ID' in kopf || 'Set code' in kopf)) {
      throw new Error(tr('Die Datei ist kein Sammlungs-Export von ManaBox oder Moxfield: Es fehlen die Spalten „Name“ und „Quantity“ oder „Count“.'));
    }
    await this.fehlendeDruckeNachladen(zeilen.map((z) => z['Scryfall ID']).filter((id) => /^[0-9a-f-]{36}$/.test(id)));
    const eintraege = [];
    const probleme = [];
    for (const z of zeilen) {
      const anzahl = Number(z.Quantity || 1);
      if (!Number.isInteger(anzahl) || anzahl < 1) {
        probleme.push(tr`${z.Name}: ungültige Anzahl „${z.Quantity}“`);
        continue;
      }
      const druck = this.druckFinden(z);
      if (!druck) {
        probleme.push(tr`${z.Name} (${z['Set code']} ${z['Collector number']}): in der Kartenbank nicht gefunden`);
        continue;
      }
      eintraege.push({
        druck, anzahl, foil: FOIL.has(z.Foil) ? z.Foil : 'normal',
        zustand: ZUSTAENDE.has(z.Condition) ? z.Condition : 'near_mint', sprache: z.Language || 'en',
        kaufpreis: z['Purchase price'] ? Number(z['Purchase price']) : null, waehrung: z['Purchase price currency'] || 'EUR',
        hinzugefuegt: z.Added || new Date().toISOString(), proxy: wahr(z.Proxy), misprint: wahr(z.Misprint), altered: wahr(z.Altered), signed: wahr(z.Signed),
        name: z.Name, set: z['Set code'] ?? '', setName: z['Set name'] ?? '', nr: z['Collector number'] ?? '', seltenheit: z.Rarity ?? '', manabox: z['ManaBox ID'] ?? '',
      });
    }
    if (!eintraege.length) throw new Error(tr('In der Datei wurde keine einzige bekannte Karte gefunden. Die Sammlung bleibt unverändert.'));
    return { quelle, zeilen: zeilen.length, eintraege, probleme };
  }

  /**
   * Teilt gelesene Karten in schon vorhandene und neue. Verglichen wird je Druck (Karte, Edition, Nummer) und Ausführung,
   * mit Sammlungsliste und Karten in Decks; Zustand und Sprache zählen nicht, weil Programme sie verschieden einteilen.
   * Edition und Nummer statt der Scryfall-ID, weil Moxfield nur sie kennt und manche Drucke darin gleich sind.
   */
  teile(eintraege) {
    const art = (e) => {
      const d = this.bank.drucke.get(e.druck);
      return `${d ? `${d.karte}|${d.set}|${d.nr}` : e.druck}|${e.foil ?? 'normal'}`;
    };
    const rest = new Map();
    for (const e of [...this.eintraege, ...this.deckKarten()]) rest.set(art(e), (rest.get(art(e)) ?? 0) + e.anzahl);
    const neu = [];
    let vorhanden = 0;
    for (const e of eintraege) {
      const weg = Math.min(rest.get(art(e)) ?? 0, e.anzahl);
      rest.set(art(e), (rest.get(art(e)) ?? 0) - weg);
      vorhanden += weg;
      if (e.anzahl > weg) neu.push({ ...e, anzahl: e.anzahl - weg });
    }
    return { neu, vorhanden };
  }

  /** Was ein Import brächte, bevor der Nutzer entscheidet. */
  vorschau({ quelle, zeilen, eintraege, probleme }) {
    const summe = (l) => l.reduce((s, e) => s + e.anzahl, 0);
    const { neu, vorhanden } = this.teile(eintraege);
    return { quelle, zeilen, karten: summe(eintraege), vorhanden, neu: summe(neu), probleme: probleme.length, sammlung: summe(this.eintraege) };
  }

  async importiere(text, modus) {
    return this.uebernimmImport(await this.lies(text), modus);
  }

  /**
   * Übernimmt gelesene Karten. modus 'ersetzen': die Datei ist der neue Gesamtstand.
   * 'hinzu': alle Karten der Datei kommen dazu. 'abgleich': nur, was über den vorhandenen Bestand hinausgeht.
   */
  uebernimmImport({ quelle, zeilen, eintraege, probleme }, modus) {
    if (!['ersetzen', 'hinzu', 'abgleich'].includes(modus)) throw new Error(tr('Unbekannte Import-Art.'));
    const { neu, vorhanden } = modus === 'abgleich' ? this.teile(eintraege) : { neu: eintraege, vorhanden: 0 };
    // Der Abgleich gilt je Programm: Was aus Moxfield kommt, kennt ManaBox noch nicht. Vor dem Ändern lesen.
    const bekannt = modus === 'ersetzen' ? null : this.abgleichStand(quelle);
    const basis = modus === 'ersetzen' ? [] : this.eintraege.map((e) => ({ ...e }));
    const index = new Map(basis.map((e) => [this.schluessel(e), e]));
    let karten = 0;
    for (const roh of neu) {
      const e = { uid: crypto.randomUUID(), ...roh };
      karten += e.anzahl;
      const gleich = index.get(this.schluessel(e));
      if (gleich) gleich.anzahl += e.anzahl;
      else {
        index.set(this.schluessel(e), e);
        basis.push(e);
      }
    }
    if (karten || modus === 'ersetzen') {
      sichere(this.datei, this.sicherungen, { zusatz: `-vor-import-${Date.now()}` });
      this.eintraege = basis;
      schreibeJson(this.datei, this.eintraege);
    }
    if (bekannt) {
      // Das Programm kennt alles aus der Datei; beim Abgleich steckt der alte Stand schon darin.
      const gelesen = new Map();
      for (const e of eintraege) gelesen.set(this.schluessel(e), (gelesen.get(this.schluessel(e)) ?? 0) + e.anzahl);
      for (const [s, n] of gelesen) bekannt.set(s, modus === 'abgleich' ? Math.max(bekannt.get(s) ?? 0, n) : (bekannt.get(s) ?? 0) + n);
      schreibeJson(this.abgleichDatei(quelle), Object.fromEntries(bekannt));
    } else this.merkeAbgleich(quelle);
    return { zeilen, karten, vorhanden, probleme, quelle };
  }

  druckFinden(z) {
    if (this.bank.drucke.has(z['Scryfall ID'])) return z['Scryfall ID'];
    const k = this.bank.findeName(z.Name);
    if (!k) return null;
    const alle = this.bank.druckeJeKarte.get(k.id) ?? [];
    const set = (z['Set code'] ?? '').toLowerCase();
    return (alle.find((d) => d.set === set && d.nr === z['Collector number']) ?? alle.find((d) => d.set === set) ?? this.bank.drucke.get(k.druck))?.id ?? null;
  }

  async fehlendeDruckeNachladen(ids) {
    const fehlend = [...new Set(ids)].filter((id) => !this.bank.drucke.has(id));
    for (let i = 0; i < fehlend.length; i += 75) {
      let antwort;
      try {
        antwort = await (await hole('https://api.scryfall.com/cards/collection', {
          methode: 'POST', json: { identifiers: fehlend.slice(i, i + 75).map((id) => ({ id })) },
        })).json();
      } catch {
        return; // Ohne Netz greift die Zuordnung über Name und Set.
      }
      for (const k of antwort.data) {
        const karte = k.oracle_id ?? k.card_faces?.[0]?.oracle_id;
        if (!this.bank.karte(karte)) continue;
        const preis = (p) => (p === null || p === undefined ? null : Number(p));
        this.bank.zusatzdruckSpeichern([k.id, karte, k.set, k.collector_number, k.rarity, 1, preis(k.prices.eur), preis(k.prices.eur_foil), k.released_at, k.card_faces?.[1]?.image_uris ? 1 : 0, 1]);
      }
    }
  }

  // ---------- Abgleich mit ManaBox und Moxfield ----------
  // Gemerkt wird je Programm, was es schon kennt (letzter Import oder Export). So lassen sich nur die neuen Karten übertragen.

  abgleichDatei(programm = 'manabox') {
    return path.join(this.ordner, ziel(programm) === 'manabox' ? 'abgleich.json' : `abgleich-${programm}.json`);
  }

  abgleichStand(programm = 'manabox') {
    const gemerkt = liesJson(this.abgleichDatei(programm));
    if (gemerkt) return new Map(Object.entries(gemerkt));
    // Ohne gemerkten Stand: Karten mit ManaBox-Nummer stammen aus einem ManaBox-Import; Moxfield kennt noch nichts.
    return new Map(programm === 'manabox' ? this.eintraege.filter((e) => e.manabox).map((e) => [this.schluessel(e), e.anzahl]) : []);
  }

  merkeAbgleich(programm = 'manabox', eintraege = this.eintraege) {
    const stand = {};
    for (const e of eintraege) stand[this.schluessel(e)] = (stand[this.schluessel(e)] ?? 0) + e.anzahl;
    schreibeJson(this.abgleichDatei(programm), stand);
  }

  /** Exemplare, die seit dem letzten Abgleich mit diesem Programm dazugekommen sind. */
  neueEintraege(programm = 'manabox') {
    const bekannt = this.abgleichStand(programm);
    return this.eintraege.map((e) => ({ ...e, anzahl: e.anzahl - (bekannt.get(this.schluessel(e)) ?? 0) })).filter((e) => e.anzahl > 0);
  }

  /** CSV für ManaBox oder Moxfield; nurNeue: nur Karten seit dem letzten Abgleich mit diesem Programm */
  exportiere(nurNeue = false, programm = 'manabox') {
    const eintraege = nurNeue ? this.neueEintraege(programm) : this.eintraege;
    if (ziel(programm) === 'moxfield') {
      // Edition und Nummer aus den Kartendaten: Moxfield nutzt Scryfalls Kürzel, ManaBox manchmal eigene (FWB statt 3ED).
      return schreibeCsv(MOXFIELD_KOPF, eintraege.map((e) => {
        const d = this.bank.drucke.get(e.druck);
        return {
        Count: e.anzahl, Name: this.bank.karte(d?.karte)?.name ?? e.name, Edition: String(d?.set ?? e.set ?? '').toLowerCase(),
        Condition: ZUSTAND_NACH_MOXFIELD[e.zustand] ?? 'Near Mint', Language: SPRACHCODES.has(e.sprache) ? e.sprache : 'en', Foil: e.foil === 'normal' ? '' : e.foil,
        'Collector Number': d?.nr ?? e.nr, Alter: e.altered ? 'TRUE' : 'FALSE', 'Playtest Card': e.proxy ? 'TRUE' : 'FALSE',
        'Purchase Price': typeof e.kaufpreis === 'number' ? e.kaufpreis.toFixed(2) : '',
        };
      }));
    }
    return schreibeCsv(MANABOX_KOPF, eintraege.map((e) => ({
      Name: e.name, 'Set code': e.set, 'Set name': e.setName, 'Collector number': e.nr, Foil: e.foil, Rarity: e.seltenheit, Quantity: e.anzahl,
      'ManaBox ID': e.manabox, 'Scryfall ID': e.druck, 'Purchase price': e.kaufpreis ?? '', Misprint: e.misprint, Altered: e.altered, Signed: e.signed,
      Condition: e.zustand, Language: e.sprache, Proxy: e.proxy, 'Purchase price currency': e.waehrung, Added: e.hinzugefuegt,
    })));
  }
}

module.exports = { Sammlung, besitzt };
