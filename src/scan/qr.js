// QR-Code für kurze Texte: Byte-Modus, Fehlerkorrektur M, Version 1 bis 6 (bis 106 Zeichen).

const VERSIONEN = [null, [16, 10, 1], [28, 16, 1], [44, 26, 1], [32, 18, 2], [43, 24, 2], [27, 16, 4]]; // Datenbytes je Block, Korrekturbytes je Block, Blöcke

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = EXP[i + 255] = x;
  LOG[x] = i;
  x = (x << 1) ^ (x & 128 ? 0x11d : 0);
}
const mal = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** Korrekturbytes nach Reed-Solomon */
function korrektur(daten, n) {
  let teiler = [1];
  for (let i = 0; i < n; i++) {
    const neu = new Array(teiler.length + 1).fill(0);
    teiler.forEach((t, j) => {
      neu[j] ^= t;
      neu[j + 1] ^= mal(t, EXP[i]);
    });
    teiler = neu;
  }
  const rest = [...daten, ...new Array(n).fill(0)];
  for (let i = 0; i < daten.length; i++) {
    const f = rest[i];
    if (f) teiler.forEach((t, j) => (rest[i + j] ^= mal(t, f)));
  }
  return rest.slice(daten.length);
}

const MASKEN = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** Strafpunkte nach Norm: Je ruhiger das Muster, desto schlechter liest es eine Kamera. */
function strafe(m) {
  const n = m.length;
  let p = 0;
  let dunkel = 0;
  for (const zeilen of [m, m[0].map((_, x) => m.map((z) => z[x]))]) for (const z of zeilen) {
    let lauf = 1;
    for (let i = 1; i <= n; i++) {
      if (i < n && z[i] === z[i - 1]) lauf++;
      else {
        if (lauf >= 5) p += lauf - 2;
        lauf = 1;
      }
    }
    const s = z.map(Number).join('');
    for (const muster of ['00001011101', '10111010000']) for (let i = s.indexOf(muster); i >= 0; i = s.indexOf(muster, i + 1)) p += 40;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (m[y][x]) dunkel++;
    if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) p += 3;
  }
  return p + Math.floor(Math.abs((dunkel * 20) / (n * n) - 10)) * 10;
}

/** Liefert den Code als Zeilen aus true (dunkel) und false. */
function qr(text) {
  const bytes = Buffer.from(text);
  const v = VERSIONEN.findIndex((x) => x && x[0] * x[2] >= bytes.length + 2);
  if (v < 0) throw new Error('Text zu lang');
  const [jeBlock, zusatz, bloecke] = VERSIONEN[v];
  const platz = jeBlock * bloecke;
  let bits = `0100${bytes.length.toString(2).padStart(8, '0')}${[...bytes].map((b) => b.toString(2).padStart(8, '0')).join('')}0000`;
  bits = bits.slice(0, platz * 8);
  const daten = bits.match(/.{1,8}/g).map((b) => parseInt(b.padEnd(8, '0'), 2));
  for (let i = 0; daten.length < platz; i++) daten.push(i % 2 ? 0x11 : 0xec);
  const teile = Array.from({ length: bloecke }, (_, i) => daten.slice(i * jeBlock, (i + 1) * jeBlock));
  const korr = teile.map((t) => korrektur(t, zusatz));
  const folge = [...Array.from({ length: jeBlock }, (_, i) => teile.map((t) => t[i])), ...Array.from({ length: zusatz }, (_, i) => korr.map((t) => t[i]))].flat();
  const strom = folge.flatMap((b) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => Boolean((b >> i) & 1)));

  const n = 17 + 4 * v;
  const feld = Array.from({ length: n }, () => new Array(n).fill(null));
  const ecke = (x0, y0) => {
    for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) {
      if (feld[y0 + y]?.[x0 + x] === undefined) continue;
      const r = Math.max(Math.abs(x - 3), Math.abs(y - 3));
      feld[y0 + y][x0 + x] = r !== 2 && r < 4;
    }
  };
  ecke(0, 0);
  ecke(n - 7, 0);
  ecke(0, n - 7);
  if (v > 1) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) feld[n - 7 + y][n - 7 + x] = Math.max(Math.abs(x), Math.abs(y)) !== 1;
  for (let i = 8; i < n - 8; i++) feld[6][i] = feld[i][6] = i % 2 === 0;
  const formatPlatz = [];
  for (let i = 0; i < 15; i++) {
    const a = i < 6 ? [8, i] : i < 8 ? [8, i + 1] : i === 8 ? [7, 8] : [14 - i, 8];
    const b = i < 8 ? [n - 1 - i, 8] : [8, n - 15 + i];
    formatPlatz.push([a, b]);
    for (const [x, y] of [a, b]) feld[y][x] = false;
  }
  feld[n - 8][8] = true;
  const frei = feld.map((z) => z.map((w) => w === null));
  let nr = 0;
  for (let rechts = n - 1, hoch = true; rechts > 0; rechts -= 2, hoch = !hoch) {
    if (rechts === 6) rechts--;
    for (let i = 0; i < n; i++) for (const x of [rechts, rechts - 1]) {
      const y = hoch ? n - 1 - i : i;
      if (frei[y][x]) feld[y][x] = strom[nr++] ?? false;
    }
  }
  const fertig = MASKEN.map((maske, m) => {
    const k = feld.map((z, y) => z.map((w, x) => (frei[y][x] ? w !== maske(x, y) : w)));
    let rest = m << 10; // Fehlerkorrektur M hat die Kennung 00.
    for (let i = 14; i >= 10; i--) if ((rest >> i) & 1) rest ^= 0x537 << (i - 10);
    const format = ((m << 10) | rest) ^ 0x5412;
    formatPlatz.forEach((orte, i) => {
      for (const [x, y] of orte) k[y][x] = Boolean((format >> i) & 1);
    });
    return k;
  });
  return fertig.sort((a, b) => strafe(a) - strafe(b))[0];
}

module.exports = { qr };
