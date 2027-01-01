// Datei mit den Fingerabdrücken aller Kartendrucke: Kopfzeile (JSON), dann je Druck 16 Byte Kennung und LAENGE Werte.

const { tr } = require('../kern/sprache.js');
const { ZB, ZH, LAENGE, rohmerkmale, gleicheAn } = require('./merkmale.js');

const FEIN = 380; // Ein Wert von 1/3 des längsten Vektors füllt ein Byte.
const VERSION = 1;

/** zellen(i): Farbzellen des Drucks i als [r, g, b] oder null */
function baueKatalog(ids, zellen) {
  const nr = [];
  const roh = [];
  for (let i = 0; i < ids.length; i++) {
    const z = zellen(i);
    if (!z) continue;
    nr.push(i);
    roh.push(rohmerkmale(z));
  }
  const n = roh.length;
  const mittel = new Float32Array(LAENGE);
  const streuung = new Float32Array(LAENGE);
  for (const r of roh) for (let i = 0; i < LAENGE; i++) mittel[i] += r[i] / n;
  for (const r of roh) for (let i = 0; i < LAENGE; i++) streuung[i] += (r[i] - mittel[i]) ** 2 / n;
  for (let i = 0; i < LAENGE; i++) streuung[i] = Math.sqrt(streuung[i]) || 1;
  const kopf = Buffer.from(`${JSON.stringify({ version: VERSION, anzahl: n, laenge: LAENGE, zellen: [ZB, ZH], mittel: [...mittel], streuung: [...streuung] })}\n`);
  const kennungen = Buffer.alloc(n * 16);
  const werte = Buffer.alloc(n * LAENGE);
  roh.forEach((r, j) => {
    kennungen.write(ids[nr[j]].replaceAll('-', ''), j * 16, 'hex');
    const m = gleicheAn(r, mittel, streuung);
    for (let i = 0; i < LAENGE; i++) werte.writeInt8(Math.max(-127, Math.min(127, Math.round(m[i] * FEIN))), j * LAENGE + i);
  });
  return Buffer.concat([kopf, kennungen, werte]);
}

function liesKatalog(puffer) {
  const ende = puffer.indexOf(10);
  const kopf = JSON.parse(puffer.subarray(0, ende).toString());
  if (kopf.version !== VERSION || kopf.laenge !== LAENGE) throw new Error(tr('Die Erkennungsdaten passen nicht zu dieser Version.'));
  const { anzahl } = kopf;
  const start = ende + 1;
  const hex = puffer.toString('hex', start, start + anzahl * 16);
  const ids = Array.from({ length: anzahl }, (_, i) => {
    const h = hex.substr(i * 32, 32);
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  });
  const werte = new Int8Array(anzahl * LAENGE);
  werte.set(new Int8Array(puffer.buffer, puffer.byteOffset + start + anzahl * 16, anzahl * LAENGE));
  return { anzahl, ids, werte, mittel: Float32Array.from(kopf.mittel), streuung: Float32Array.from(kopf.streuung) };
}

module.exports = { baueKatalog, liesKatalog, FEIN };
