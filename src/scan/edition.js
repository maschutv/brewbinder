// Dieselbe Karte mit demselben Artwork gibt es oft in mehreren Editionen. Verglichen werden deshalb nur die Stellen,
// an denen sich diese Ausgaben voneinander unterscheiden: Setsymbol, Nummernzeile, Rahmen.

const { entzerre, perspektive } = require('./kartenrand.js');

const B = 488;
const H = 680;
const FELD = 20; // Kantenlänge eines verglichenen Ausschnitts
const FELDER = 40;
/** Das Textfeld bleibt außen vor: Auf deutschen Karten steht dort etwas anderes als auf dem englischen Vergleichsbild. */
const imTextfeld = (x, y) => y > H * 0.615 && y < H * 0.9 && x > B * 0.05 && x < B * 0.9;
const SPIEL = 2; // So weit darf ein Ausschnitt nach dem Ausrichten noch verrutscht sein.

/** Helligkeit als B×H-Feld aus drei Farbebenen */
const grau = ([r, g, b]) => Float32Array.from(r, (w, i) => 0.3 * w + 0.59 * g[i] + 0.11 * b[i]);

/** Werte eines Ausschnitts ohne Mittelwert, auf Länge 1; dazu, wie viel Zeichnung darin steckt */
function ausschnitt(bild, x0, y0, feld = FELD, schritt = 1) {
  const aus = new Float32Array((feld / schritt) ** 2);
  let s = 0;
  for (let y = 0, i = 0; y < feld; y += schritt) for (let x = 0, p = (y0 + y) * B + x0; x < feld; x += schritt, p += schritt, i++) s += aus[i] = bild[p];
  s /= aus.length;
  let q = 0;
  for (let i = 0; i < aus.length; i++) q += (aus[i] -= s) * aus[i];
  q = Math.sqrt(q);
  for (let i = 0; i < aus.length; i++) aus[i] /= q || 1;
  return { werte: aus, kraft: q / Math.sqrt(aus.length) };
}

/**
 * Vergleicht ein Muster mit der Stelle x0, y0 eines Bildes, ohne Zwischenspeicher, weil das hunderttausendfach läuft.
 * Danach stehen in GEMESSEN: Gleichklang (−1 bis 1) und Kraft der Stelle. Das Muster ist mittelwertfrei, also muss es das Bild nicht sein.
 */
const GEMESSEN = new Float64Array(2);
function miss(bild, x0, y0, werte, feld = FELD, schritt = 1) {
  let s = 0;
  let q = 0;
  let k = 0;
  let i = 0;
  for (let y = 0; y < feld; y += schritt) for (let p = (y0 + y) * B + x0, ende = p + feld; p < ende; p += schritt) {
    const w = bild[p];
    s += w;
    q += w * w;
    k += w * werte[i++];
  }
  const streu = Math.max(0, q - (s * s) / i);
  GEMESSEN[0] = streu > 1 ? k / Math.sqrt(streu) : 0;
  GEMESSEN[1] = Math.sqrt(streu / i);
}

/** Löst ein lineares Gleichungssystem (Gauß mit Zeilentausch); m ist n × (n + 1). */
function loese(m) {
  const n = m.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let j = i + 1; j < n; j++) if (Math.abs(m[j][i]) > Math.abs(m[p][i])) p = j;
    [m[i], m[p]] = [m[p], m[i]];
    if (Math.abs(m[i][i]) < 1e-9) return null;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const f = m[j][i] / m[i][i];
      for (let k = i; k <= n; k++) m[j][k] -= f * m[i][k];
    }
  }
  return m.map((z, i) => z[n] / z[i]);
}

