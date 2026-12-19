const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { liesNeues, neuesSeit } = require('../src/kern/neues.js');
const { istNeuer } = require('../src/kern/update.js');
const { version } = require('../package.json');

const WURZEL = path.join(__dirname, '..');

test('Zur aktuellen Version steht oben in neues.json ein Text in beiden Sprachen', () => {
  const liste = liesNeues(fs, WURZEL);
  assert.equal(liste[0].version, version);
  for (const [i, e] of liste.entries()) {
    assert.ok(e.de.length > 0 && e.de.length === e.en.length, e.version);
    if (i) assert.ok(istNeuer(liste[i - 1].version, e.version));
  }
});

test('Neues: nur spätere Versionen, in der gewählten Sprache; fehlt die Datei, bleibt es leer', () => {
  const liste = [{ version: '2.10.0', de: ['c'], en: ['C'] }, { version: '2.9.0', de: ['b'], en: ['B'] }, { version: '2.8.0', de: ['a'], en: ['A'] }];
  assert.deepEqual(neuesSeit(liste, '2.8.0', 'de'), [{ version: '2.10.0', punkte: ['c'] }, { version: '2.9.0', punkte: ['b'] }]);
  assert.deepEqual(neuesSeit(liste, '2.10.0', 'en'), []);
  assert.equal(neuesSeit(liste, null, 'en').length, 3);
  assert.deepEqual(liesNeues(fs, path.join(WURZEL, 'gibt-es-nicht')), []);
});
