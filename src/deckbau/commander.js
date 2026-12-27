// Bauplan für Formate mit Kommandeur: was braucht dieses Deck, und was ist jede Karte darin wert?

const { format, legalitaet } = require('../kern/formate.js');
const { tr } = require('../kern/sprache.js');
const { lerneProfil, profilAusText } = require('./profil.js');
const { istLand } = require('./rollen.js');

/** Offizielle Commander-Brackets, übersetzt in Bauregeln. */
const STUFEN = {
  2: { name: 'Core', gameChanger: 0, extraZuege: 0, zweierKombos: false },
  3: { name: 'Upgraded', gameChanger: 3, extraZuege: 2, zweierKombos: true },
  4: { name: 'Optimized', gameChanger: Infinity, extraZuege: Infinity, zweierKombos: true },
};

// Zielwerte für ein 100-Karten-Deck: [Anzahl, Gewicht]
const ZIELE = {
  2: { ramp: [10, 26], karten: [10, 24], removal: [7, 22], sweeper: [3, 20], konter: [2, 8], schutz: [3, 12], tutor: [1, 5], rekursion: [3, 8], sieg: [4, 10] },
  3: { ramp: [11, 28], karten: [12, 26], removal: [8, 23], sweeper: [3, 20], konter: [3, 12], schutz: [4, 13], tutor: [3, 11], rekursion: [3, 8], sieg: [4, 10] },
  4: { ramp: [13, 30], karten: [13, 27], removal: [8, 23], sweeper: [2, 16], konter: [5, 18], schutz: [5, 15], tutor: [6, 20], rekursion: [3, 8], sieg: [3, 8] },
};
const KURVE = { 2: [9, 15, 14, 11, 7, 4, 3], 3: [11, 18, 14, 9, 6, 3, 2], 4: [16, 20, 12, 7, 4, 2, 1] };

const grenze = (x) => Math.max(0, Math.min(1, x));
/** Allgemeine Beliebtheit: Rang 30 → 1, Rang 25.000 → 0 */
const guete = (k) => (k.rang === null ? 0.12 : grenze(1 - Math.log10(Math.max(k.rang, 30) / 30) / 2.92));

/** Bracket, nach dem ein vorhandenes Deck beurteilt wird: Was schon drin ist, gilt als gewollt. */
function stufeVon(karten) {
  const zahl = (passt) => karten.filter(passt).length;
  const s = STUFEN[3];
  return zahl((k) => k.gc) > s.gameChanger || zahl((k) => k.tags.includes('extra-turn')) > s.extraZuege || zahl((k) => k.tags.includes('mass-land-denial')) ? 4 : 3;
}

/** Gehört zu den 500 meistgespielten Commander-Karten. */
const istStaple = (k) => k.rang !== null && k.rang <= 500;

/**
 * Ergibt ein Tausch für einen Spieler Sinn? Die Gesamtwertung allein reicht dafür nicht: Sie würde eine starke Karte
 * auch dann opfern, wenn nur Kurve oder Rollenverteilung etwas glatter werden.
 */
const sinnvollerTausch = (kontext) => (raus, rein) => {
  if (raus.gc && !rein.gc) return false;
  if (kontext.plan.wert(rein) <= kontext.plan.wert(raus)) return false;
  // Staples weichen nur Karten, die gerade mit diesem Commander auffällig oft gespielt werden.
  return !istStaple(raus) || kontext.synergie(rein) >= 0.2;
};

