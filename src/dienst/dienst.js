// Hintergrunddienst: hält Kartenbank, Sammlung und Decks und beantwortet die Anfragen der Oberfläche.
// Läuft in einem eigenen Arbeitsfaden, damit das Fenster auch bei langen Berechnungen flüssig bleibt.

const path = require('node:path');
const { tr, sprache } = require('../kern/sprache.js');
const kombotext = require('../kern/kombotext.js');
const { parentPort, workerData, Worker } = require('node:worker_threads');
const { FORMATE, LEGAL_BIT, format, legalitaet } = require('../kern/formate.js');
const { Kartenbank } = require('../kern/kartenbank.js');
const { Sammlung, besitzt } = require('../kern/sammlung.js');
const { Decks, pruefe, verdichte, zonenliste, besitzUid } = require('../kern/decks.js');
const { leseText, alsText, deckAusDatei, dekodiere, dateiname } = require('../kern/deckdatei.js');
const { darfAnfuehren, kannPartner, passtZusammen } = require('../kern/kommandeur.js');
const { Zwischenspeicher, hole } = require('../kern/netz.js');
const { normal } = require('../kern/text.js');
const { Quellen } = require('../kern/quellen.js');
const { ROLLEN, istStandardland } = require('../deckbau/rollen.js');
const { STUFEN } = require('../deckbau/commander.js');
const { analysiere } = require('../deckbau/analyse.js');
const { Deckbauer } = require('../deckbau/deckbauer.js');
const { spielkarte, tokens, sucheTokens, eigenesToken } = require('../deckbau/testspiel.js');
const { liesTokens } = require('../kern/tokens.js');
const { Preisverlauf } = require('../kern/preisverlauf.js');
const { Radar } = require('../deckbau/radar.js');
const { Passung } = require('../deckbau/passung.js');
const { kernName } = require('../gegner/deckdatei.js');
const { anzeigename } = require('../kern/deutsch.js');
const { typzeileDeutsch } = require('../kern/typzeile.js');
const { liesDruckbilder } = require('../kern/druckbilder.js');

const { ordner } = workerData;
const kartenOrdner = path.join(ordner, 'Kartendaten');
const bank = new Kartenbank(kartenOrdner);
let bildAufDeutsch = new Map(); // Druck → deutsches Bild derselben Ausgabe; in der englischen App leer
function ladeBank() {
  bank.laden();
  bildAufDeutsch = sprache() === 'de' ? bank.deutscheBilder(liesDruckbilder(kartenOrdner)) : new Map();
  parentPort.postMessage({ ereignis: 'bildtausch', bilder: bildAufDeutsch });
}
ladeBank();
const decks = new Decks(ordner, bank);
const sammlung = new Sammlung(ordner, bank, () => decks.eigeneKarten());
let wartenderImport = null; // gelesene Sammlungsdatei, bis der Nutzer entscheidet, wie sie übernommen wird
const raeumeDecksAuf = () => decks.gibHerausgenommeneFrei((karten) => sammlung.uebernimm(karten));
raeumeDecksAuf(); // Bis Version 2.8 blieben herausgenommene Karten dem Deck zugeordnet.
const zwischenspeicher = new Zwischenspeicher(path.join(ordner, 'Zwischenspeicher'));
const quellen = new Quellen(bank, zwischenspeicher);
const bauer = new Deckbauer({ bank, sammlung, decks, quellen });
const radar = new Radar({ bank, sammlung, quellen, bauer });
const passung = new Passung({ bank, decks, bauer });
const preisverlauf = new Preisverlauf(ordner, bank, sammlung);
/** Der Wertverlauf ist eine Zugabe: Lässt er sich nicht schreiben, läuft alles andere weiter. */
const haltePreiseFest = () => {
  try {
    preisverlauf.halteFest();
  } catch (f) {
    console.error(f);
  }
};
haltePreiseFest();

let katalog = null;
const tokenkatalog = () => (katalog ??= liesTokens(kartenOrdner).tokens);

const melde = (text) => parentPort.postMessage({ ereignis: 'fortschritt', text });

// ---------- Gegen den Computer spielen ----------

const nachKernName = (name) => bank.nachName.get(normal(name)) ?? bank.nachName.get(normal(name.split(' // ')[0]));
const musterbild = (k) => k?.muster ?? k?.druck ?? null;
/** Die Karte, deren Bild für das Deck steht: der Commander, sonst die auffälligste. liste: [{ k, anzahl }] */
const gesichtVon = (liste) => liste.filter((e) => !e.k.rollen.includes('land')).sort((a, b) => b.anzahl * b.k.mw - a.anzahl * a.k.mw)[0]?.k;

