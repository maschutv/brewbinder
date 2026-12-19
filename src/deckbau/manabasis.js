// Manabasis: wie viele Länder, welche Sonderländer, welche Standardländer.
// Landzahl und Quellen-Richtwerte folgen den veröffentlichten Regressionen von Frank Karsten.

const { istLand, istStandardland, istLandRueckseite } = require('./rollen.js');

const FARBEN = ['W', 'U', 'B', 'R', 'G'];
const LANDTYP = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G' };
const STANDARDLAND = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest', C: 'Wastes' };

/** Zerlegt Manakosten in Symbole; bei geteilten Karten zählt nur die erste Hälfte. */
const symbole = (kosten) => [...kosten.split(' // ')[0].matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);

/** Farbanforderungen als Liste erlaubter Farben je Symbol, z. B. {W/U}{R} → ['WU', 'R'] */
function farbsymbole(kosten) {
  return symbole(kosten)
    .filter((s) => /[WUBRGC]/.test(s) && !/P|^\d\//.test(s)) // Phyrexianisches und {2/W}-Mana ist auch ohne Farbe zahlbar
    .map((s) => s.split('/').join(''));
}

/** Kann ein Deck mit diesen Farben die Karte regulär bezahlen? */
const bezahlbar = (k, farben) => farbsymbole(k.kosten).every((s) => s === 'C' || [...s].some((f) => farben.includes(f)));

/** Welche der Deckfarben liefert ein Land (auch über Suchen eines anderen Landes)? */
function landFarben(land, ident) {
  const farben = new Set([...land.mana].filter((f) => ident.includes(f)));
  const suche = land.text.match(/search your library for (?:a|an|up to \w+) ([^.]*?)cards?/i)?.[1];
  if (suche) {
    const typen = Object.keys(LANDTYP).filter((t) => suche.includes(t));
    if (typen.length) typen.map((t) => LANDTYP[t]).filter((f) => ident.includes(f)).forEach((f) => farben.add(f));
    else if (/basic land/i.test(suche)) [...ident].forEach((f) => farben.add(f));
  }
  return FARBEN.filter((f) => farben.has(f)).join('');
}

/** 0 = ungetappt, 1 = unter Bedingung ungetappt, 2 = immer getappt */
function getappt(land) {
  const t = land.text;
  if (!/enters(?: the battlefield)? tapped/i.test(t)) return 0;
  return /enters(?: the battlefield)? tapped unless|if you don't|you may (?:pay|reveal)/i.test(t) ? 1 : 2;
}

/** Empfohlene Landzahl für die übrigen Karten eines Decks. */
function landzahl(zauber, groesse) {
  const anzahl = zauber.reduce((s, [, n]) => s + n, 0) || 1;
  const schnitt = zauber.reduce((s, [k, n]) => s + k.mw * n, 0) / anzahl;
  const guenstig = zauber.reduce((s, [k, n]) => s + (k.mw <= 2 && (k.rollen.includes('ramp') || k.rollen.includes('karten') || k.tags.includes('cantrip')) ? n : 0), 0);
  const rueckseiten = zauber.reduce((s, [k, n]) => s + (istLandRueckseite(k) ? n : 0), 0);
  let laender;
  if (groesse >= 90) laender = Math.min(40, Math.max(34, 31.42 + 3.13 * schnitt - 0.28 * guenstig));
  else {
    const je60 = Math.min(27, Math.max(18, 19.59 + 1.9 * schnitt - 0.28 * guenstig * (60 / groesse)));
    laender = je60 * (groesse / 60);
  }
  return Math.round(laender - 0.6 * rueckseiten);
}

/** Wie dringend braucht das Deck jede Farbe? Günstige Karten zählen stärker, weil sie früh gespielt werden. */
function farbbedarf(zauber, ident) {
  const bedarf = Object.fromEntries([...ident].map((f) => [f, 0]));
  for (const [k, n] of zauber) {
    const druck = n / Math.sqrt(Math.max(1, k.mw));
    for (const s of farbsymbole(k.kosten)) {
      const moeglich = [...s].filter((f) => f in bedarf);
      for (const f of moeglich) bedarf[f] += druck / moeglich.length;
    }
  }
  return bedarf;
}

/**
 * Bewertet ein Nichtstandardland für das Deck. Unter 0 = schlechter als ein Standardland.
 * beliebt: 0 … 1, Anteil vergleichbarer Decks, die das Land spielen
 */
function landWert(land, ident, beliebt) {
  const farben = landFarben(land, ident).length;
  const tempo = [0, -5, -13][getappt(land)];
  const statistik = 45 * Math.sqrt(beliebt);
  const bekannt = land.rang === null ? -10 : land.rang < 3000 ? 4 : land.rang < 9000 ? 0 : -6;
  if (ident.length === 0) return statistik + bekannt + tempo - 4;
  if (farben === 0) return statistik - 14 + bekannt + tempo;
  if (ident.length === 1) return statistik - 5 + bekannt + tempo;
  return 13 * (farben - 1) + statistik + tempo + bekannt - (farben === 1 ? 8 : 0);
}

/**
 * Stellt die Länder zusammen.
 * kandidaten: [[land, verfuegbar]], beliebt(land) → 0 … 1
 * Liefert { laender: [[land, n]], standard: { W: n, … } }
 */
function waehleLaender({ anzahl, ident, zauber, kandidaten, beliebt, groesse, maxKopien }) {
  const bedarf = farbbedarf(zauber, ident);
  const gesamt = Object.values(bedarf).reduce((a, b) => a + b, 0) || 1;
  const minStandard = Math.round(anzahl * ([1, 0.62, 0.3, 0.2, 0.12, 0.1][ident.length] ?? 0.1));
  const maxFarblos = ident.length === 0 ? anzahl : Math.round([0, 6, 4, 3, 2, 1][ident.length] * (groesse / 100));
  let maxGetappt = Math.round(anzahl * 0.27);
  let farblos = maxFarblos;

  const liste = kandidaten
    .filter(([l]) => istLand(l) && !istStandardland(l))
    .map(([l, n]) => {
      const farben = landFarben(l, ident);
      // Länder in den wirklich gebrauchten Farben sind mehr wert.
      const nutzen = ident.length > 1 && farben ? 8 * ([...farben].reduce((s, f) => s + bedarf[f] / gesamt, 0) - farben.length / ident.length) : 0;
      return { l, n: Math.min(n, maxKopien(l)), farben, w: landWert(l, ident, beliebt(l)) + nutzen };
    })
    .filter((x) => x.w > 0)
    .sort((a, b) => b.w - a.w);

  const laender = [];
  let rest = anzahl - minStandard;
  for (const { l, n, farben, w } of liste) {
    let nimm = Math.min(n, rest);
    if (!farben && ident.length) nimm = Math.min(nimm, farblos);
    if (getappt(l) === 2) nimm = Math.min(nimm, maxGetappt);
    if (nimm <= 0) continue;
    laender.push([l, nimm, w]);
    rest -= nimm;
    if (!farben) farblos -= nimm;
    if (getappt(l) === 2) maxGetappt -= nimm;
    if (!rest) break;
  }

  const quellen = Object.fromEntries([...ident].map((f) => [f, 0]));
  for (const [l, n] of laender) for (const f of landFarben(l, ident)) quellen[f] += n;
  const standard = {};
  // Gedämpfter Bedarf: auch eine Nebenfarbe braucht genug Quellen, um ihre Karten rechtzeitig zu wirken.
  const druck = (f) => bedarf[f] ** 0.72;
  const offen = anzahl - laender.reduce((s, [, n]) => s + n, 0);
  for (let i = 0; i < offen; i++) {
    // Immer die Farbe nachlegen, bei der Bedarf und Quellen am weitesten auseinanderliegen.
    const f = ident.length ? [...ident].sort((a, b) => druck(b) / (quellen[b] + 1) - druck(a) / (quellen[a] + 1))[0] : 'C';
    standard[f] = (standard[f] ?? 0) + 1;
    if (f in quellen) quellen[f]++;
  }
  return { laender, standard, quellen };
}

// Karsten-Richtwerte: nötige Farbquellen, um eine Karte rechtzeitig wirken zu können.
// Zeile = Anzahl gleicher Farbsymbole, Spalte = Manawert 1 … 6.
const QUELLEN_60 = { 1: [14, 13, 12, 10, 9, 9], 2: [0, 21, 18, 16, 15, 14], 3: [0, 0, 23, 21, 19, 18] };
const QUELLEN_100 = { 1: [19, 19, 18, 16, 15, 14], 2: [0, 30, 28, 26, 23, 22], 3: [0, 0, 36, 33, 30, 28] };

/** Wie viele Quellen der Farbe f braucht ein Deck, um die Karte rechtzeitig zu wirken? 0 = keine */
function noetigeQuellen(k, f, groesse) {
  const pips = Math.min(3, farbsymbole(k.kosten).filter((s) => s === f).length);
  if (!pips) return 0;
  const gross = groesse >= 90;
  return (gross ? QUELLEN_100 : QUELLEN_60)[pips][Math.min(6, Math.max(pips, k.mw || 1)) - 1] * (groesse / (gross ? 100 : 60));
}

/** Farbquellen eines Decks; Manasteine und Manakreaturen zählen als halbe Quelle. */
function zaehleQuellen(karten, ident) {
  const quellen = Object.fromEntries([...ident].map((f) => [f, 0]));
  for (const [k, n] of karten) {
    if (istLand(k)) for (const f of landFarben(k, ident)) quellen[f] += n;
    else if (k.rollen.includes('ramp')) for (const f of k.mana) if (f in quellen) quellen[f] += n / 2;
  }
  return quellen;
}

/** Punktabzug für Karten, deren Farbkosten die vorhandenen Quellen überfordern (z. B. {B}{B}{B} mit neun Sümpfen). */
function farbabzug(k, quellen, groesse) {
  let schwaechste = 1;
  for (const f of Object.keys(quellen)) {
    const noetig = noetigeQuellen(k, f, groesse);
    if (noetig) schwaechste = Math.min(schwaechste, quellen[f] / noetig);
  }
  return 70 * Math.max(0, 0.85 - schwaechste);
}

/** Richtwert je Farbe nach der anspruchsvollsten Karte, die mehr als ein Randfall ist. */
function quellenRichtwert(zauber, ident, groesse) {
  const ergebnis = {};
  for (const f of ident) {
    const noetig = [];
    for (const [k, n] of zauber) {
      const q = noetigeQuellen(k, f, groesse);
      if (q) for (let i = 0; i < n; i++) noetig.push(q);
    }
    noetig.sort((a, b) => a - b);
    // 80-%-Wert: einzelne Ausreißer sollen nicht die ganze Manabasis bestimmen.
    ergebnis[f] = noetig.length ? Math.round(noetig[Math.floor((noetig.length - 1) * 0.8)]) : 0;
  }
  return ergebnis;
}

module.exports = { FARBEN, STANDARDLAND, farbsymbole, bezahlbar, landFarben, getappt, landzahl, landWert, waehleLaender, farbbedarf, quellenRichtwert, zaehleQuellen, farbabzug };
