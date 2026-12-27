const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { bewerte } = require('../src/deckbau/radar.js');
const { Preisverlauf } = require('../src/kern/preisverlauf.js');
const { rollenVon } = require('../src/deckbau/rollen.js');

let nr = 0;
function k(name, felder = {}) {
  const karte = { id: `k${++nr}`, name, kosten: '{1}{G}', mw: 2, typ: 'Artifact', text: '', mana: '', tags: [], stich: [], farben: 'G', ident: 'G', rang: 100, gc: false, layout: 'normal', eur: 1, ...felder };
  karte.rollen = rollenVon(karte);
  return karte;
}

test('Radar: Übereinstimmung wächst mit dem Besitz, Länder zählen nicht', () => {
  const l = [k('Oft'), k('Selten'), k('Land', { typ: 'Land' })];
  const statistik = { karten: new Map([[l[0].id, { anteil: 0.9, synergie: 0.5 }], [l[1].id, { anteil: 0.1, synergie: 0 }], [l[2].id, { anteil: 0.9, synergie: 0 }]]) };
  const punkte = (da) => bewerte(statistik, (id) => l.find((x) => x.id === id), da);
  assert.equal(punkte(() => false).punkte, 0);
  assert.ok(Math.abs(punkte(() => true).punkte - 1) < 1e-9);
  assert.ok(punkte((x) => x === l[0]).punkte > punkte((x) => x === l[1]).punkte);
  assert.deepEqual(punkte((x) => x !== l[0]).fehlt, [l[0]]);
  assert.deepEqual(punkte((x) => x !== l[0]).kern, { da: 0, alle: 1 });
});

test('Preisverlauf: ein Punkt je Preistag, Gewinner und Verlierer nach Preis, begrenzte Länge', () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'mtg-test-'));
  const preise = { a: 1, b: 10, c: 5 };
  const bank = { quelle: '2026-01-01T10:00:00Z', drucke: new Map(['a', 'b', 'c'].map((id) => [id, { id, karte: id, set: 'tst' }])), karte: (id) => ({ name: id }), setName: () => 'Test' };
  const sammlung = { eintraege: [{ druck: 'a', foil: 'normal', anzahl: 2 }, { druck: 'b', foil: 'normal', anzahl: 1 }], deckKarten: () => [], preis: (e) => preise[e.druck] };
  const p = new Preisverlauf(ordner, bank, sammlung);
  p.halteFest();
  p.halteFest();
  assert.deepEqual(p.auswertung().punkte, [{ tag: '2026-01-01', wert: 12, stueck: 3 }]);
  assert.equal(p.auswertung().seit, null);

  bank.quelle = '2026-01-02T10:00:00Z';
  Object.assign(preise, { a: 3, b: 9 });
  sammlung.eintraege.push({ druck: 'c', foil: 'normal', anzahl: 1 }); // neu dazugekommen, kein Gewinn
  const r = new Preisverlauf(ordner, bank, sammlung).auswertung();
  assert.deepEqual(r.punkte.map((x) => x.wert), [12, 20]);
  assert.deepEqual(r.gewinner.map((x) => [x.name, x.alt, x.neu]), [['a', 1, 3]]);
  assert.deepEqual(r.verlierer.map((x) => x.name), ['b']);

  for (let i = 3; i <= 60; i++) {
    bank.quelle = new Date(Date.UTC(2026, 0, i)).toISOString();
    p.stand = null;
    p.halteFest();
  }
  const datei = JSON.parse(fs.readFileSync(path.join(ordner, 'Preisverlauf.json'), 'utf8'));
  assert.equal(datei.punkte.length, 60);
  assert.equal(datei.tage.length, 31);
  assert.ok(Object.values(datei.preise).every((x) => x.length === 31));
  assert.equal(p.auswertung().seit, '2026-02-22', 'verglichen wird mit dem Stand vor einer Woche');

  fs.writeFileSync(path.join(ordner, 'Preisverlauf.json'), '{kaputt');
  const neu = new Preisverlauf(ordner, bank, sammlung);
  neu.halteFest();
  assert.equal(neu.auswertung().punkte.length, 1);
});