/** Perspektive, die die Punkte (u, v) möglichst gut auf (x, y) abbildet: kleinste Quadrate */
function passeEin(paare) {
  const m = Array.from({ length: 8 }, () => new Float64Array(9));
  for (const { u, v, x, y } of paare) for (const zeile of [[u, v, 1, 0, 0, 0, -u * x, -v * x, x], [0, 0, 0, u, v, 1, -u * y, -v * y, y]]) {
    for (let i = 0; i < 8; i++) for (let j = 0; j < 9; j++) m[i][j] += zeile[i] * zeile[j];
  }
  return loese(m);
}
const bilde = (a, u, v) => {
  const w = a[6] * u + a[7] * v + 1;
  return [(a[0] * u + a[1] * v + a[2]) / w, (a[3] * u + a[4] * v + a[5]) / w];
};

/**
 * Legt den Scan genau über ein Vergleichsbild: Viele kleine Ausschnitte suchen ihre Entsprechung, daraus ergibt sich die
 * Lage der ganzen Karte. fein: Die Ecken stimmen schon fast. Liefert { scan, ecken } oder null, wenn zu wenig zusammenpasst (dann ist das Bild zu unscharf).
 */
function richteAus(voll, ecken, vergleich, fein = false) {
  const FELD_A = 40;
  let scan = grau(entzerre(voll, ecken, B, H, 1));
  for (const [weite, schritt] of fein ? [[5, 1]] : [[16, 4], [5, 1]]) {
    const paare = [];
    for (let y = 24; y + FELD_A < H - 24; y += 52) for (let x = 24; x + FELD_A < B - 24; x += 50) {
      const muster = ausschnitt(vergleich, x, y, FELD_A, 2);
      if (muster.kraft < 9) continue;
      let beste = { wert: 0 };
      const probiere = (dx, dy) => {
        if (x + dx < 0 || y + dy < 0 || x + dx + FELD_A > B || y + dy + FELD_A > H) return;
        miss(scan, x + dx, y + dy, muster.werte, FELD_A, 2);
        const [wert] = GEMESSEN;
        if (wert > beste.wert) beste = { wert, dx, dy };
      };
      for (let dy = -weite; dy <= weite; dy += schritt) for (let dx = -weite; dx <= weite; dx += schritt) probiere(dx, dy);
      if (schritt > 1) for (const s of [2, 1]) {
        const { dx: mx, dy: my } = beste;
        if (mx !== undefined) for (let dy = -s; dy <= s; dy += s) for (let dx = -s; dx <= s; dx += s) probiere(mx + dx, my + dy);
      }
      if (beste.wert > 0.55) paare.push({ u: (x + FELD_A / 2) / B, v: (y + FELD_A / 2) / H, x: (x + beste.dx + FELD_A / 2) / B, y: (y + beste.dy + FELD_A / 2) / H });
    }
    // Ausreißer fliegen raus: Textstellen einer anderen Sprache passen zufällig irgendwohin.
    let gut = paare;
    let a = null;
    for (let runde = 0; runde < 6; runde++) {
      if (gut.length < 10) return null;
      a = passeEin(gut);
      if (!a) return null;
      const fehler = (p) => Math.hypot(...bilde(a, p.u, p.v).map((w, i) => (w - (i ? p.y : p.x)) * (i ? H : B)));
      const mitte = gut.map(fehler).sort((x, y) => x - y)[gut.length >> 1];
      gut = paare.filter((p) => fehler(p) <= Math.max(1.5, mitte * 2.5));
    }
    const alt = perspektive(ecken);
    ecken = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => bilde(alt, ...bilde(a, u, v)));
    scan = grau(entzerre(voll, ecken, B, H, 1));
  }
  return { scan, ecken };
}

/** Wie gut ein Ausschnitt des Scans zu dem eines Vergleichsbildes passt; auch „hier ist nichts gedruckt“ zählt als Treffer. */
function treffer(scan, x0, y0, muster, ausgleich) {
  let beste = 0;
  const n = muster.werte.length;
  const t = muster.kraft * Math.sqrt(n);
  for (let dy = -SPIEL; dy <= SPIEL; dy++) for (let dx = -SPIEL; dx <= SPIEL; dx++) {
    const x = x0 + dx;
    const y = y0 + dy;
    if (x < 0 || y < 0 || x + FELD > B || y + FELD > H) continue;
    miss(scan, x, y, muster.werte);
    const l = GEMESSEN[1] * Math.sqrt(n) * ausgleich;
    beste = Math.max(beste, (2 * GEMESSEN[0] * l * t + 36 * n) / (l * l + t * t + 36 * n));
  }
  return beste;
}

