// Selbst ausgestelltes Zertifikat für die Verbindung im WLAN. Ohne https gibt kein Handy-Browser die Kamera frei.
// Node kann Zertifikate prüfen, aber nicht erstellen; die wenigen nötigen Felder werden deshalb hier selbst kodiert (DER).

const crypto = require('node:crypto');

const TAGE = 800; // iPhones lehnen Zertifikate ab, die länger als 825 Tage gelten.

function der(art, ...inhalt) {
  const daten = Buffer.concat(inhalt);
  const n = daten.length;
  const laenge = n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255];
  return Buffer.concat([Buffer.from([art, ...laenge]), daten]);
}
const folge = (...x) => der(0x30, ...x);
const oid = (punkte) => {
  const [a, b, ...rest] = punkte.split('.').map(Number);
  const aus = [a * 40 + b];
  for (const zahl of rest) {
    const teile = [zahl & 127];
    for (let z = zahl >>> 7; z; z >>>= 7) teile.unshift((z & 127) | 128);
    aus.push(...teile);
  }
  return der(6, Buffer.from(aus));
};
const zeit = (d) => der(0x17, Buffer.from(`${d.toISOString().slice(2, 19).replace(/[-:T]/g, '')}Z`));
const name = (cn) => folge(der(0x31, folge(oid('2.5.4.3'), der(0x0c, Buffer.from(cn)))));
const zusatz = (nr, inhalt, wichtig = false) => folge(oid(nr), ...(wichtig ? [der(1, Buffer.from([255]))] : []), der(4, inhalt));

/** Liefert { schluessel, zertifikat, adressen, bis } im PEM-Format für die angegebenen IPv4-Adressen. */
function erstelle(adressen, jetzt = new Date()) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const bis = new Date(jetzt.getTime() + TAGE * 864e5);
  const verfahren = folge(oid('1.2.840.10045.4.3.2')); // ECDSA mit SHA-256
  const nummer = crypto.randomBytes(12);
  nummer[0] = (nummer[0] & 0x7f) | 1;
  const inhalt = folge(
    der(0xa0, der(2, Buffer.from([2]))), der(2, nummer), verfahren, name('Brewbinder'),
    folge(zeit(new Date(jetzt.getTime() - 864e5)), zeit(bis)), name('Brewbinder'),
    publicKey.export({ type: 'spki', format: 'der' }),
    der(0xa3, folge(
      zusatz('2.5.29.19', folge(), true), // keine Zertifizierungsstelle
      zusatz('2.5.29.15', der(3, Buffer.from([7, 0x80])), true), // nur zum Unterschreiben
      zusatz('2.5.29.37', folge(oid('1.3.6.1.5.5.7.3.1'))), // nur als Server
      zusatz('2.5.29.17', folge(...adressen.map((a) => der(0x87, Buffer.from(a.split('.').map(Number)))))),
    )),
  );
  const unterschrift = crypto.sign('sha256', inhalt, privateKey);
  const fertig = folge(inhalt, verfahren, der(3, Buffer.from([0]), unterschrift));
  return {
    schluessel: privateKey.export({ type: 'pkcs8', format: 'pem' }), adressen, bis: bis.toISOString(),
    zertifikat: `-----BEGIN CERTIFICATE-----\n${fertig.toString('base64').replace(/.{64}/g, '$&\n').trim()}\n-----END CERTIFICATE-----\n`,
  };
}

/** Passt das gemerkte Zertifikat noch? Es bleibt möglichst lange gleich, damit das Handy nicht jedes Mal neu warnt. */
const gueltig = (z, adressen, jetzt = new Date()) => Boolean(z?.zertifikat && z.schluessel && adressen.every((a) => z.adressen?.includes(a)) && new Date(z.bis) - jetzt > 7 * 864e5);

module.exports = { erstelle, gueltig };
