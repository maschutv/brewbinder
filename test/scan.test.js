// Karten mit dem Handy scannen: Erkennung, Ablauf, Verbindung.

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const { baueKatalog, liesKatalog } = require('../src/scan/katalog.js');
const { Erkennung } = require('../src/scan/erkennung.js');
const { perspektive } = require('../src/scan/kartenrand.js');
const { waehleAusgabe, B, H } = require('../src/scan/edition.js');
const { bestimmeSprache } = require('../src/scan/kartensprache.js');
const { Ablauf } = require('../src/scan/ablauf.js');
const { starteServer } = require('../src/scan/server.js');
const { erstelle, gueltig } = require('../src/scan/zertifikat.js');
const { qr } = require('../src/scan/qr.js');
const { zugangsdaten } = require('../src/scan/handyscan.js');

test('Die Adresse fürs Handy bleibt gleich, auch mit neuem Zertifikat', () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-'));
  const datei = path.join(ordner, 'handyscan.json');
  try {
    const erst = zugangsdaten(datei, ['127.0.0.1']);
    assert.match(erst.zugang, /^[\w-]{16}$/);
    const nochmal = zugangsdaten(datei, ['127.0.0.1']);
    assert.deepEqual([nochmal.zugang, nochmal.zertifikat.zertifikat], [erst.zugang, erst.zertifikat.zertifikat]);
    const anderesNetz = zugangsdaten(datei, ['10.0.0.7']);
    assert.equal(anderesNetz.zugang, erst.zugang);
    assert.notEqual(anderesNetz.zertifikat.zertifikat, erst.zertifikat.zertifikat);
    fs.writeFileSync(datei, 'kaputt');
    assert.notEqual(zugangsdaten(datei, ['127.0.0.1']).zugang, erst.zugang);
  } finally {
    fs.rmSync(ordner, { recursive: true });
  }
});

