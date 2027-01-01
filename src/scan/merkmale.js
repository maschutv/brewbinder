// Fingerabdruck eines Kartenbildes: 32×44 Farbzellen → 184 Zahlen, die grob beschreiben, wo es hell, dunkel und farbig ist.
// Schrift ist dafür zu fein, deshalb passen deutsche Karten zum englischen Bild.

const ZB = 32;
const ZH = 44;
const HELL = [11, 14]; // so viele Schwingungen der Helligkeit je Richtung
const FARBE = [5, 6];

const tafel = (n, m) => Array.from({ length: m }, (_, u) => Float32Array.from({ length: n }, (_, x) => Math.cos(((2 * x + 1) * u * Math.PI) / (2 * n))));
const TX = tafel(ZB, Math.max(HELL[0], FARBE[0]));
const TY = tafel(ZH, Math.max(HELL[1], FARBE[1]));
// Bei der Helligkeit fehlen Mittelwert und Verlauf quer übers Bild: Das ist Beleuchtung, nicht Karte.
const PLAN = [
  ...Array.from({ length: HELL[0] * HELL[1] }, (_, i) => [0, i % HELL[0], Math.floor(i / HELL[0])]).filter(([, u, v]) => u + v > 1 && u / HELL[0] + v / HELL[1] < 1.45),
  ...[1, 2].flatMap((k) => Array.from({ length: FARBE[0] * FARBE[1] }, (_, i) => [k, i % FARBE[0], Math.floor(i / FARBE[0])]).filter(([, u, v]) => u + v > 0)),
];
const LAENGE = PLAN.length;

/** zellen: drei Ebenen (Rot, Grün, Blau) mit je ZB×ZH Werten */
function rohmerkmale([r, g, b]) {
  const n = ZB * ZH;
  const y = new Float32Array(n);
  const cb = new Float32Array(n);
  const cr = new Float32Array(n);
  let sr = 0;
  let sg = 0;
  let sb = 0;
  for (let i = 0; i < n; i++) {
    sr += r[i];
    sg += g[i];
    sb += b[i];
  }
  // Farbstich der Lampe halb herausrechnen; ganz wäre falsch, weil rote Karten wirklich rot sind.
  const grau = (sr + sg + sb) / 3;
  const [fr, fg, fb] = [sr, sg, sb].map((s) => Math.sqrt(grau / (s || 1)));
  let summe = 0;
  for (let i = 0; i < n; i++) {
    const rr = r[i] * fr;
    const gg = g[i] * fg;
    const bb = b[i] * fb;
    y[i] = Math.sqrt(Math.max(0, 0.3 * rr + 0.59 * gg + 0.11 * bb));
    const hell = 0.3 * rr + 0.59 * gg + 0.11 * bb + 24;
    cb[i] = (bb - gg) / hell;
    cr[i] = (rr - gg) / hell;
    summe += y[i];
  }
  const mittel = summe / n;
  let streu = 0;
  for (let i = 0; i < n; i++) streu += (y[i] - mittel) ** 2;
  streu = Math.sqrt(streu / n) || 1;
  for (let i = 0; i < n; i++) y[i] = (y[i] - mittel) / streu;

  const ebenen = [y, cb, cr];
  const zwischen = ebenen.map((e, k) => {
    const mu = k ? FARBE[0] : HELL[0];
    const z = new Float32Array(mu * ZH);
    for (let v = 0; v < ZH; v++) for (let u = 0; u < mu; u++) {
      let s = 0;
      const t = TX[u];
      for (let x = 0, p = v * ZB; x < ZB; x++, p++) s += e[p] * t[x];
      z[v * mu + u] = s;
    }
    return z;
  });
  const aus = new Float32Array(LAENGE);
  PLAN.forEach(([k, u, v], i) => {
    const mu = k ? FARBE[0] : HELL[0];
    const z = zwischen[k];
    const t = TY[v];
    let s = 0;
    for (let q = 0; q < ZH; q++) s += z[q * mu + u] * t[q];
    aus[i] = s;
  });
  return aus;
}

/** Gemeinsames aller Karten (Rahmen, Textfeld) abziehen, Streuung angleichen, auf Länge 1 bringen. */
function gleicheAn(roh, mittel, streuung) {
  const aus = new Float32Array(LAENGE);
  let q = 0;
  for (let i = 0; i < LAENGE; i++) {
    aus[i] = Math.max(-3, Math.min(3, (roh[i] - mittel[i]) / streuung[i]));
    q += aus[i] * aus[i];
  }
  q = Math.sqrt(q) || 1;
  for (let i = 0; i < LAENGE; i++) aus[i] /= q;
  return aus;
}

module.exports = { ZB, ZH, LAENGE, rohmerkmale, gleicheAn };
