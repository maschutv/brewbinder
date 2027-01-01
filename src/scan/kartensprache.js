// Ist die Karte deutsch oder englisch? Die Karte ist schon erkannt, also genügt ein Vergleich mit den Bildern beider
// Drucke: Artwork und Rahmen sind gleich, verschieden sind nur Name, Typzeile und Regeltext.

const { richteAus, unterschiede, treffer, ausschnitt, kontrast, FELD, B, H } = require('./edition.js');

const STELLEN = 60;
const GANZ = [[0, 0], [1, 0], [1, 1], [0, 1]];
/** Rand und Fußzeile zählen nicht: Dort unterscheiden sich auch zwei Scans derselben Karte. */
const mitText = (x, y) => x > B * 0.06 && x < B * 0.94 && y > H * 0.04 && y < H * 0.91;

/**
 * voll: Kamerabild als Farbebenen; ecken: Lage der Karte; eines, anderes: Vergleichsbilder als Farbebenen { b, h, ebenen }
 * Liefert { abstand, passt }: wie viel besser das erste passt (−1 bis 1) und wie gut das bessere überhaupt passt; null, wenn das Bild zu unscharf ist.
 */
function vergleicheText(voll, ecken, eines, anderes) {
  const decken = (bild) => GANZ.map(([u, v]) => [u * bild.b, v * bild.h]);
  const a = eines.grau;
  const passend = richteAus(anderes, decken(anderes), a, true); // Beide Vergleichsbilder genau übereinander
  const grob = richteAus(voll, ecken, a);
  if (!grob) return null;
  const b = passend?.scan ?? anderes.grau;
  const scan = grob.scan;
  const ausgleich = kontrast(scan, a);
  let summe = 0;
  let gewicht = 0;
  let passtA = 0;
  let passtB = 0;
  let alle = 0;
  for (const f of unterschiede(a, b, mitText, STELLEN)) {
    const wa = treffer(scan, f.x, f.y, f.ma, ausgleich);
    const wb = treffer(scan, f.x, f.y, f.mb, ausgleich);
    const g = f.gewicht * Math.max(0, Math.max(wa, wb) - 0.35);
    summe += g * (wa - wb);
    gewicht += g;
    passtA += f.gewicht * wa;
    passtB += f.gewicht * wb;
    alle += f.gewicht;
  }
  return { abstand: gewicht ? summe / gewicht : 0, passt: alle ? Math.max(passtA, passtB) / alle : 0 };
}

/** Name, Typzeile und Regeltext der üblichen Rahmen */
const NUR_TEXT = [[0.08, 0.045, 0.6, 0.095], [0.08, 0.565, 0.7, 0.615], [0.09, 0.64, 0.9, 0.87]];

/** Wie gut der Text des Scans zu einem einzigen Vergleichsbild passt (0 bis 1); null, wenn das Bild zu unscharf ist. */
function passtText(voll, ecken, { grau }) {
  const grob = richteAus(voll, ecken, grau);
  if (!grob) return null;
  const ausgleich = kontrast(grob.scan, grau);
  const werte = [];
  for (const [x0, y0, x1, y1] of NUR_TEXT) for (let y = Math.round(y0 * H); y + FELD <= y1 * H + 4; y += FELD) for (let x = Math.round(x0 * B); x + FELD <= x1 * B; x += FELD) {
    const muster = ausschnitt(grau, x, y);
    if (muster.kraft > 22) werte.push(treffer(grob.scan, x, y, muster, ausgleich));
  }
  return werte.length < 8 ? null : werte.sort((a, b) => a - b)[werte.length >> 1];
}

const PASST = 0.4; // Darunter passt der Text zu keinem der beiden Bilder: eine andere Sprache oder verdeckt.
const MITTE = 0.375; // Trennt beim Vergleich mit nur einem Bild „passt“ von „passt nicht“.

/**
 * de: das deutsche Bild oder null; gibtEs: Diese Ausgabe ist auf Deutsch erschienen; textarm: Auf der Karte steht kaum Text (Basic Lands).
 * Liefert { sprache: 'de' | 'en' | null, abstand } oder null, wenn das Bild zu unscharf ist. abstand sagt, wie klar das Ergebnis ist.
 */
function bestimmeSprache(voll, ecken, en, de, { gibtEs = true, textarm = false } = {}) {
  if (de) {
    const r = vergleicheText(voll, ecken, en, de);
    if (!r) return null;
    return r.passt < PASST ? { sprache: null, abstand: 0 } : { sprache: r.abstand > 0 ? 'en' : 'de', abstand: Math.abs(r.abstand) };
  }
  const passt = passtText(voll, ecken, en);
  if (passt === null) return gibtEs ? null : { sprache: 'en', abstand: 0 };
  if (!gibtEs) return { sprache: 'en', abstand: Math.max(0, passt - MITTE) };
  if (textarm) return { sprache: null, abstand: 0 };
  return { sprache: passt > MITTE ? 'en' : 'de', abstand: Math.abs(passt - MITTE) };
}

module.exports = { bestimmeSprache };