const zufall = (saat) => () => ((saat = (saat * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
/** Erfundene Karte: schwarzer Rand, Bild aus Farbflecken, helles Textfeld. farbe(u, v) → [r, g, b] mit u, v von 0 bis 1 */
function karte(saat) {
  const w = zufall(saat);
  const flecken = Array.from({ length: 14 }, () => [w(), w() * 0.55, 0.06 + w() * 0.16, w() * 255, w() * 255, w() * 255]);
  const rahmen = [80 + w() * 150, 80 + w() * 150, 80 + w() * 150];
  return (u, v) => {
    if (u < 0.045 || u > 0.955 || v < 0.035 || v > 0.965) return [18, 18, 20];
    if (v > 0.62 && u > 0.08 && u < 0.92 && v < 0.92) return [214, 208, 196];
    if (v > 0.58 || v < 0.1 || u < 0.08 || u > 0.92) return rahmen;
    let f = [120, 120, 120];
    for (const [x, y, r, ...c] of flecken) if ((u - x) ** 2 + (v - 0.05 - y) ** 2 < r * r) f = c;
    return f;
  };
}
const zellen = (k) => {
  const e = [0, 1, 2].map(() => new Float32Array(32 * 44));
  for (let y = 0; y < 44 * 4; y++) for (let x = 0; x < 32 * 4; x++) k((x + 0.5) / 128, (y + 0.5) / 176).forEach((w, i) => (e[i][(y >> 2) * 32 + (x >> 2)] += w / 16));
  return e;
};
/** Kamerabild: Karte in den angegebenen Ecken auf grauem Tisch, dunkler und mit Farbstich */
function foto(k, ecken) {
  const [breite, hoehe] = [360, 500];
  const daten = Buffer.alloc(breite * hoehe * 4, 255);
  const m = perspektive(ecken);
  const w = zufall(5);
  for (let y = 0; y < hoehe; y++) for (let x = 0; x < breite; x++) {
    // Umkehrung der Perspektive: 2×2-Gleichung
    const [a, b, c, d] = [m[0] - m[6] * x, m[1] - m[7] * x, m[3] - m[6] * y, m[4] - m[7] * y];
    const n = a * d - b * c;
    const u = (d * (x - m[2]) - b * (y - m[5])) / n;
    const v = (a * (y - m[5]) - c * (x - m[2])) / n;
    const f = k && u >= 0 && u <= 1 && v >= 0 && v <= 1 ? k(u, v) : [150, 146, 140];
    f.forEach((h, i) => (daten[(y * breite + x) * 4 + i] = Math.max(0, Math.min(255, h * [0.85, 0.8, 0.7][i] + w() * 8))));
  }
  return { breite, hoehe, daten };
}
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const SCHIEF = [[62, 60], [300, 48], [312, 420], [52, 412]];

test('Erkennt eine schräg liegende Karte unter vielen und meldet bei leerem Tisch nichts', () => {
  const karten = Array.from({ length: 80 }, (_, i) => karte(i * 77 + 3));
  const katalog = liesKatalog(baueKatalog(karten.map((_, i) => id(i)), (i) => zellen(karten[i])));
  assert.equal(katalog.anzahl, 80);
  const e = new Erkennung(katalog, (x) => x);
  for (const i of [4, 31, 66]) {
    const r = e.erkenne(foto(karten[i], SCHIEF));
    assert.equal(r.id, id(i));
    assert.ok(r.vorsprung > 0.2, `Vorsprung ${r.vorsprung}`);
    r.ecken.forEach((p, j) => assert.ok(Math.hypot(p[0] - SCHIEF[j][0], p[1] - SCHIEF[j][1]) < 14, `Ecke ${j}: ${p}`));
  }
  const fremd = e.erkenne(foto(karte(999999), SCHIEF));
  assert.ok(!fremd || fremd.vorsprung < 0.16);
  const leer = e.erkenne(foto(null, SCHIEF));
  assert.ok(!leer || leer.vorsprung < 0.09);
});

/** Vergleichsbild einer erfundenen Karte als Farbebenen samt Helligkeit */
function vergleichsbild(k) {
  const ebenen = [0, 1, 2].map(() => new Float32Array(B * H));
  for (let i = 0; i < B * H; i++) k(((i % B) + 0.5) / B, (Math.floor(i / B) + 0.5) / H).forEach((w, j) => (ebenen[j][i] = w));
  return { b: B, h: H, ebenen, grau: ebenen[0].map((r, i) => 0.3 * r + 0.59 * ebenen[1][i] + 0.11 * ebenen[2][i]) };
}
const LAGE = [[36, 40], [520, 36], [524, 716], [32, 712]];
/** Großes Kamerabild als Farbebenen. Der Rand wird in der Praxis nur ungefähr gefunden, deshalb weichen die Ecken etwas ab. */
function aufnahme(k) {
  const [breite, hoehe] = [560, 780];
  const m = perspektive(LAGE);
  const ebenen = [0, 1, 2].map(() => new Float32Array(breite * hoehe).fill(100));
  for (let y = 0; y < hoehe; y++) for (let x = 0; x < breite; x++) {
    const [a, b, c, d] = [m[0] - m[6] * x, m[1] - m[7] * x, m[3] - m[6] * y, m[4] - m[7] * y];
    const u = (d * (x - m[2]) - b * (y - m[5])) / (a * d - b * c);
    const v = (a * (y - m[5]) - c * (x - m[2])) / (a * d - b * c);
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1) k(u, v).forEach((w, j) => (ebenen[j][y * breite + x] = w * 0.8));
  }
  return [{ b: breite, h: hoehe, ebenen }, LAGE.map(([x, y], j) => [x + [4, -5, 3, -4][j], y + [3, 4, -5, 2][j]])];
}

test('Unterscheidet Ausgaben mit demselben Artwork am Setsymbol', () => {
  const grund = karte(12);
  const mit = (form) => (u, v) => {
    const [x, y] = [(u - 0.88) / 0.035, (v - 0.6) / 0.025];
    return Math.abs(x) < 1 && Math.abs(y) < 1 && form(x, y) ? [10, 10, 10] : grund(u, v);
  };
  const ausgaben = [(x, y) => x * x + y * y < 0.7, (x, y) => Math.abs(x) < 0.3 || Math.abs(y) < 0.3, (x, y) => x > y].map(mit);
  const bilder = ausgaben.map((k, i) => ({ id: id(i), bild: vergleichsbild(k).grau }));
  ausgaben.forEach((k, i) => {
    const r = waehleAusgabe(...aufnahme(k), bilder);
    assert.equal(r.id, id(i));
    assert.ok(r.abstand > 0.1, `Abstand ${r.abstand}`);
  });
});

test('Erkennt am Text, ob die Karte deutsch oder englisch ist', () => {
  const grund = karte(12);
  const ZEILEN = [0.05, 0.575, 0.65, 0.69, 0.73, 0.77, 0.81];
  /** Zeilen aus zufälligen Punkten an den Stellen von Name, Typzeile und Regeltext */
  const beschriftet = (saat) => {
    const w = zufall(saat);
    const punkte = Array.from({ length: 7 * 3 * 60 }, () => w() < 0.5);
    return (u, v) => {
      const zeile = ZEILEN.findIndex((y) => v > y && v < y + 0.025);
      const reihe = Math.floor((v - ZEILEN[zeile]) / 0.0084);
      return zeile >= 0 && u > 0.1 && u < 0.8 && punkte[(zeile * 3 + reihe) * 60 + Math.floor((u - 0.1) / 0.0125)] ? [15, 15, 15] : grund(u, v);
    };
  };
  const [englisch, deutsch, fremd] = [21, 4711, 987].map(beschriftet);
  const [en, de] = [englisch, deutsch].map(vergleichsbild);
  const pruefe = (k, ...rest) => bestimmeSprache(...aufnahme(k), en, ...rest);
  for (const [k, sprache, bild] of [[englisch, 'en', de], [deutsch, 'de', de], [englisch, 'en', null]]) {
    const r = pruefe(k, bild);
    assert.equal(r.sprache, sprache);
    assert.ok(r.abstand > 0.07, `Abstand ${r.abstand}`);
  }
  assert.equal(pruefe(fremd, de).abstand, 0, 'weder noch: bleibt offen');
  const ohneBild = pruefe(deutsch, null);
  assert.ok(ohneBild.sprache === 'de' || ohneBild.abstand < 0.07, 'gilt nie als sicher englisch');
  assert.equal(pruefe(deutsch, null, { textarm: true }).abstand, 0, 'zu wenig Text für nur ein Vergleichsbild');
  assert.equal(pruefe(englisch, null, { gibtEs: false }).sprache, 'en');
});

test('Die mitgelieferten Erkennungsdaten enthalten alle Karten', () => {
  const k = liesKatalog(fs.readFileSync(path.join(__dirname, '..', 'src', 'scan', 'erkennung.bin')));
  assert.ok(k.anzahl > 100000);
  assert.match(k.ids[0], /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  assert.equal(new Set(k.ids).size, k.anzahl);
});

test('Jede Karte zählt einmal, solange sie im Bild liegt', () => {
  let zeit = 0;
  const a = new Ablauf({ sprache: 'de', jetzt: () => (zeit += 300) });
  const r = (karteId, vorsprung = 0.3) => ({ karte: karteId, wert: 0.8, vorsprung, ausgaben: ['d1', 'd2'] });
  assert.equal(a.sieh(r('A')).art, 'neu');
  assert.equal(a.sieh(r('A')).art, 'gleich');
  assert.equal(a.sieh(null).art, 'nichts');
  assert.equal(a.sieh(r('A', 0.01)).art, 'gleich', 'kurz verwackelt ist keine neue Karte');
  assert.equal(a.sieh(r('B')).art, 'neu');
  for (let i = 0; i < 4; i++) a.sieh(null);
  assert.equal(a.sieh(r('B')).art, 'neu', 'weggenommen und wieder hingelegt: noch ein Exemplar');
  assert.equal(a.sieh(r('C', 0.12)).art, 'nichts', 'unsicher: erst beim zweiten Mal');
  assert.equal(a.sieh(r('C', 0.12)).art, 'neu');
  assert.equal(a.sieh(r('D', 0.03)).art, 'nichts');
  assert.equal(a.sieh(r('D', 0.03)).art, 'nichts');
  assert.equal(a.anzahl, 4);
  assert.equal(a.eintraege[0].sprache, 'de');
  // Von Hand Gelöschtes kommt nicht zurück, nur weil die Karte noch daliegt.
  a.entferne(4);
  assert.equal(a.sieh(r('C')).art, 'gleich');
  assert.equal(a.anzahl, 3);
  assert.equal(a.sieh(r('C'), { einzeln: true }).art, 'neu', 'ein neues Foto ist immer eine neue Karte');
});

test('Für die Edition zählt das klarste Bild, und was von Hand gewählt ist, bleibt', () => {
  const a = new Ablauf({});
  const { eintrag } = a.sieh({ karte: 'A', wert: 0.8, vorsprung: 0.3, ausgaben: ['d1', 'd2'] });
  assert.equal(a.sicher(eintrag), false);
  assert.equal(a.edition(eintrag, { id: 'd2', abstand: 0.04 }), true);
  assert.equal(a.edition(eintrag, { id: 'd1', abstand: 0.02 }), false);
  assert.deepEqual([eintrag.druck, a.sicher(eintrag), a.editionOffen(eintrag)], ['d2', false, true]);
  a.aendere(eintrag.nr, { druck: 'd1' });
  assert.equal(a.edition(eintrag, { id: 'd2', abstand: 0.9 }), false);
  assert.deepEqual([eintrag.druck, a.sicher(eintrag), a.editionOffen(eintrag)], ['d1', true, false]);
  assert.equal(a.sicher(a.sieh({ karte: 'B', wert: 0.8, vorsprung: 0.3, ausgaben: ['e1'] }).eintrag), true, 'nur eine Ausgabe: nichts zu prüfen');
});

test('Sprache: automatisch erkannt zählt das klarste Bild, fest gewählt oder von Hand bleibt', () => {
  const r = (karteId) => ({ karte: karteId, wert: 0.8, vorsprung: 0.3, ausgaben: ['d1'] });
  const a = new Ablauf({ sprache: 'auto', ersatz: 'de' });
  const { eintrag: e } = a.sieh(r('A'));
  assert.deepEqual([e.sprache, a.spracheSicher(e), a.spracheOffen(e)], ['de', false, true]);
  a.spracheErkannt(e, null);
  a.spracheErkannt(e, { sprache: 'en', abstand: 0.05 });
  assert.deepEqual([e.sprache, a.spracheSicher(e)], ['en', false]);
  a.spracheErkannt(e, { sprache: null, abstand: 0 });
  a.spracheErkannt(e, { sprache: 'en', abstand: 0.4 });
  assert.deepEqual([e.sprache, a.spracheSicher(e), a.spracheOffen(e)], ['en', true, false]);
  const { eintrag: hand } = a.sieh(r('B'));
  a.aendere(hand.nr, { sprache: 'fr' });
  a.spracheErkannt(hand, { sprache: 'de', abstand: 0.9 });
  assert.deepEqual([hand.sprache, a.spracheOffen(hand)], ['fr', false]);
  a.einstellung.sprache = 'en';
  const { eintrag: fest } = a.sieh(r('C'));
  assert.deepEqual([fest.sprache, a.spracheSicher(fest), a.spracheOffen(fest)], ['en', true, false]);
});

test('Foil gilt für die schon gescannte Karte, die nächste ist wieder normal', () => {
  const a = new Ablauf();
  const { eintrag: e } = a.sieh({ karte: 'A', wert: 0.8, vorsprung: 0.3, ausgaben: ['d1', 'd2'], foils: ['d2', 'd3'] });
  a.edition(e, { id: 'd1', abstand: 0.5 });
  a.setzeFoil(e, true);
  assert.deepEqual([e.foil, e.druck, a.sicher(e), a.editionOffen(e)], ['foil', 'd2', false, true], 'd1 gibt es nicht als Foil');
  const { eintrag: danach } = a.sieh({ karte: 'B', wert: 0.8, vorsprung: 0.3, ausgaben: ['d4'], foils: ['d4'] });
  assert.equal(danach.foil, 'normal');
  a.setzeFoil(danach, true);
  a.setzeFoil(danach, false);
  assert.deepEqual([danach.foil, danach.druck, a.sicher(danach), e.foil], ['normal', 'd4', true, 'foil']);
});

test('Das Zertifikat ist gültig unterschrieben und gilt nur für die eigenen Adressen', () => {
  const z = erstelle(['192.168.178.23', '10.0.0.5']);
  const x = new crypto.X509Certificate(z.zertifikat);
  assert.ok(x.verify(x.publicKey));
  assert.equal(x.checkIP('10.0.0.5'), '10.0.0.5');
  assert.equal(x.checkIP('10.0.0.6'), undefined);
  assert.equal(x.ca, false);
  assert.ok((new Date(x.validTo) - new Date(x.validFrom)) / 864e5 <= 825);
  assert.ok(gueltig(z, ['10.0.0.5']));
  assert.ok(!gueltig(z, ['10.0.0.7']) && !gueltig(null, []) && !gueltig(z, [], new Date(Date.now() + 799 * 864e5)));
});

test('QR-Code: Größe, Suchmuster und Fehlerkorrektur stimmen', () => {
  const c = qr('https://192.168.178.23:47821/AbCdEfGhIjKlMnOp/');
  assert.equal(c.length, 33);
  const muster = [0, 1, 2, 3, 4, 5, 6].map((x) => c[0][x]);
  assert.deepEqual(muster, new Array(7).fill(true));
  // Dieser Code wurde mit OpenCV gelesen; jede Änderung am Muster fällt hier auf.
  assert.equal(crypto.createHash('sha256').update(c.map((z) => z.map(Number).join('')).join()).digest('hex').slice(0, 16), 'a4818e71e4ffd68d');
  assert.throws(() => qr('x'.repeat(200)));
});

test('Der Server antwortet nur auf Adressen mit dem Schlüssel', async () => {
  const gerufen = [];
  const s = await starteServer({ zertifikat: erstelle(['127.0.0.1']), host: '127.0.0.1', port: 0, handler: {
    seite: (html) => html, scan: async (b, w) => (gerufen.push([b.length, w.einzeln]), { art: 'neu' }), aktion: async (d) => d, bild: async (x) => (x === 'gut' ? { daten: Buffer.from('b'), typ: 'image/webp' } : null),
  } });
  const hole = (weg, { method = 'GET', body } = {}) => new Promise((gut, schlecht) => {
    const q = https.request({ host: '127.0.0.1', port: s.port, path: weg, method, rejectUnauthorized: false }, (a) => {
      let text = '';
      a.on('data', (t) => (text += t)).on('end', () => gut({ status: a.statusCode, text, kopf: a.headers }));
    });
    q.on('error', schlecht);
    q.end(body);
  });
  try {
    const k = `/${s.schluessel}`;
    assert.ok(s.schluessel.length >= 16);
    const seite = await hole(`${k}/`);
    assert.equal(seite.status, 200);
    assert.match(seite.kopf['content-security-policy'], /default-src 'none'/);
    for (const weg of ['/', '/x/', k, `/${s.schluessel.slice(1)}a/`, '/handy.js', `${k}/server.js`, `${k}/..%2fserver.js`, `${k}/toString`, `${k}/bild/schlecht`]) assert.equal((await hole(weg)).status, 404, weg);
    assert.equal((await hole(`${k}/handy.js`)).status, 200);
    assert.equal((await hole(`${k}/bild/gut`)).text, 'b');
    assert.equal((await hole(`${k}/scan?foto`, { method: 'POST', body: 'abc' })).text, '{"art":"neu"}');
    assert.deepEqual(gerufen, [[3, true]]);
    assert.equal((await hole(`${k}/aktion`, { method: 'POST', body: 'kein json' })).status, 500);
  } finally {
    s.stoppe();
  }
  await assert.rejects(hole(`/${s.schluessel}/`));
});
