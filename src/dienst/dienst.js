// Hintergrunddienst: hält Kartenbank, Sammlung und Decks und beantwortet die Anfragen der Oberfläche.
// Läuft in einem eigenen Arbeitsfaden, damit das Fenster auch bei langen Berechnungen flüssig bleibt.

const path = require('node:path');
const { tr, sprache } = require('../kern/sprache.js');
const { parentPort, workerData, Worker } = require('node:worker_threads');
const { FORMATE, LEGAL_BIT, format, legalitaet } = require('../kern/formate.js');
const { Kartenbank } = require('../kern/kartenbank.js');
const { Sammlung, besitzt } = require('../kern/sammlung.js');
const { Decks, pruefe, verdichte, zonenliste } = require('../kern/decks.js');
const { leseText, alsText, deckAusDatei, dekodiere, dateiname } = require('../kern/deckdatei.js');
const { darfAnfuehren, kannPartner, passtZusammen } = require('../kern/kommandeur.js');
const { hole, Zwischenspeicher } = require('../kern/netz.js');
const { Quellen } = require('../kern/quellen.js');
const { ROLLEN } = require('../deckbau/rollen.js');
const { STUFEN } = require('../deckbau/commander.js');
const { analysiere } = require('../deckbau/analyse.js');
const { Deckbauer } = require('../deckbau/deckbauer.js');

const { ordner } = workerData;
const kartenOrdner = path.join(ordner, 'Kartendaten');
const bank = new Kartenbank(kartenOrdner);
bank.laden();
const decks = new Decks(ordner, bank);
const sammlung = new Sammlung(ordner, bank, () => decks.eigeneKarten());
const quellen = new Quellen(bank, new Zwischenspeicher(path.join(ordner, 'Zwischenspeicher')));
const bauer = new Deckbauer({ bank, sammlung, decks, quellen });

const melde = (text) => parentPort.postMessage({ ereignis: 'fortschritt', text });

// ---------- Ansichten für die Oberfläche ----------

function kartenAnsicht(k, bestand) {
  const eigen = bestand.get(k.id);
  const druck = bank.drucke.get(eigen?.druck ?? k.druck);
  const besitz = besitzt(bestand, k);
  return {
    karte: k.id, name: k.name, kosten: k.kosten, mw: k.mw, typ: k.typ, druck: druck?.id ?? k.druck, rueck: druck?.rueck ?? k.rueck,
    foil: eigen?.foil ?? 'normal', rollen: k.rollen, preis: k.eur, gc: k.gc, ident: k.ident, besitz: besitz === Infinity ? null : besitz,
  };
}

/** Gesamtzahl und Aufteilung auf Drucke für Deckeinträge ohne gewählte Ausgabe: zuerst die eigenen Exemplare. */
function mitDrucken(deck) {
  const frei = new Map();
  for (const e of [...(deck.besitz ?? []), ...sammlung.eintraege]) {
    const karte = bank.drucke.get(e.druck)?.karte;
    if (karte) frei.set(karte, [...(frei.get(karte) ?? []), { druck: e.druck, foil: e.foil, rest: e.anzahl }]);
  }
  const nimm = (x, n) => {
    const m = Math.min(n, x.rest);
    x.rest -= m;
    return m;
  };
  for (const e of deck.karten) if (e.druck) for (const x of frei.get(e.karte) ?? []) if (x.druck === e.druck && x.foil === (e.foil ?? 'normal')) nimm(x, e.anzahl);
  return { karten: verdichte(deck.karten.flatMap((e) => {
    if (e.druck) return [e];
    const teile = [];
    let offen = e.anzahl;
    for (const x of frei.get(e.karte) ?? []) {
      const n = nimm(x, offen);
      if (n) teile.push({ ...e, druck: x.druck, foil: x.foil, anzahl: n });
      offen -= n;
    }
    return offen ? [...teile, { ...e, druck: bank.karte(e.karte)?.druck, anzahl: offen }] : teile;
  })) };
}