/** Wie lässt sich das Deck gegen den Computer spielen? { art: commander oder klassisch } oder { grund } */
function spielart(d) {
  const karten = d.karten.filter((e) => e.zone === 'haupt' || e.zone === 'kommandeur').reduce((s, e) => s + e.anzahl, 0);
  const mitCommander = d.karten.some((e) => e.zone === 'kommandeur');
  if (d.format === 'oathbreaker') return { grund: tr('Oathbreaker-Decks kann der Computer nicht spielen.') };
  if (format(d.format).kommandeur && !mitCommander) return { grund: tr('In diesem Deck fehlt noch der Commander.') };
  if (karten < 40) return { grund: tr('Das Deck braucht mindestens 40 Karten.') };
  return { art: mitCommander ? 'commander' : 'klassisch' };
}

// ---------- Ansichten für die Oberfläche ----------

/** In der englischen App: der deutsche Name, wenn die Karte nur über ihn gefunden wurde. */
const fremderName = (k, text) => (sprache() === 'de' ? null : bank.deutscherTreffer(k, text));

function kartenAnsicht(k, bestand) {
  const eigen = bestand.get(k.id);
  const druck = bank.drucke.get(eigen?.druck ?? k.muster ?? k.druck);
  const besitz = besitzt(bestand, k);
  return {
    karte: k.id, name: anzeigename(k), englisch: k.name, kosten: k.kosten, mw: k.mw, typ: k.typ, typDeutsch: sprache() === 'de' ? typzeileDeutsch(k.typ) : null, druck: druck?.id ?? k.druck, rueck: druck?.rueck ?? k.rueck,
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
    return offen ? [...teile, { ...e, druck: musterbild(bank.karte(e.karte)) ?? undefined, anzahl: offen }] : teile;
  })) };
}

/** Tokens und Emblems, die man zum Deck auf dem Tisch braucht, die häufigsten zuerst. */
const decktokens = (karten) => tokens([...new Set(karten.filter((e) => e.zone !== 'vielleicht').map((e) => bank.karte(e.karte)))], tokenkatalog())
  .filter((t) => t.deck).sort((a, b) => b.durch.length - a.durch.length || a.name.localeCompare(b.name));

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
    id: deck.id ?? null, name: deck.name, format: deck.format, notiz: deck.notiz ?? '', eigen: (deck.besitz ?? []).reduce((s, e) => s + e.anzahl, 0), karten, tokens: decktokens(karten), fehler: pruefe(deck, bank),
    analyse: haupt.length ? analysiere({ haupt, kommandeure: zone('kommandeur').map(([k]) => k), groesse: format(deck.format).groesse }) : null,
  };
}

function komboAnsicht(liste) {
  const bestand = sammlung.bestand();
  const deutsch = sprache() === 'de';
  return liste.map(({ ids, weitere, ergebnis, text }) => {
    const karten = ids.map((id) => bank.karte(id));
    const aus = { weitere, ergebnis, text, karten: karten.map((k) => kartenAnsicht(k, bestand)) };
    if (!deutsch) return aus;
    const ablauf = kombotext.uebersetzeAblauf(text, karten.map((k) => ({ en: k.name, de: anzeigename(k) === k.name ? null : anzeigename(k) })));
    return { ...aus, weitere: weitere.map(kombotext.vorlage), ergebnis: ergebnis.map(kombotext.ergebnis), text: ablauf.text, offen: ablauf.offen, original: text };
  });
}

function bauErgebnis(r) {
  const kombos = komboAnsicht(r.kombos);
  return { ...r, ...deckAnsicht({ name: r.titel, format: r.format, karten: r.karten }), analyse: r.analyse, kombos };
}

const brauchtBank = () => {
  if (!bank.bereit) throw new Error(tr('Die Kartendaten fehlen noch. Bitte zuerst die Kartendaten laden.'));
};

