// Baupläne für 60-Karten-Formate aus echten Turnierlisten:
// ähnliche Decks werden zu Archetypen zusammengefasst, und jeder Archetyp wird zur Vorlage.

const { format, legalitaet } = require('../kern/formate.js');
const { tr, gebietsschema } = require('../kern/sprache.js');
const { anzeigename } = require('../kern/deutsch.js');
const { lerneProfil } = require('./profil.js');
const { istLand, istStandardland } = require('./rollen.js');
const { bezahlbar, farbsymbole, FARBEN } = require('./manabasis.js');
const { istKreatur, stufe } = require('./optimierer.js');
const { guete } = require('./commander.js');

const FARBNAMEN = {
  '': tr('Farblos'), W: tr('Mono-Weiß'), U: tr('Mono-Blau'), B: tr('Mono-Schwarz'), R: tr('Mono-Rot'), G: tr('Mono-Grün'),
  WU: 'Azorius', UB: 'Dimir', BR: 'Rakdos', RG: 'Gruul', WG: 'Selesnya', WB: 'Orzhov', UR: 'Izzet', BG: 'Golgari', WR: 'Boros', UG: 'Simic',
  WUB: 'Esper', UBR: 'Grixis', BRG: 'Jund', WRG: 'Naya', WUG: 'Bant', WBG: 'Abzan', WUR: 'Jeskai', UBG: 'Sultai', WBR: 'Mardu', URG: 'Temur',
};
const farbName = (f) => FARBNAMEN[f] ?? (f.length === 5 ? tr('Fünffarbig') : tr('Vierfarbig'));

const kosinus = (a, b) => {
  let p = 0;
  for (const [k, x] of a.v) p += x * (b.v.get(k) ?? 0);
  return p / (a.l * b.l || 1);
};
const laenge = (v) => Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0));

/** Farben, die ein Deck wirklich bezahlt: mindestens 8 % der Farbsymbole oder mehrere Kopien. */
function deckFarben(karten) {
  const zahl = {};
  let summe = 0;
  for (const [k, n] of karten) {
    if (istLand(k)) continue;
    for (const s of farbsymbole(k.kosten)) if (s.length === 1 && s !== 'C') {
      zahl[s] = (zahl[s] ?? 0) + n;
      summe += n;
    }
  }
  return FARBEN.filter((f) => (zahl[f] ?? 0) >= Math.max(2, summe * 0.08)).join('');
}

/** Fasst Decklisten zu Archetypen zusammen, häufigste zuerst. */
function archetypen(decks, bank) {
  const n = decks.length;
  const vorkommen = new Map();
  const sauber = decks.map((d) => ({ ...d, karten: [...d.haupt].map(([id, m]) => [bank.karte(id), m]) })).filter((d) => d.karten.reduce((s, [, m]) => s + m, 0) >= 55);
  for (const d of sauber) for (const [k] of d.karten) vorkommen.set(k, (vorkommen.get(k) ?? 0) + 1);
  const idf = (k) => Math.log(n / vorkommen.get(k)) + 0.25;
  for (const d of sauber) {
    d.v = new Map(d.karten.filter(([k]) => !istLand(k)).map(([k, m]) => [k, m * idf(k)]));
    d.l = laenge(d.v);
  }
  const gruppen = [];
  const mitte = (g) => {
    g.v = new Map();
    for (const d of g.decks) for (const [k, x] of d.v) g.v.set(k, (g.v.get(k) ?? 0) + x / d.l);
    g.l = laenge(g.v);
  };
  const zuordnen = (d, schwelle) => {
    let best = null;
    let wert = schwelle;
    for (const g of gruppen) {
      const s = kosinus(d, g);
      if (s > wert) [best, wert] = [g, s];
    }
    return best;
  };
  for (const d of sauber) {
    const g = zuordnen(d, 0.42);
    if (g) g.decks.push(d);
    else gruppen.push({ decks: [d] });
    mitte(g ?? gruppen.at(-1));
  }
  for (let runde = 0; runde < 3; runde++) {
    const neu = new Map(gruppen.map((g) => [g, []]));
    for (const d of sauber) neu.get(zuordnen(d, -1)).push(d);
    for (const [g, ds] of neu) g.decks = ds;
    for (let i = gruppen.length - 1; i >= 0; i--) if (!gruppen[i].decks.length) gruppen.splice(i, 1);
    gruppen.forEach(mitte);
  }

  const gesamt = new Map([...vorkommen].map(([k, x]) => [k, x / sauber.length]));
  return gruppen
    .filter((g) => g.decks.length >= 2 || g.decks.some((d) => d.platz && d.platz <= 8))
    .map((g) => beschreibe(g.decks, gesamt, sauber.length, idf))
    .sort((a, b) => b.decks - a.decks);
}

function zusammenfassen(decks, feld, bankKarten) {
  const m = new Map();
  for (const d of decks) for (const [k, n] of bankKarten(d, feld)) {
    const e = m.get(k) ?? { mit: 0, summe: 0 };
    e.mit++;
    e.summe += n;
    m.set(k, e);
  }
  return new Map([...m].map(([k, e]) => [k, { anteil: e.mit / decks.length, kopien: e.summe / e.mit }]));
}