/** Die Stellen, an denen sich zwei Vergleichsbilder unterscheiden, die deutlichsten zuerst. taugt(x, y): welche Stellen überhaupt zählen */
function unterschiede(a, b, taugt = (x, y) => !imTextfeld(x, y), anzahl = FELDER) {
  const felder = [];
  for (let y = 4; y + FELD < H - 4; y += FELD) for (let x = 4; x + FELD < B - 4; x += FELD) {
    if (!taugt(x + FELD / 2, y + FELD / 2)) continue;
    const ma = ausschnitt(a, x, y);
    const mb = ausschnitt(b, x, y);
    const kraft = Math.max(ma.kraft, mb.kraft);
    if (kraft < 10) continue;
    const gewicht = (1 - treffer(a, x, y, mb, 1)) * Math.min(1, kraft / 30); // Leicht verrutscht gescannt ist kein Unterschied.
    if (gewicht > 0.08) felder.push({ x, y, ma, mb, gewicht });
  }
  return felder.sort((u, v) => v.gewicht - u.gewicht).slice(0, anzahl);
}

/** Um wie viel kräftiger das Vergleichsbild gezeichnet ist als der Scan */
function kontrast(scan, bild) {
  const v = [];
  for (let y = 80; y < 340; y += 40) for (let x = 50; x < 420; x += 40) {
    const s = ausschnitt(scan, x, y).kraft;
    const t = ausschnitt(bild, x, y).kraft;
    if (t > 8 && s > 1) v.push(t / s);
  }
  return v.sort((x, y) => x - y)[v.length >> 1] ?? 1;
}

/**
 * voll: Kamerabild als Farbebenen; ecken: Lage der Karte darin; ausgaben: [{ id, bild }], die wahrscheinlichste zuerst,
 * bild: Helligkeit in B×H. Liefert { id, abstand } der passendsten Ausgabe. abstand sagt, wie klar sie vor der
 * nächstbesten liegt. null: zu unscharf für einen Vergleich.
 */
function waehleAusgabe(voll, ecken, ausgaben) {
  const grob = richteAus(voll, ecken, ausgaben[0].bild);
  if (!grob) return null;
  if (ausgaben.length < 2) return { id: ausgaben[0].id, abstand: 1 };
  const teilnehmer = ausgaben.map((a) => {
    const { scan } = richteAus(voll, grob.ecken, a.bild, true) ?? grob;
    return { ...a, scan, ausgleich: kontrast(scan, a.bild) };
  });
  /** Über 0: a passt besser als b. */
  const duell = (a, b) => {
    let summe = 0;
    let gewicht = 0;
    for (const f of unterschiede(a.bild, b.bild)) {
      const wa = treffer(a.scan, f.x, f.y, f.ma, a.ausgleich);
      const wb = treffer(b.scan, f.x, f.y, f.mb, b.ausgleich);
      // Passt keine von beiden, ist die Stelle verdeckt, spiegelt oder zeigt Text in einer anderen Sprache.
      const g = f.gewicht * Math.max(0, Math.max(wa, wb) - 0.35);
      summe += g * (wa - wb);
      gewicht += g;
    }
    return gewicht ? summe / gewicht : 0;
  };
  let [erster] = teilnehmer;
  for (const t of teilnehmer.slice(1)) if (duell(erster, t) < 0) erster = t;
  const abstand = Math.min(...teilnehmer.filter((t) => t !== erster).map((t) => duell(erster, t)));
  return { id: erster.id, abstand };
}

module.exports = { waehleAusgabe, unterschiede, treffer, ausschnitt, kontrast, FELD, richteAus, grau, B, H };
