const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { erstelle, liste, lies, lesbar, spieleEin, ordnerVon } = require('../src/kern/sicherung.js');

const ordner = (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'brewbinder-sicherung-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
};
const schreibe = (d, name, wert) => fs.writeFileSync(path.join(d, name), typeof wert === 'string' ? wert : JSON.stringify(wert));
const hole = (d, name) => JSON.parse(fs.readFileSync(path.join(d, name), 'utf8'));
const karten = (n) => [{ druck: 'a', anzahl: n }];
const deck = { id: 'd1', name: 'Elfen', karten: [], besitz: [{ druck: 'b', anzahl: 2 }] };
const zeit = (minute) => new Date(2026, 11, 31, 22, minute, 5);

test('Sicherung entsteht nur bei Änderungen, zählt Karten in Decks mit und behält die letzten 15', (t) => {
  const d = ordner(t);
  assert.equal(erstelle(d), null, 'nichts da');
  assert.deepEqual(liste(d), []);
  schreibe(d, 'sammlung.json', karten(3));
  schreibe(d, 'decks.json', [deck]);
  assert.equal(erstelle(d, { jetzt: zeit(0) }), 'Brewbinder 2026-12-31 22-00-05.json');
  assert.equal(erstelle(d, { jetzt: zeit(1) }), null, 'unverändert');
  schreibe(d, 'Preisverlauf.json', [1]);
  assert.equal(erstelle(d, { jetzt: zeit(1) }), null, 'neue Preise allein reichen nicht');
  assert.deepEqual(liste(d).map((s) => [s.karten, s.decks]), [[5, 1]]);
  fs.writeFileSync(path.join(ordnerVon(d), 'sammlung-2026-12-31.json'), '[]');
  for (let i = 1; i <= 20; i++) {
    schreibe(d, 'sammlung.json', karten(3 + i));
    assert.ok(erstelle(d, { jetzt: zeit(i) }));
  }
  assert.deepEqual([liste(d).length, liste(d)[0].karten, liste(d).at(-1).karten], [15, 25, 11]);
  assert.ok(fs.existsSync(path.join(ordnerVon(d), 'sammlung-2026-12-31.json')), 'andere Dateien bleiben liegen');
});

test('Beschädigte Daten ergeben keine Sicherung, lassen sich aber mit der letzten retten', (t) => {
  const d = ordner(t);
  schreibe(d, 'sammlung.json', karten(7));
  schreibe(d, 'decks.json', [deck]);
  schreibe(d, 'abgleich.json', { x: 1 });
  erstelle(d, { jetzt: zeit(0) });
  schreibe(d, 'sammlung.json', '[{"druck":"a","anz');
  assert.equal(lesbar(d), false);
  assert.equal(erstelle(d, { jetzt: zeit(1) }), null);
  schreibe(d, 'abgleich.json', { x: 2 });
  const [s] = liste(d);
  spieleEin(d, lies(path.join(ordnerVon(d), s.name)), zeit(2));
  assert.equal(lesbar(d), true);
  assert.deepEqual([hole(d, 'sammlung.json'), hole(d, 'decks.json'), hole(d, 'abgleich.json')], [karten(7), [deck], { x: 1 }]);
  assert.ok(fs.readdirSync(ordnerVon(d)).some((n) => n.startsWith('sammlung-') && n.includes('vor-wiederherstellen')), 'die beschädigte Datei bleibt als Kopie');
});

test('Fremde und kaputte Dateien werden abgelehnt', (t) => {
  const d = ordner(t);
  for (const [i, inhalt] of ['kein JSON', '[]', '{"format":"brewbinder-sicherung"}', '{"format":"brewbinder-sicherung","dateien":{"sammlung.json":[{"anzahl":1}]}}', '{"format":"brewbinder-sicherung","dateien":{"decks.json":{}}}'].entries()) {
    schreibe(d, `${i}.json`, inhalt);
    assert.throws(() => lies(path.join(d, `${i}.json`)), /keine lesbare/);
  }
});