function deckAnsicht(deck) {
  const bestand = sammlung.bestand();
  const belegt = decks.belegt(deck.id ?? null);
  const orte = decks.orte(deck.id ?? null);
  const verbraucht = new Map(); // Verschiedene Drucke derselben Karte teilen sich den Besitz.
  const karten = deck.karten
    .map((e) => ({ e, k: bank.karte(e.karte) }))
    .filter(({ k }) => k)
    .map(({ e, k }) => {
      const a = kartenAnsicht(k, bestand);
      const druck = bank.drucke.get(e.druck ?? a.druck);
      const rest = Math.max(0, (a.besitz ?? Infinity) - (verbraucht.get(k.id) ?? 0));
      verbraucht.set(k.id, (verbraucht.get(k.id) ?? 0) + e.anzahl);
      return {
        ...e, ...a, druck: druck.id, rueck: druck.rueck, foil: e.foil ?? (e.druck ? 'normal' : a.foil), gewaehlt: Boolean(e.druck), set: druck.set, setName: bank.setName(druck.set), nr: druck.nr,
        kannFuehren: darfAnfuehren(k, deck.format), fehlt: Math.max(0, e.anzahl - rest), woanders: a.besitz === null ? 0 : belegt.get(k.id) ?? 0, orte: orte.get(k.id) ?? [],
      };
    });
  const zone = (z) => zonenliste(deck, z, bank);
  const haupt = zone('haupt');
  return {
    id: deck.id ?? null, name: deck.name, format: deck.format, notiz: deck.notiz ?? '', eigen: (deck.besitz ?? []).reduce((s, e) => s + e.anzahl, 0), karten, fehler: pruefe(deck, bank),
    analyse: haupt.length ? analysiere({ haupt, kommandeure: zone('kommandeur').map(([k]) => k), groesse: format(deck.format).groesse }) : null,
  };
}

function komboAnsicht(liste) {
  const bestand = sammlung.bestand();
  return liste.map(({ ids, weitere, ergebnis, text }) => ({ weitere, ergebnis, text, karten: ids.map((id) => kartenAnsicht(bank.karte(id), bestand)) }));
}

function bauErgebnis(r) {
  const kombos = komboAnsicht(r.kombos);
  return { ...r, ...deckAnsicht({ name: r.titel, format: r.format, karten: r.karten }), analyse: r.analyse, kombos };
}

const brauchtBank = () => {
  if (!bank.bereit) throw new Error(tr('Die Kartendaten fehlen noch. Bitte zuerst die Kartendaten laden.'));
};

let aktualisierung = null;

// ---------- Erlaubte Anfragen ----------

