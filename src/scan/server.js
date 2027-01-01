// Kleiner Webserver für das Handy im selben WLAN. Er läuft nur, solange das Scan-Fenster offen ist, und antwortet nur auf
// Adressen mit dem zufälligen Schlüssel aus dem QR-Code, den jede Installation einmal für sich auslost. Alles andere bekommt keine Auskunft.

const crypto = require('node:crypto');
const dgram = require('node:dgram');
const fs = require('node:fs');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');

const HANDY = path.join(__dirname, 'handy');
const DATEIEN = { '': ['index.html', 'text/html; charset=utf-8'], 'handy.js': ['handy.js', 'text/javascript; charset=utf-8'], 'handy.css': ['handy.css', 'text/css; charset=utf-8'] };
/** Kennung der Handyseite: Ändert sie sich mit einem Update, lädt eine noch offene Seite neu. */
let stand = null;
const seitenstand = () => (stand ??= Object.values(DATEIEN).reduce((h, [d]) => h.update(fs.readFileSync(path.join(HANDY, d))), crypto.createHash('sha256')).digest('hex').slice(0, 12));
const MAX_BILD = 6e6;
const KOPF = {
  'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY',
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; form-action 'none'; base-uri 'none'",
};
const VIRTUELL = /vethernet|virtual|vmware|vbox|wsl|docker|hyper-v|tailscale|zerotier|loopback|vpn|tap|tun/i;
const privat = (a) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a);

/** Die Adresse, über die der PC ins Netz geht. Ein UDP-Anschluss ohne Sendung genügt, um Windows danach zu fragen. */
const hauptadresse = () => new Promise((fertig) => {
  const s = dgram.createSocket('udp4');
  const ende = (a) => {
    s.close();
    fertig(a);
  };
  s.on('error', () => ende(null));
  s.connect(53, '192.0.2.1', () => ende(s.address().address));
});

/** Adressen dieses PCs im Heimnetz, die wahrscheinlichste zuerst. */
async function adressen() {
  const haupt = await hauptadresse();
  const alle = Object.entries(os.networkInterfaces()).flatMap(([name, liste]) => liste.filter((n) => n.family === 'IPv4' && !n.internal && privat(n.address)).map((n) => ({ adresse: n.address, virtuell: VIRTUELL.test(name) })));
  const rang = (a) => (a.virtuell ? 2 : a.adresse === haupt ? 0 : 1);
  return alle.sort((a, b) => rang(a) - rang(b)).filter((a, i) => !a.virtuell || i === 0).map((a) => a.adresse);
}

const lies = (anfrage, hoechstens) => new Promise((fertig, fehler) => {
  const teile = [];
  let n = 0;
  anfrage.on('data', (t) => {
    n += t.length;
    if (n > hoechstens) {
      fehler(Object.assign(new Error('too large'), { status: 413 }));
      anfrage.destroy();
    } else teile.push(t);
  });
  anfrage.on('end', () => fertig(Buffer.concat(teile)));
  anfrage.on('error', fehler);
});

/**
 * handler: { seite(html) → html, scan(jpeg, { einzeln }) → Antwort, aktion(daten) → Antwort, bild(id) → { daten, typ } oder null }
 * Liefert { port, schluessel, stoppe }.
 */
async function starteServer({ zertifikat, host = '0.0.0.0', port = 47821, handler, schluessel = crypto.randomBytes(12).toString('base64url') }) {
  const vorne = Buffer.from(schluessel);
  const richtig = (s) => {
    const b = Buffer.from(s);
    return b.length === vorne.length && crypto.timingSafeEqual(b, vorne);
  };
  const bediene = async (anfrage, antwort) => {
    const sende = (status, typ, daten) => antwort.writeHead(status, { ...KOPF, 'content-type': typ }).end(daten);
    try {
      const url = new URL(anfrage.url, 'https://pc');
      const [, s = '', ...rest] = url.pathname.split('/');
      const was = rest.join('/');
      if (!richtig(s) || !url.pathname.startsWith(`/${s}/`)) return sende(404, 'text/plain', '');
      if (anfrage.method === 'GET' && Object.hasOwn(DATEIEN, was)) {
        const [datei, typ] = DATEIEN[was];
        const text = await fs.promises.readFile(path.join(HANDY, datei), 'utf8');
        return sende(200, typ, was === '' ? handler.seite(text) : text);
      }
      if (anfrage.method === 'GET' && was.startsWith('bild/')) {
        const b = await handler.bild(was.slice(5));
        return b ? sende(200, b.typ, b.daten) : sende(404, 'text/plain', '');
      }
      if (anfrage.method === 'POST' && was === 'scan') return sende(200, 'application/json', JSON.stringify(await handler.scan(await lies(anfrage, MAX_BILD), { einzeln: url.searchParams.has('foto') })));
      if (anfrage.method === 'POST' && was === 'aktion') return sende(200, 'application/json', JSON.stringify(await handler.aktion(JSON.parse(await lies(anfrage, 2000)))));
      return sende(404, 'text/plain', '');
    } catch (f) {
      if (!antwort.headersSent) sende(f.status ?? 500, 'application/json', JSON.stringify({ fehler: f.message }));
      return undefined;
    }
  };
  const server = https.createServer({ key: zertifikat.schluessel, cert: zertifikat.zertifikat, minVersion: 'TLSv1.2' }, bediene);
  server.on('tlsClientError', () => {}); // Der Browser bricht beim ersten Mal ab, um zu warnen.
  const lausche = (p) => new Promise((fertig, fehler) => {
    server.once('error', fehler);
    server.listen(p, host, () => {
      server.off('error', fehler);
      fertig();
    });
  });
  await lausche(port).catch((f) => (f.code === 'EADDRINUSE' || f.code === 'EACCES' ? lausche(0) : Promise.reject(f)));
  return {
    port: server.address().port, schluessel,
    stoppe: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}

module.exports = { starteServer, adressen, seitenstand };
