// Spielt die ersten Züge eines Decks tausendfach durch (ohne Gegner) und misst, wie zuverlässig es läuft.

const { istLand } = require('./rollen.js');
const { farbsymbole, landFarben, getappt } = require('./manabasis.js');

const BIT = { W: 1, U: 2, B: 4, R: 8, G: 16 };
const bits = (farben) => [...farben].reduce((s, f) => s | (BIT[f] ?? 0), 0);

/** Kleiner, schneller Zufallsgenerator mit festem Startwert, damit gleiche Decks gleiche Ergebnisse liefern. */
function zufall(samen) {
  let a = samen >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Lassen sich die Farbsymbole mit den Quellen bezahlen? Jede Quelle zahlt höchstens ein Symbol. */
function farbenReichen(pips, quellen) {
  if (pips.length > quellen.length) return false;
  const belegt = new Array(quellen.length).fill(-1);
  const finde = (p, gesehen) => {
    for (let q = 0; q < quellen.length; q++) {
      if (!(quellen[q] & pips[p]) || gesehen[q]) continue;
      gesehen[q] = true;
      if (belegt[q] < 0 || finde(belegt[q], gesehen)) {
        belegt[q] = p;
        return true;
      }
    }
    return false;
  };
  return pips.every((_, p) => finde(p, []));
}

function vorbereiten(k, ident) {
  const pips = farbsymbole(k.kosten).filter((s) => s !== 'C').map(bits);
  if (istLand(k)) return { land: true, farben: bits(landFarben(k, ident)), tapped: getappt(k) === 2 };
  const ramp = k.rollen.includes('ramp') && k.mw <= 4;
  const holtLand = ramp && k.tags.some((t) => /^(land-ramp|extra-land|tutor-land-to-battlefield)$/.test(t));
  return { land: false, mw: k.mw, pips, ramp, farben: holtLand ? bits(ident) : bits([...k.mana].filter((f) => ident.includes(f))), sofort: ramp && /Artifact/.test(k.typ) && !/enters(?: the battlefield)? tapped/.test(k.text) };
}

/**
 * karten: [[karte, n]] ohne Kommandeur
 * Liefert Quoten (0 … 1) und Mittelwerte.
 */
function simuliere(karten, { ident, kommandeur = null, spiele = 2000, zuege = 7, freierMulligan = false } = {}) {
  const deck = karten.flatMap(([k, n]) => Array(n).fill(vorbereiten(k, ident)));
  if (deck.length < 20) return null;
  const chef = kommandeur && { ...vorbereiten(kommandeur, ident), land: false };
  const rnd = zufall(deck.length * 7919 + deck.filter((k) => k.land).length);
  const m = { haltbar: 0, vierQuellen: 0, farbe: 0, farbeFaelle: 0, flut: 0, duerre: 0, mana: 0, chefZug: 0, chefGespielt: 0 };

  const mische = () => {
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
  };
  const gut = (h) => {
    const l = h.filter((k) => k.land).length;
    return l >= 2 && l <= 5;
  };

  for (let s = 0; s < spiele; s++) {
    mische();
    let handgroesse = 7;
    if (gut(deck.slice(0, 7))) m.haltbar++;
    else {
      for (let v = 0; v < 2 && !gut(deck.slice(0, 7)); v++) {
        mische();
        if (!(freierMulligan && v === 0)) handgroesse--;
      }
    }
    const hand = deck.slice(0, 7);
    // Beim Londoner Mulligan die teuersten Nichtländer zurücklegen.
    while (hand.length > handgroesse) {
      const teuer = hand.reduce((b, k, i) => (!k.land && (b < 0 || k.mw > hand[b].mw) ? i : b), -1);
      hand.splice(Math.max(0, teuer), 1);
    }
    let oben = 7;
    const quellen = [];
    let laender = 0;
    let chefDa = false;
    for (let zug = 1; zug <= zuege; zug++) {
      if (zug > 1 || s % 2) hand.push(deck[oben++]);
      let neuGetappt = 0;
      const farbenDa = quellen.reduce((a, q) => a | q, 0);
      // Das Land legen, das die meisten neuen Farben bringt; getappte Länder bevorzugt früh.
      let wahl = -1;
      let beste = -1;
      hand.forEach((k, i) => {
        if (!k.land) return;
        let p = 1;
        for (let b = k.farben & ~farbenDa; b; b &= b - 1) p += 3;
        for (let b = k.farben; b; b &= b - 1) p += 0.5;
        p += k.tapped ? (zug <= 2 ? 1 : -2) : 0;
        if (p > beste) [wahl, beste] = [i, p];
      });
      if (wahl >= 0) {
        const [l] = hand.splice(wahl, 1);
        quellen.push(l.farben);
        laender++;
        if (l.tapped) neuGetappt = 1;
      }
      let frei = quellen.length - neuGetappt;
      const kannZahlen = (k) => k.mw <= frei && farbenReichen(k.pips, quellen);
      const spiele1 = (i) => {
        const [k] = hand.splice(i, 1);
        frei -= k.mw;
        m.mana += k.mw;
        if (k.ramp) {
          quellen.push(k.farben);
          if (k.sofort) frei++;
        }
      };
      if (zug <= 5) {
        for (let i = hand.length - 1; i >= 0; i--) if (!hand[i].land && hand[i].ramp && kannZahlen(hand[i])) spiele1(i);
      }
      if (chef && !chefDa && kannZahlen(chef)) {
        chefDa = true;
        frei -= chef.mw;
        m.mana += chef.mw;
        m.chefZug += zug;
        m.chefGespielt++;
      }
      for (;;) {
        let i = -1;
        hand.forEach((k, j) => {
          if (!k.land && k.mw > 0 && kannZahlen(k) && (i < 0 || k.mw > hand[i].mw)) i = j;
        });
        if (i < 0) break;
        spiele1(i);
      }
      if (zug === 4) {
        if (quellen.length >= 4) m.vierQuellen++;
        if (laender <= 2) m.duerre++;
        // Wie viele der bezahlbar teuren Handkarten scheitern nur an der Farbe?
        for (const k of hand) if (!k.land && k.mw <= quellen.length) {
          m.farbeFaelle++;
          if (!farbenReichen(k.pips, quellen)) m.farbe++;
        }
      }
    }
    if (laender + hand.filter((k) => k.land).length >= zuege + 2) m.flut++;
  }
  return {
    spiele,
    haltbar: m.haltbar / spiele,
    vierQuellen: m.vierQuellen / spiele,
    farbprobleme: m.farbeFaelle ? m.farbe / m.farbeFaelle : 0,
    duerre: m.duerre / spiele,
    flut: m.flut / spiele,
    manaGenutzt: m.mana / spiele,
    kommandeurZug: m.chefGespielt ? m.chefZug / m.chefGespielt : null,
    kommandeurQuote: chef ? m.chefGespielt / spiele : null,
  };
}

module.exports = { simuliere, farbenReichen, zufall };
