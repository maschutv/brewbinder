// Selbstaktualisierung: Versionswahl, Prüfsumme, Austausch der Dateien und Rückweg bei Fehlern.

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const u = require('../src/kern/update.js');

const ordner = (t) => {
  const o = fs.mkdtempSync(path.join(os.tmpdir(), 'brewbinder-ü-'));
  t.after(() => fs.rmSync(o, { recursive: true, force: true }));
  return o;
};
const programm = (o, inhalt) => {
  fs.mkdirSync(path.join(o, 'resources'), { recursive: true });
  fs.writeFileSync(path.join(o, 'Brewbinder.exe'), `exe ${inhalt}`);
  fs.writeFileSync(path.join(o, 'resources', 'app.asar'), `asar ${inhalt}`);
};
const lies = (...teile) => fs.readFileSync(path.join(...teile), 'utf8');
const antwort = (version, extra = {}) => ({
  tag_name: `v${version}`,
  assets: [{ name: `Brewbinder-${version}.zip`, size: 10, digest: `sha256:${'a'.repeat(64)}`, browser_download_url: `https://github.com/${u.PROJEKT}/releases/download/v${version}/Brewbinder-${version}.zip`, ...extra }],
});

test('Nur echte neuere Versionen mit Prüfsumme und richtiger Adresse werden genommen', () => {
  assert.equal(u.istNeuer('2.10.0', '2.9.9'), true);
  assert.equal(u.istNeuer('2.3.0', '2.3.0'), false);
  assert.equal(u.istNeuer('2.3.0', '3.0.0'), false);
  assert.equal(u.istNeuer('unsinn', '1.0.0'), false);
  assert.equal(u.waehleUpdate(antwort('2.4.0'), '2.3.0').version, '2.4.0');
  assert.equal(u.waehleUpdate(antwort('2.3.0'), '2.3.0'), null);
  assert.equal(u.waehleUpdate({ ...antwort('2.4.0'), prerelease: true }, '2.3.0'), null);
  assert.equal(u.waehleUpdate(antwort('2.4.0', { digest: null }), '2.3.0'), null);
  assert.equal(u.waehleUpdate(antwort('2.4.0', { browser_download_url: 'https://example.com/x.zip' }), '2.3.0'), null);
  assert.equal(u.waehleUpdate({ tag_name: 'v2.4.0', assets: [] }, '2.3.0'), null);
  assert.equal(u.waehleUpdate(null, '2.3.0'), null);
});

test('Update wird geladen, geprüft und entpackt; ein beschädigtes wird abgelehnt', { skip: process.platform !== 'win32' }, async (t) => {
  const o = ordner(t);
  const daten = path.join(o, 'Daten');
  programm(path.join(o, 'paket', 'Brewbinder'), 'neu');
  execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-a', '-cf', 'p.zip', '-C', 'paket', 'Brewbinder'], { cwd: o });
  const zip = fs.readFileSync(path.join(o, 'p.zip'));
  const neu = { version: '2.4.0', adresse: 'x', groesse: zip.length, sha256: crypto.createHash('sha256').update(zip).digest('hex') };
  const hole = async () => new Response(zip);
  const fortschritt = [];
  await u.bereiteVor(fs, daten, neu, hole, (x) => fortschritt.push(x));
  assert.equal(fortschritt.at(-1), 1);
  assert.equal(u.vorbereitet(fs, daten, '2.3.0'), '2.4.0');
  assert.equal(u.vorbereitet(fs, daten, '2.4.0'), null);
  await assert.rejects(u.bereiteVor(fs, daten, { ...neu, sha256: 'b'.repeat(64) }, hole), /checksum/);
  assert.equal(u.vorbereitet(fs, daten, '2.3.0'), null);
  await assert.rejects(u.bereiteVor(fs, daten, neu, async () => new Response('', { status: 500 })), /500/);
});

test('Austausch ersetzt das Programm und lässt Daten und fremde Dateien in Ruhe', async (t) => {
  const ziel = ordner(t);
  const quelle = u.orte(path.join(ziel, 'Daten')).programm;
  programm(ziel, 'alt');
  programm(quelle, 'neu');
  fs.writeFileSync(path.join(ziel, 'Daten', 'sammlung.json'), 'meine Karten');
  fs.writeFileSync(path.join(ziel, 'notizen.txt'), 'fremd');
  assert.equal(u.helferZiel(fs, path.join(quelle, 'Brewbinder.exe')), ziel);
  assert.equal(u.helferZiel(fs, path.join(ziel, 'Brewbinder.exe')), null);
  await u.tauscheAus(fs, quelle, ziel);
  assert.equal(lies(ziel, 'Brewbinder.exe'), 'exe neu');
  assert.equal(lies(ziel, 'resources', 'app.asar'), 'asar neu');
  assert.equal(lies(ziel, 'Daten', 'sammlung.json'), 'meine Karten');
  assert.equal(lies(ziel, 'notizen.txt'), 'fremd');
});

test('Scheitert der Austausch, kommt die alte Version vollständig zurück', async (t) => {
  const ziel = ordner(t);
  const quelle = u.orte(path.join(ziel, 'Daten')).programm;
  programm(ziel, 'alt');
  programm(quelle, 'neu');
  const kaputt = { ...fs, existsSync: fs.existsSync, promises: { ...fs.promises, cp: async (von, nach, w) => { if (von.endsWith('.exe')) throw new Error('Platte voll'); return fs.promises.cp(von, nach, w); } } };
  await assert.rejects(u.tauscheAus(kaputt, quelle, ziel, { versuche: 2, pauseMs: 1 }), /Platte voll/);
  assert.equal(lies(ziel, 'Brewbinder.exe'), 'exe alt');
  assert.equal(lies(ziel, 'resources', 'app.asar'), 'asar alt');
});