function planCommander({ bank, formatId, kommandeure, statistik, themenStatistik, stufe }) {
  const f = format(formatId);
  const s = STUFEN[stufe];
  const ident = 'WUBRG'.split('').filter((c) => kommandeure.some((k) => k.ident.includes(c))).join('');
  const ids = new Set(kommandeure.map((k) => k.id));
  const passt = (k) => !ids.has(k.id) && [...k.ident].every((c) => ident.includes(c)) && legalitaet(k, formatId) !== 'nein' && (!f.maxMw || k.mw <= f.maxMw);
  // Pauper Commander: „restricted“ erlaubt eine Karte nur als Kommandeur.
  const erlaubt = f.kommandeur === 'pauper' ? (k) => passt(k) && legalitaet(k, formatId) === 'ja' : passt;
  const gesperrt = (k) => (stufe < 4 && k.tags.includes('mass-land-denial')) || (s.gameChanger === 0 && k.gc);

  const vergleich = bank.karten.filter((k) => k.papier && !istLand(k) && k.rang !== null && k.rang < 14000 && erlaubt(k));
  const haupt = themenStatistik ?? statistik;
  const profil = haupt
    ? lerneProfil([...haupt.karten].map(([id, e]) => [bank.karte(id), Math.max(0, e.synergie) + 0.15 * e.anteil]), vergleich)
    : profilAusText(kommandeure, vergleich);

  const eintrag = (k) => {
    const thema = themenStatistik?.karten.get(k.id);
    const allgemein = statistik?.karten.get(k.id);
    if (thema) return { ...thema, faktor: 1 };
    return allgemein ? { ...allgemein, faktor: themenStatistik ? 0.6 : 1 } : null;
  };
  const wert = (k) => {
    const e = eintrag(k);
    const edh = e ? grenze(0.62 * Math.sqrt(e.anteil) + 0.9 * Math.max(0, e.synergie) + 0.12) * e.faktor : 0;
    const anteile = haupt ? [0.27, 0.43, 0.3] : [0.5, 0, 0.5];
    // Ab drei Farben ist Mana in mehreren Farben (oder die freie Landsuche) deutlich mehr wert als farbloses.
    const farben = ident.length > 2 && k.rollen.includes('ramp') ? (k.tags.includes('land-ramp') ? ident.length : [...k.mana].filter((c) => ident.includes(c)).length) : 0;
    return 100 * (anteile[0] * guete(k) + anteile[1] * edh + anteile[2] * profil.passung(k)) + 4 * Math.max(0, farben - 1);
  };

  const faktor = (f.groesse - 1) / 99;
  const ziele = Object.fromEntries(Object.entries(ZIELE[stufe]).map(([r, [n, g]]) => [r, [Math.max(1, n * faktor), g]]));
  if (!ident.includes('U')) delete ziele.konter;
  const kurve = Object.fromEntries(KURVE[stufe].map((n, i) => [i + 1, Math.max(1, n * faktor)]));
  if (f.maxMw) for (let i = f.maxMw + 1; i <= 7; i++) kurve[i] = 1;

  return {
    art: 'commander',
    statistik: Boolean(haupt),
    ident,
    erlaubt: (k) => erlaubt(k) && !gesperrt(k),
    profil,
    plan: {
      wert,
      wunsch: () => 1,
      ziele,
      kurve,
      kreaturen: Math.max(8, haupt?.typen.creature || 28) * faktor,
      begrenzt: [
        { passt: (k) => k.gc, max: s.gameChanger },
        { passt: (k) => k.tags.includes('extra-turn'), max: s.extraZuege },
      ],
    },
    beliebt: (k) => {
      const e = eintrag(k);
      return e ? e.anteil * e.faktor : 0;
    },
    synergie: (k) => eintrag(k)?.synergie ?? 0,
    /** Wird die Karte wirklich gespielt, mit diesem Commander oder allgemein? */
    bewaehrt: (k) => (eintrag(k)?.anteil ?? 0) >= 0.03 || (k.rang !== null && k.rang <= (haupt ? 1500 : 5000)),
    grund: (k) => {
      const e = eintrag(k);
      const teile = [];
      if (e) teile.push(tr`in ${Math.max(1, Math.round(e.anteil * 100))} % der ${themenStatistik?.karten.has(k.id) ? tr('Themen-') : ''}Decks${e.synergie >= 0.1 ? tr`, Synergie +${Math.round(e.synergie * 100)} %` : ''}`);
      const g = [...new Set(profil.gruende(k, 3))].slice(0, 2);
      if (g.length) teile.push(tr`passt zu ${g.join(', ')}`);
      if (!e && k.rang && k.rang < 1500) teile.push(tr('Commander-Staple'));
      return teile.join(' · ');
    },
    // Landzahl echter Decks mit diesem Kommandeur; wird mit der Formel für die eigene Kurve gemittelt.
    landBasis: haupt?.typen.land >= 25 ? { zahl: haupt.typen.land * faktor, anteil: 0.5 } : null,
  };
}

module.exports = { planCommander, stufeVon, sinnvollerTausch, istStaple, STUFEN, guete };