function beschreibe(decks, gesamt, alle, idf) {
  const karten = zusammenfassen(decks, 'haupt', (d) => d.karten);
  for (const [k, e] of karten) e.synergie = e.anteil - (gesamt.get(k) ?? 0);
  const schnitt = (mass) => decks.reduce((s, d) => s + d.karten.reduce((x, [k, n]) => x + mass(k) * n, 0), 0) / decks.length;
  const farben = deckFarben([...karten].map(([k, e]) => [k, e.anteil * e.kopien]));
  const kern = [...karten].filter(([k]) => !istLand(k)).sort((a, b) => b[1].anteil * b[1].kopien * idf(b[0]) - a[1].anteil * a[1].kopien * idf(a[0]));
  // Beste Einzelliste als konkrete Vorlage: gute Platzierung, sonst die neueste.
  const vorlage = [...decks].sort((a, b) => (a.liga - b.liga) || (a.platz ?? 99) - (b.platz ?? 99) || b.datum.localeCompare(a.datum))[0];
  const rollen = {};
  for (const r of ['karten', 'removal', 'sweeper', 'konter', 'ramp', 'tutor', 'schutz', 'rekursion']) rollen[r] = schnitt((k) => (k.rollen.includes(r) ? 1 : 0));
  const kurve = {};
  for (let i = 1; i <= 7; i++) kurve[i] = schnitt((k) => (!istLand(k) && stufe(k) === i ? 1 : 0));
  return {
    id: vorlage.haupt.size ? [...karten.keys()].filter((k) => !istLand(k)).length + ':' + kern[0][0].id : '',
    name: `${farbName(farben)} · ${anzeigename(kern[0][0]).split(' // ')[0].split(',')[0]}`,
    farben, decks: decks.length, anteil: decks.length / alle, besterPlatz: Math.min(...decks.map((d) => (d.liga ? 999 : d.platz ?? 999))),
    karten, kern: kern.slice(0, 6).map(([k]) => k), vorlage, rollen, kurve,
    laender: schnitt((k) => (istLand(k) ? 1 : 0)), kreaturen: schnitt((k) => (istKreatur(k) ? 1 : 0)), listen: decks,
  };
}

/** Grundwert ohne Turnierdaten: Preis und Beliebtheit sind brauchbare Anzeiger für Spielstärke. */
const grundwert = (k) => 0.55 * Math.min(1, Math.log10((k.eur ?? 0.05) + 1) / 1.1) + 0.45 * guete(k);

function planTurnier({ bank, formatId, archetyp, gesamt }) {
  const f = format(formatId);
  const faktor = f.groesse / 60;
  const { farben } = archetyp;
  const erlaubt = (k) => legalitaet(k, formatId) !== 'nein' && (istLand(k) || (bezahlbar(k, farben) && !/\bConspiracy\b/.test(k.typ)));
  const vergleich = bank.karten.filter((k) => k.papier && !istLand(k) && erlaubt(k));
  const profil = lerneProfil([...archetyp.karten].map(([k, e]) => [k, e.anteil * e.kopien]), vergleich);
  const eintrag = (k) => archetyp.karten.get(k);
  const ueberall = (k) => gesamt.get(k) ?? 0;

  const wert = (k) => {
    const e = eintrag(k);
    const vorlage = e ? Math.min(1, 0.3 + 0.7 * e.anteil) : 0;
    return 100 * (0.55 * vorlage + 0.12 * Math.min(1, 2.2 * Math.sqrt(ueberall(k))) + 0.13 * grundwert(k) + 0.2 * profil.passung(k));
  };
  const nenner = (n) => Math.max(0.8, n * faktor);
  return {
    art: 'turnier',
    ident: farben,
    erlaubt,
    profil,
    plan: {
      wert,
      wunsch: (k) => (f.kopien === 1 ? 1 : eintrag(k) ? Math.max(1, Math.round(eintrag(k).kopien)) : 4),
      ziele: Object.fromEntries(Object.entries(archetyp.rollen).filter(([, n]) => n >= 1).map(([r, n]) => [r, [nenner(n), 14]])),
      kurve: Object.fromEntries(Object.entries(archetyp.kurve).map(([i, n]) => [i, n * faktor])),
      kreaturen: nenner(archetyp.kreaturen),
      begrenzt: [],
    },
    beliebt: (k) => eintrag(k)?.anteil ?? 0,
    grund: (k) => {
      const e = eintrag(k);
      if (e) return tr`in ${Math.round(e.anteil * 100)} % der ${archetyp.decks} Turnierlisten, Ø ${e.kopien.toLocaleString(gebietsschema(), { maximumFractionDigits: 1 })}×`;
      const g = [...new Set(profil.gruende(k, 3))].slice(0, 2);
      const u = ueberall(k);
      return [u >= 0.01 && tr`sonst in ${Math.max(1, Math.round(u * 100))} % aller Turnierdecks`, g.length && tr`passt zu ${g.join(', ')}`].filter(Boolean).join(' · ') || tr('Ersatz aus deiner Sammlung');
    },
    landBasis: { zahl: archetyp.laender * faktor, anteil: 2 / 3 },
  };
}

/** Wie viel der besten Liste dieses Archetyps liegt schon in der Sammlung? */
function deckung(archetyp, verfuegbar, erlaubt) {
  let da = 0;
  let summe = 0;
  let kosten = 0;
  const fehlt = [];
  for (const [k, n] of archetyp.vorlage.karten) {
    summe += n;
    const hab = istStandardland(k) ? n : Math.min(n, verfuegbar(k));
    da += hab;
    if (hab < n) {
      fehlt.push({ karte: k, anzahl: n - hab, erlaubt: erlaubt(k) });
      kosten += (k.eur ?? 0) * (n - hab);
    }
  }
  return { anteil: da / summe, da, summe, kosten, fehlt };
}

module.exports = { archetypen, planTurnier, deckung, deckFarben, zusammenfassen, farbName };