const METHODEN = {
  status: () => ({
    bereit: bank.bereit, stand: bank.stand, karten: bank.karten.length, sammlung: sammlung.eintraege.length,
    formate: FORMATE.map((f) => ({ ...f, kopien: f.kopien === Infinity ? null : f.kopien, side: f.side === Infinity ? null : f.side, bit: f.legal ? LEGAL_BIT[f.legal] : 0 })),
    rollen: ROLLEN, stufen: Object.entries(STUFEN).map(([n, s]) => ({ stufe: Number(n), name: s.name })),
  }),

  kartendatenLaden: () => {
    aktualisierung ??= new Promise((fertig, fehler) => {
      const w = new Worker(path.join(__dirname, '..', 'kern', 'wandler.js'), { workerData: { aufgabe: 'wandeln', ordner: kartenOrdner, sprache: sprache() } });
      w.on('message', (m) => {
        if (m.text) melde(m.text);
        if (m.fehler) fehler(new Error(m.fehler));
        if (m.fertig) {
          bank.laden();
          fertig(m.fertig);
        }
      });
      w.on('error', fehler);
      w.on('exit', () => fehler(new Error(tr('Das Laden der Kartendaten wurde abgebrochen.')))); // ohne Wirkung, wenn schon fertig
    }).finally(() => (aktualisierung = null));
    return aktualisierung;
  },

  sammlung: () => sammlung.ansicht(),

  karteDetail: (id) => {
    const k = bank.karte(id);
    if (!k) throw new Error(tr('Karte nicht gefunden.'));
    return {
      ...kartenAnsicht(k, sammlung.bestand()), text: k.text, sta: k.sta, wid: k.wid, loy: k.loy, rang: k.rang, kommandeur: k.kommandeur,
      legal: FORMATE.filter((f) => f.legal).map((f) => ({ id: f.id, name: f.name, stand: legalitaet(k, f.id) })),
      decks: decks.liste.filter((d) => d.karten.some((e) => e.karte === id)).map((d) => ({ id: d.id, name: d.name })),
    };
  },

  drucke: (id) => (bank.druckeJeKarte.get(id) ?? []).slice().sort((a, b) => b.datum.localeCompare(a.datum)).map((d) => ({ ...d, setName: bank.setName(d.set) })),

  suche: (text, { format: formatId = null, nurSammlung = false } = {}) => {
    const bestand = sammlung.bestand();
    return bank.sucheNamen(String(text), { formatId, filter: nurSammlung ? (k) => bestand.has(k.id) : null, anzahl: 24 }).map((k) => kartenAnsicht(k, bestand));
  },

  /** Findet Karten über ihren deutschen (oder anderssprachigen) Namen direkt bei Scryfall. */
  sucheFremdsprachig: async (text) => {
    const begriff = String(text).replace(/["\\]/g, '').trim().slice(0, 80);
    if (begriff.length < 3) return [];
    const url = `https://api.scryfall.com/cards/search?${new URLSearchParams({ q: `lang:de name:"${begriff}"`, unique: 'cards', include_multilingual: 'true' })}`;
    let daten;
    try {
      daten = await (await hole(url)).json();
    } catch (f) {
      if (f.status === 404) return [];
      throw f;
    }
    const bestand = sammlung.bestand();
    return daten.data.slice(0, 24).map((k) => [bank.karte(k.oracle_id ?? k.card_faces?.[0]?.oracle_id), k.printed_name ?? k.card_faces?.[0]?.printed_name]).filter(([k]) => k).map(([k, deutsch]) => ({ ...kartenAnsicht(k, bestand), deutsch }));
  },

  einfuegen: (e) => sammlung.einfuegen(e),
  setzeAnzahl: (uid, n) => sammlung.setzeAnzahl(uid, n),
  /** Andere Edition, anderes Artwork, Foil, Zustand oder Sprache für einen Eintrag der Sammlung. */
  aendereEintrag: (uid, neu) => {
    const ausDeck = decks.eigeneKarten().find((e) => e.uid === uid);
    if (!ausDeck) return sammlung.aendere(uid, neu);
    decks.setzeAusgabe(ausDeck.deck.id, ausDeck, neu);
    return `deck:${ausDeck.deck.id}:${neu.druck}:${neu.foil}`;
  },
  importCsv: (text, modus) => {
    brauchtBank();
    return sammlung.importiere(String(text), modus);
  },
  exportStand: () => ({ alle: sammlung.eintraege.reduce((s, e) => s + e.anzahl, 0), neu: sammlung.neueEintraege().reduce((s, e) => s + e.anzahl, 0), decks: decks.liste.length }),
  exportCsv: (nurNeue = false) => sammlung.exportiere(nurNeue),
  exportFertig: () => sammlung.merkeAbgleich(),

  deckliste: () => decks.liste.map((d) => {
    const bestand = sammlung.bestand();
    const voll = d.karten.map((e) => ({ ...e, k: bank.karte(e.karte) })).filter((e) => e.k);
    const gesicht = voll.find((e) => e.zone === 'kommandeur') ?? voll.filter((e) => !e.k.rollen.includes('land')).sort((a, b) => b.anzahl * b.k.mw - a.anzahl * a.k.mw)[0];
    const aktiv = voll.filter((e) => e.zone !== 'vielleicht');
    return {
      id: d.id, name: d.name, format: d.format, geaendert: d.geaendert, bild: gesicht ? kartenAnsicht(gesicht.k, bestand).druck : null,
      anzahl: voll.filter((e) => e.zone === 'haupt' || e.zone === 'kommandeur').reduce((s, e) => s + e.anzahl, 0),
      fehler: pruefe(d, bank).length, fehlt: aktiv.reduce((s, e) => s + Math.max(0, e.anzahl - besitzt(bestand, e.k)), 0),
      ident: 'WUBRG'.split('').filter((f) => aktiv.some((e) => e.k.ident.includes(f))).join(''),
    };
  }).sort((a, b) => b.geaendert.localeCompare(a.geaendert)),
  deck: (id) => deckAnsicht(decks.hole(id)),
  deckSpeichern: (d) => deckAnsicht(decks.speichern(d)),
  deckLoeschen: (id) => decks.loesche(id),
  /** Wertet ein noch nicht gespeichertes Deck aus. */
  deckEntwurf: (d) => deckAnsicht({ name: String(d.name ?? ''), format: format(d.format).id, karten: verdichte(d.karten) }),
  deckAlsText: (d) => alsText({ karten: verdichte(d.karten.map(({ karte, anzahl, zone }) => ({ karte, anzahl, zone }))) }, bank),
  deckAusText: (text) => leseText(String(text).slice(0, 200000), bank),
  /** Decks als Textdateien für ManaBox, mit Edition, Nummer und Foil: [{ datei, text }] */
  deckExport: (ids = null) => {
    const namen = new Set();
    return (ids ? ids.map((id) => decks.hole(id)) : decks.liste).map((d) => {
      const stamm = dateiname(d.name);
      let datei = `${stamm}.txt`;
      for (let i = 2; namen.has(datei.toLowerCase()); i++) datei = `${stamm} (${i}).txt`;
      namen.add(datei.toLowerCase());
      return { datei, text: alsText(mitDrucken(d), bank, { mitDruck: true }) };
    });
  },
  /** Vorschau für ausgewählte Textdateien; gespeichert wird erst mit deckImport. dateien: [{ name, daten: Uint8Array }] */
  deckdateien: (dateien) => {
    brauchtBank();
    const liste = sammlung.listenbestand();
    return dateien.map(({ name, daten }) => {
      const d = deckAusDatei(name, dekodiere(Buffer.from(daten)), bank);
      const gleich = decks.liste.find((x) => x.name.toLowerCase() === d.name.toLowerCase());
      const jeKarte = Map.groupBy(d.karten.filter((e) => e.zone !== 'vielleicht'), (e) => e.karte);
      const inListe = [...jeKarte].reduce((s, [id, l]) => s + Math.min(l.reduce((x, e) => x + e.anzahl, 0), liste.get(id)?.anzahl ?? 0), 0);
      return { ...d, vorhanden: gleich?.id ?? null, inListe };
    });
  },
  /** eigen: Die Karten gehören dem Nutzer zusätzlich zur Sammlungsliste. */
  deckImport: (neue, eigen) => neue.map(({ id = null, name, format: f, karten }) => decks.speichern({ id, name, format: f, karten, besitz: eigen ? karten : null }).id),
  deckBesitz: (id, an) => deckAnsicht(decks.setzeBesitz(id, Boolean(an))),
  deckAusgabe: (id, alt, neu) => deckAnsicht(decks.setzeAusgabe(id, alt, neu, alt.zone)),
  /** Combos, die vollständig im Deck stecken (ohne Side- und Maybeboard), die mit den wenigsten Karten zuerst. */
  deckKombos: async ({ format: formatId, karten }) => {
    brauchtBank();
    const deck = { format: format(formatId).id, karten: verdichte(karten) };
    const haupt = zonenliste(deck, 'haupt', bank);
    const kommandeure = zonenliste(deck, 'kommandeur', bank).map(([k]) => k);
    const gefunden = haupt.length ? await quellen.kombos(kommandeure, haupt.map(([k]) => k)) : { drin: [], fast: [] };
    const drin = gefunden.drin.toSorted((a, b) => a.ids.length + a.weitere.length - b.ids.length - b.weitere.length || b.beliebt - a.beliebt);
    return { kombos: komboAnsicht(drin), bracket: analysiere({ haupt, kommandeure, groesse: format(formatId).groesse, kombos: gefunden, mitSimulation: false }).bracket };
  },
  deckVorschlaege: (d, optionen = {}) => bauer.vorschlaegeFuerDeck({ deck: d, ...optionen }, melde),

  kommandeure: ({ format: formatId, nurSammlung = true, text = '', partnerVon = null }) => {
    const bestand = sammlung.bestand();
    const partner = partnerVon && bank.karte(partnerVon);
    const passt = (k) => darfAnfuehren(k, formatId) && (!partner || passtZusammen(partner, k));
    const alle = text.trim().length >= 2
      ? bank.sucheNamen(text, { anzahl: 80, filter: (k) => (!nurSammlung || bestand.has(k.id)) && passt(k) })
      : (nurSammlung ? [...bestand.keys()].map((id) => bank.karte(id)) : bank.karten).filter((k) => k && passt(k)).sort((a, b) => (a.rang ?? 9e9) - (b.rang ?? 9e9)).slice(0, nurSammlung ? 2000 : 200);
    return alle.map((k) => ({ ...kartenAnsicht(k, bestand), partner: kannPartner(k) }));
  },
  signaturzauber: ({ oathbreaker }) => {
    const bestand = sammlung.bestand();
    const ident = bank.karte(oathbreaker).ident;
    return [...bestand.keys()].map((id) => bank.karte(id)).filter((k) => k && /\b(Instant|Sorcery)\b/.test(k.typ) && legalitaet(k, 'oathbreaker') === 'ja' && [...k.ident].every((c) => ident.includes(c)))
      .sort((a, b) => (a.rang ?? 9e9) - (b.rang ?? 9e9)).map((k) => kartenAnsicht(k, bestand));
  },
  themen: async (ids) => {
    try {
      return (await quellen.edhrec(ids.map((id) => bank.karte(id))))?.themen ?? [];
    } catch {
      return []; // Themen sind ein Zusatz; ohne Netz wird einfach keins angeboten.
    }
  },
  baueCommander: async (o) => bauErgebnis(await bauer.baueCommander(o, melde)),
  archetypen: (o) => bauer.archetypUebersicht(o, melde),
  baueTurnier: async (o) => bauErgebnis(await bauer.baueTurnier(o, melde)),
};

parentPort.on('message', async ({ nr, methode, args }) => {
  try {
    if (!Object.hasOwn(METHODEN, methode)) throw new Error(tr`Unbekannte Anfrage: ${methode}`);
    parentPort.postMessage({ nr, wert: await METHODEN[methode](...args) });
  } catch (f) {
    parentPort.postMessage({ nr, fehler: f.message || tr('Unbekannter Fehler') });
  }
});