/** Führt eine Änderung an der Sammlung aus und vergleicht, welche Decks dadurch gewachsen sind. */
async function mitWirkung(aendere) {
  const vorher = await radar.stichprobe();
  const ergebnis = aendere();
  const nachher = await radar.stichprobe();
  const bestand = sammlung.bestand();
  // Nur wer schon vorher verglichen war, hat einen Unterschied zu zeigen; beim allerersten Import gibt es keinen.
  const decksDazu = [...nachher.punkte].map(([k, p]) => ({ ...kartenAnsicht(k, bestand), vorher: vorher.punkte.get(k) ?? 0, nachher: p })).filter((e) => vorher.alle.has(bank.karte(e.karte)) && e.nachher - e.vorher >= 0.005)
    .sort((a, b) => b.nachher - b.vorher - a.nachher + a.vorher).slice(0, 3);
  return { ...ergebnis, wirkung: { decks: decksDazu, kommandeure: vorher.alle.size ? [...nachher.alle].filter((k) => !vorher.alle.has(k)).map((k) => kartenAnsicht(k, bestand)) : [] } };
}

let aktualisierung = null;

// ---------- Erlaubte Anfragen ----------

const METHODEN = {
  status: () => ({
    bereit: bank.bereit, stand: bank.stand, karten: bank.karten.length, sammlung: sammlung.eintraege.length,
    formate: FORMATE.map((f) => ({ ...f, kopien: f.kopien === Infinity ? null : f.kopien, side: f.side === Infinity ? null : f.side, bit: f.legal ? LEGAL_BIT[f.legal] : 0 })),
    rollen: ROLLEN, stufen: Object.entries(STUFEN).map(([n, s]) => ({ stufe: Number(n), name: s.name })),
  }),

  /**
   * Für die tägliche Aktualisierung: fragt Scryfall, ob es neuere Kartendaten und Preise gibt, und lädt sie nur dann.
   * Liefert null, wenn nichts zu tun war.
   */
  kartendatenPruefen: async () => {
    if (aktualisierung) return aktualisierung;
    const { data } = await (await hole('https://api.scryfall.com/bulk-data')).json();
    const neu = data.find((d) => d.type === 'default_cards')?.updated_at;
    if (!neu || (bank.quelle && new Date(neu) <= new Date(bank.quelle))) return null;
    return METHODEN.kartendatenLaden();
  },

  kartendatenLaden: () => {
    aktualisierung ??= new Promise((fertig, fehler) => {
      const w = new Worker(path.join(__dirname, '..', 'kern', 'wandler.js'), { workerData: { aufgabe: 'wandeln', ordner: kartenOrdner, sprache: sprache() } });
      w.on('message', (m) => {
        if (m.text) melde(m.text);
        if (m.fehler) fehler(new Error(m.fehler));
        if (m.fertig) {
          haltePreiseFest(); // Neue Karten bekommen noch den alten Preis, damit sich ein Unterschied zeigt.
          ladeBank();
          katalog = null;
          haltePreiseFest();
          fertig(m.fertig);
        }
      });
      w.on('error', fehler);
      w.on('exit', () => fehler(new Error(tr('Das Laden der Kartendaten wurde abgebrochen.')))); // ohne Wirkung, wenn schon fertig
    }).finally(() => (aktualisierung = null));
    return aktualisierung;
  },

  sammlung: () => sammlung.ansicht(),
  wertverlauf: () => preisverlauf.auswertung(),

  karteDetail: (id) => {
    const k = bank.karte(id);
    if (!k) throw new Error(tr('Karte nicht gefunden.'));
    return {
      ...kartenAnsicht(k, sammlung.bestand()), text: k.text, textDeutsch: (sprache() === 'de' && k.deutsch.text) || null, sta: k.sta, wid: k.wid, loy: k.loy, rang: k.rang, kommandeur: k.kommandeur,
      legal: FORMATE.filter((f) => f.legal).map((f) => ({ id: f.id, name: f.name, stand: legalitaet(k, f.id) })),
      decks: decks.liste.filter((d) => d.karten.some((e) => e.karte === id)).map((d) => ({ id: d.id, name: d.name })),
    };
  },

  drucke: (id) => (bank.druckeJeKarte.get(id) ?? []).slice().sort((a, b) => b.datum.localeCompare(a.datum)).map((d) => ({ ...d, setName: bank.setName(d.set) })),

  suche: (text, { format: formatId = null, nurSammlung = false } = {}) => {
    const bestand = sammlung.bestand();
    return bank.sucheNamen(String(text), { formatId, filter: nurSammlung ? (k) => bestand.has(k.id) : null, anzahl: 24 }).map((k) => ({ ...kartenAnsicht(k, bestand), deutsch: fremderName(k, String(text)) }));
  },

  einfuegen: (e) => sammlung.einfuegen(e),
  setzeAnzahl: (uid, n) => sammlung.setzeAnzahl(uid, n),
  /** Andere Edition, anderes Artwork, Foil, Zustand oder Sprache für einen Eintrag der Sammlung. */
  aendereEintrag: (uid, neu) => {
    const ausDeck = decks.eigeneKarten().find((e) => e.uid === uid);
    if (!ausDeck) return sammlung.aendere(uid, neu);
    decks.setzeAusgabe(ausDeck.deck.id, ausDeck, neu);
    return besitzUid(ausDeck.deck.id, neu);
  },
  /** Liest eine Sammlungsdatei und sagt, wie viel davon schon vorhanden ist; übernommen wird erst mit importCsv. */
  importVorschau: async (text) => {
    brauchtBank();
    wartenderImport = await sammlung.lies(String(text));
    return sammlung.vorschau(wartenderImport);
  },
  importCsv: async (modus) => {
    if (!wartenderImport) throw new Error(tr('Bitte wähle die Datei noch einmal aus.'));
    const gelesen = wartenderImport;
    wartenderImport = null;
    return mitWirkung(() => sammlung.uebernimmImport(gelesen, modus));
  },
  /** Angaben zu einem mit dem Handy gescannten Druck */
  scanKarte: (id) => {
    const d = bank.drucke.get(id);
    const k = d && bank.karte(d.karte);
    if (!k) throw new Error(tr('Dieser Druck ist nicht in der Kartenbank.'));
    return { karte: k.id, name: anzeigename(k), englisch: k.name, set: d.set, setName: bank.setName(d.set), nr: d.nr, finish: d.finish, eur: d.eur, eurFoil: d.eurFoil };
  },
  /** Der deutsche Druck derselben Ausgabe zum Vergleichen der Sprache. id = null: Es gibt keinen oder Scryfall hat kein Bild davon. */
  scanDeutsch: async (id) => {
    const d = bank.drucke.get(id);
    const k = d && bank.karte(d.karte);
    if (!k) throw new Error(tr('Dieser Druck ist nicht in der Kartenbank.'));
    const wert = await zwischenspeicher.hole(`deutsch|${d.set}|${d.nr}`, 60 * 86400000, async () => {
      try {
        const de = await (await hole(`https://api.scryfall.com/cards/${encodeURIComponent(d.set)}/${encodeURIComponent(d.nr)}/de`)).json();
        return { id: ['highres_scan', 'lowres'].includes(de.image_status) ? de.id : null, gibtEs: true };
      } catch (f) {
        if (f.status === 404) return { id: null, gibtEs: false };
        throw f;
      }
    });
    return { ...wert, textarm: k.typ.startsWith('Basic') || k.layout === 'split' };
  },
  scanUebernehmen: (karten) => mitWirkung(() => {
    const seit = new Date().toISOString();
    sammlung.uebernimm(karten.map((k) => ({ ...k, seit })));
    return { karten: karten.reduce((s, k) => s + k.anzahl, 0) };
  }),
  exportStand: (programm = 'manabox') => ({ alle: sammlung.eintraege.reduce((s, e) => s + e.anzahl, 0), neu: sammlung.neueEintraege(programm).reduce((s, e) => s + e.anzahl, 0), decks: decks.liste.length }),
  exportCsv: (nurNeue = false, programm = 'manabox') => sammlung.exportiere(nurNeue, programm),
  exportFertig: (programm = 'manabox') => sammlung.merkeAbgleich(programm),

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
  deckSpeichern: (d) => {
    const deck = decks.speichern(d);
    raeumeDecksAuf();
    return deckAnsicht(deck);
  },
  deckLoeschen: (id) => decks.loesche(id),
  /** Wertet ein noch nicht gespeichertes Deck aus. */
  deckEntwurf: (d) => deckAnsicht({ name: String(d.name ?? ''), format: format(d.format).id, karten: verdichte(d.karten) }),
  deckAlsText: (d) => alsText({ karten: verdichte(d.karten.map(({ karte, anzahl, zone }) => ({ karte, anzahl, zone }))) }, bank),
  /** Eingefügte Liste; in Formaten mit Kommandeur wird er auch ohne Überschrift erkannt (Moxfield setzt ihn nur an den Anfang). */
  deckAusText: (text, fmt = null) => {
    const t = String(text).slice(0, 200000);
    const gelesen = leseText(t, bank);
    if (!fmt || !format(fmt).kommandeur || gelesen.karten.some((e) => e.zone === 'kommandeur')) return gelesen;
    return { ...gelesen, karten: deckAusDatei('', t, bank).karten };
  },
  /** Decks als Textdateien für ManaBox und Moxfield, mit Edition, Nummer und Foil: [{ datei, text }] */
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
  /** Decks für das Spiel gegen den Computer. fertig: die fertigen Decks des Spielkerns, { commander, klassisch } */
  spielDecks: (fertig) => {
    brauchtBank();
    const aus = { commander: { eigene: [], fertige: [] }, klassisch: { eigene: [], fertige: [] }, gesperrt: {} };
    const ident = (karten) => 'WUBRG'.split('').filter((f) => karten.some((k) => k.ident.includes(f))).join('');
    for (const d of [...decks.liste].sort((a, b) => b.geaendert.localeCompare(a.geaendert))) {
      const { art, grund } = spielart(d);
      if (!art) {
        aus.gesperrt[d.id] = grund;
        continue;
      }
      const voll = d.karten.map((e) => ({ ...e, k: bank.karte(e.karte) })).filter((e) => e.k && (e.zone === 'haupt' || e.zone === 'kommandeur'));
      const chef = voll.filter((e) => e.zone === 'kommandeur').map((e) => e.k);
      aus[art].eigene.push({ id: d.id, name: d.name, chef: chef.map(anzeigename), ident: ident(voll.map((e) => e.k)), bild: musterbild(chef[0] ?? gesichtVon(voll)) });
    }
    for (const art of ['commander', 'klassisch']) {
      aus[art].fertige = fertig[art].map(({ name, kurz, jahr, chef, karten }) => {
        const voll = karten.map((e) => ({ k: nachKernName(e.name), anzahl: e.anzahl })).filter((e) => e.k);
        const chefs = chef.map(nachKernName).filter(Boolean);
        return { name, kurz, jahr, chef: chef.map((n, i) => (chefs[i] ? anzeigename(chefs[i]) : n)), ident: ident(voll.map((e) => e.k)), bild: musterbild(chefs[0] ?? gesichtVon(voll)) };
      }).sort((a, b) => b.jahr.localeCompare(a.jahr) || a.kurz.localeCompare(b.kurz));
    }
    return aus;
  },
  /** Ein Deck für den Spielkern: je Karte Name, Aufbau und Edition des Drucks */
  spielDeck: (id) => {
    const d = decks.hole(id);
    return { name: d.name, karten: mitDrucken(d).karten.filter((e) => e.zone === 'haupt' || e.zone === 'kommandeur').map((e) => {
      const k = bank.karte(e.karte);
      return { name: k?.name ?? '?', layout: k?.layout ?? 'normal', anzahl: e.anzahl, zone: e.zone, set: bank.drucke.get(e.druck)?.set ?? null };
    }) };
  },
  /** Welcher Druck einer Karte im Spiel zu sehen ist: { Kartenname: Druck-Id }. In der deutschen App ein deutscher, sonst der eigene. */
  spielBilder: (ids, namen) => {
    const wuensche = ids.flatMap((id) => mitDrucken(decks.hole(id)).karten).map((e) => ({ k: bank.karte(e.karte), druck: e.druck }))
      .concat(namen.map((n) => ({ k: nachKernName(n) }))).filter((w) => w.k);
    const aus = {};
    for (const { k, druck } of wuensche) {
      const id = bildAufDeutsch.get(druck) ?? (bildAufDeutsch.size ? bildAufDeutsch.get(k.muster ?? k.druck) : null) ?? druck;
      if (id) aus[kernName(k)] ??= id;
    }
    return aus;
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
  /** auchBesitz: Der Nutzer besitzt die neue Ausgabe; sonst ändert sich nur, wie die Karte im Deck aussieht. */
  deckAusgabe: (id, alt, neu, auchBesitz) => deckAnsicht(decks.setzeAusgabe(id, alt, neu, alt.zone, auchBesitz)),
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

  /** Alles, was die Oberfläche zum Durchspielen eines Decks braucht. */
  testspiel: (id) => {
    const deck = deckAnsicht(decks.hole(id));
    const karten = deck.karten.filter((e) => e.zone === 'haupt' || e.zone === 'kommandeur');
    if (karten.reduce((s, e) => s + (e.zone === 'haupt' ? e.anzahl : 0), 0) < 7) throw new Error(tr('Für ein Testspiel braucht das Deck mindestens sieben Karten.'));
    return {
      id: deck.id, name: deck.name, format: deck.format, tokens: tokens([...new Set(karten.map((e) => bank.karte(e.karte)))], tokenkatalog()),
      karten: karten.map(({ karte, anzahl, zone, druck, rueck }) => ({ ...spielkarte(bank.karte(karte)), anzahl, zone, druck, rueck })),
    };
  },

  tokensuche: (text) => sucheTokens(String(text), tokenkatalog()),
  eigenesToken: (t) => eigenesToken(t, tokenkatalog()),

  kommandeure: ({ format: formatId, nurSammlung = true, text = '', partnerVon = null }) => {
    const bestand = sammlung.bestand();
    const partner = partnerVon && bank.karte(partnerVon);
    const passt = (k) => darfAnfuehren(k, formatId) && (!partner || passtZusammen(partner, k));
    const alle = text.trim().length >= 2
      ? bank.sucheNamen(text, { anzahl: 80, filter: (k) => (!nurSammlung || bestand.has(k.id)) && passt(k) })
      : (nurSammlung ? [...bestand.keys()].map((id) => bank.karte(id)) : bank.karten).filter((k) => k && passt(k)).sort((a, b) => (a.rang ?? 9e9) - (b.rang ?? 9e9)).slice(0, nurSammlung ? 2000 : 200);
    return alle.map((k) => ({ ...kartenAnsicht(k, bestand), deutsch: fremderName(k, text), partner: kannPartner(k) }));
  },
  signaturzauber: ({ oathbreaker, text = '' }) => {
    const bestand = sammlung.bestand();
    const ident = bank.karte(oathbreaker).ident;
    return [...bestand.keys()].map((id) => bank.karte(id)).filter((k) => k && /\b(Instant|Sorcery)\b/.test(k.typ) && legalitaet(k, 'oathbreaker') === 'ja' && [...k.ident].every((c) => ident.includes(c)) && (k.such.includes(normal(text)) || bank.deutscherTreffer(k, text)))
      .sort((a, b) => (a.rang ?? 9e9) - (b.rang ?? 9e9)).map((k) => ({ ...kartenAnsicht(k, bestand), deutsch: fremderName(k, text) }));
  },
  themen: async (ids) => {
    try {
      return (await quellen.edhrec(ids.map((id) => bank.karte(id))))?.themen ?? [];
    } catch {
      return []; // Themen sind ein Zusatz; ohne Netz wird einfach keins angeboten.
    }
  },
  baueCommander: async (o) => bauErgebnis(await bauer.baueCommander(o, melde)),
  /** Eigene Commander, sortiert danach, wie viel von ihren üblichen Decks schon in der Sammlung steckt. */
  radar: async (o = {}) => {
    brauchtBank();
    const { liste, alle, offen } = await radar.rangliste(o, melde);
    const bestand = sammlung.bestand();
    return { alle, offen, liste: liste.map((e) => ({ ...kartenAnsicht(e.karte, bestand), punkte: e.punkte, kern: e.kern, fehlt: e.fehlt.map((k) => ({ name: anzeigename(k), preis: k.eur })) })) };
  },
  /**
   * In welche der eigenen Commander-Decks passt eine Karte? decks: Zahl der verglichenen Decks
   * id = null: nur im Hintergrund vorbereiten, damit die erste Antwort schnell kommt
   */
  passtInDecks: async (id = null) => {
    brauchtBank();
    const anzahl = passung.vergleichbar().length;
    if (!id) {
      passung.bereite();
      return { decks: anzahl, liste: [] };
    }
    if (istStandardland(bank.karte(id) ?? { typ: '' })) return { decks: anzahl, liste: [], standardland: true };
    const bestand = sammlung.bestand();
    const liste = (await passung.fuer(id)).map(({ deck, kommandeur, raus, art, anteil, synergie, grund }) => ({
      id: deck.id, name: deck.name, kommandeur: kartenAnsicht(kommandeur, bestand), art, anteil, synergie, grund, raus: raus && kartenAnsicht(raus, bestand),
    }));
    return { decks: anzahl, liste };
  },
  /** Eigene Commander, in deren Deck diese Karte am besten aufgehoben ist */
  kommandeureFuer: async (id) => {
    brauchtBank();
    const liste = await radar.kommandeureFuer(id, melde);
    const bestand = sammlung.bestand();
    return liste.map(({ karte, ...e }) => ({ ...kartenAnsicht(karte, bestand), ...e }));
  },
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
