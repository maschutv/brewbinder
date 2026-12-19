// Die Sammlung: Besitz als Liste von Einträgen (ein Eintrag = ein Druck in einer Ausführung und einem Zustand).
// Dazu kommen Karten, die der Nutzer in Decks besitzt; sie gehören den Decks (siehe decks.js) und zählen hier überall mit.

const crypto = require('node:crypto');
const { tr } = require('./sprache.js');
const path = require('node:path');
const { liesJson, schreibeJson, sichere } = require('./speicher.js');
const { liesCsv, schreibeCsv, MANABOX_KOPF } = require('./csv.js');
const { hole } = require('./netz.js');
const { istStandardland } = require('../deckbau/rollen.js');

const FOIL = new Set(['normal', 'foil', 'etched']);
const ZUSTAENDE = new Set(['mint', 'near_mint', 'excellent', 'good', 'light_played', 'played', 'poor']);
const wahr = (s) => String(s).toLowerCase() === 'true';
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
    this.abgleichDatei = path.join(ordner, 'abgleich.json');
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
        druck: e.druck, name: k?.name ?? e.name, karte: k?.id ?? null, set: d?.set ?? e.set.toLowerCase(), setName: e.setName || this.bank.setName(d?.set ?? e.set.toLowerCase()),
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
    for (const { druck, foil, anzahl, seit } of karten) this.ablegen({ ...this.neuerEintrag({ druck, foil, anzahl }), hinzugefuegt: seit });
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

  /**
   * Liest einen ManaBox-Export ein.
   * modus 'ersetzen': die Datei ist der neue Gesamtstand. 'hinzu': Karten kommen zum Bestand dazu.
   */
  async importiere(text, modus) {
    if (!['ersetzen', 'hinzu'].includes(modus)) throw new Error(tr('Unbekannte Import-Art.'));
    const zeilen = liesCsv(text);
    if (!zeilen.length || !('Name' in zeilen[0]) || !('Scryfall ID' in zeilen[0] || 'Set code' in zeilen[0])) {
      throw new Error(tr('Die Datei ist kein ManaBox-Export: Es fehlen die Spalten „Name“ und „Scryfall ID“.'));
    }
    await this.fehlendeDruckeNachladen(zeilen.map((z) => z['Scryfall ID']).filter((id) => /^[0-9a-f-]{36}$/.test(id)));
    const basis = modus === 'ersetzen' ? [] : this.eintraege.map((e) => ({ ...e }));
    const index = new Map(basis.map((e) => [this.schluessel(e), e]));
    const importiert = new Map();
    const probleme = [];
    let karten = 0;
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
      const e = {
        uid: crypto.randomUUID(), druck, anzahl, foil: FOIL.has(z.Foil) ? z.Foil : 'normal',
        zustand: ZUSTAENDE.has(z.Condition) ? z.Condition : 'near_mint', sprache: z.Language || 'en',
        kaufpreis: z['Purchase price'] ? Number(z['Purchase price']) : null, waehrung: z['Purchase price currency'] || 'EUR',
        hinzugefuegt: z.Added || new Date().toISOString(), proxy: wahr(z.Proxy), misprint: wahr(z.Misprint), altered: wahr(z.Altered), signed: wahr(z.Signed),
        name: z.Name, set: z['Set code'] ?? '', setName: z['Set name'] ?? '', nr: z['Collector number'] ?? '', seltenheit: z.Rarity ?? '', manabox: z['ManaBox ID'] ?? '',
      };
      karten += anzahl;
      importiert.set(this.schluessel(e), (importiert.get(this.schluessel(e)) ?? 0) + anzahl);
      const gleich = index.get(this.schluessel(e));
      if (gleich) gleich.anzahl += anzahl;
      else {
        index.set(this.schluessel(e), e);
        basis.push(e);
      }
    }
    if (!karten) throw new Error(tr('In der Datei wurde keine einzige bekannte Karte gefunden. Die Sammlung bleibt unverändert.'));
    sichere(this.datei, this.sicherungen, { zusatz: `-vor-import-${Date.now()}` });
    const bekannt = modus === 'ersetzen' ? null : this.abgleichStand();
    this.eintraege = basis;
    schreibeJson(this.datei, this.eintraege);
    if (bekannt) {
      for (const [s, n] of importiert) bekannt.set(s, (bekannt.get(s) ?? 0) + n);
      schreibeJson(this.abgleichDatei, Object.fromEntries(bekannt));
    } else this.merkeAbgleich();
    return { zeilen: zeilen.length, karten, probleme };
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

  // ---------- Abgleich mit ManaBox ----------
  // Gemerkt wird, was ManaBox schon kennt (letzter Import oder Export). So lassen sich nur die neuen Karten übertragen.

  abgleichStand() {
    const gemerkt = liesJson(this.abgleichDatei);
    if (gemerkt) return new Map(Object.entries(gemerkt));
    // Ohne gemerkten Stand: Karten mit ManaBox-Nummer stammen aus einem Import.
    return new Map(this.eintraege.filter((e) => e.manabox).map((e) => [this.schluessel(e), e.anzahl]));
  }

  merkeAbgleich(eintraege = this.eintraege) {
    const stand = {};
    for (const e of eintraege) stand[this.schluessel(e)] = (stand[this.schluessel(e)] ?? 0) + e.anzahl;
    schreibeJson(this.abgleichDatei, stand);
  }

  /** Exemplare, die seit dem letzten Abgleich dazugekommen sind. */
  neueEintraege() {
    const bekannt = this.abgleichStand();
    return this.eintraege.map((e) => ({ ...e, anzahl: e.anzahl - (bekannt.get(this.schluessel(e)) ?? 0) })).filter((e) => e.anzahl > 0);
  }

  /** CSV im Format von ManaBox; nurNeue: nur Karten seit dem letzten Abgleich */
  exportiere(nurNeue = false) {
    return schreibeCsv(MANABOX_KOPF, (nurNeue ? this.neueEintraege() : this.eintraege).map((e) => ({
      Name: e.name, 'Set code': e.set, 'Set name': e.setName, 'Collector number': e.nr, Foil: e.foil, Rarity: e.seltenheit, Quantity: e.anzahl,
      'ManaBox ID': e.manabox, 'Scryfall ID': e.druck, 'Purchase price': e.kaufpreis ?? '', Misprint: e.misprint, Altered: e.altered, Signed: e.signed,
      Condition: e.zustand, Language: e.sprache, Proxy: e.proxy, 'Purchase price currency': e.waehrung, Added: e.hinzugefuegt,
    })));
  }
}

module.exports = { Sammlung, besitzt };
