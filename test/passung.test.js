const test = require('node:test');
const assert = require('node:assert/strict');
const { Passung } = require('../src/deckbau/passung.js');
const { Auswahl } = require('../src/deckbau/optimierer.js');
const { rollenVon } = require('../src/deckbau/rollen.js');
const { format } = require('../src/kern/formate.js');

let nr = 0;
const karten = new Map();
function k(name, felder = {}) {
  const karte = { id: `p${++nr}`, name, kosten: '{1}{G}', mw: 2, typ: 'Artifact', text: '', mana: '', tags: [], stich: [], farben: 'G', ident: 'G', rang: 2000, gc: false, layout: 'normal', eur: 1, legal: ~0, beschr: 0, papier: true, kommandeur: false, ...felder };
  karte.rollen = rollenVon(karte);
  karten.set(karte.id, karte);
  return karte;
}

/** decks: [{ name, werte: { Kartenname: Einzelwert }, gespielt: { Kartenname: Anteil }, haupt: [[karte, n]], fest, farben }] */
function aufbau(decks) {
  let ausgewertet = 0;
  const liste = decks.map(({ name, haupt }) => ({ id: name, name, format: 'commander', geaendert: '1', karten: [{ karte: k(`Chef ${name}`).id, anzahl: 1, zone: 'kommandeur' }, ...haupt.map(([x, n]) => ({ karte: x.id, anzahl: n, zone: 'haupt' }))] }));
  const bauer = { bereiteDeck: async (d) => {
    ausgewertet++;
    const { werte = {}, gespielt = {}, haupt, fest = [], farben = 'G', statistik = true, kaputt = false } = decks.find((x) => x.name === d.name);
    if (kaputt) throw new Error('kein erlaubter Commander');
    const plan = { wert: (x) => werte[x.name] ?? 0, wunsch: () => 1, ziele: {}, kurve: { 1: 99, 2: 99, 3: 99, 4: 99, 5: 99, 6: 99, 7: 99 }, kreaturen: 99, begrenzt: [] };
    const auswahl = new Auswahl(plan);
    for (const [x, n] of haupt) if (!x.typ.includes('Land')) auswahl.aendere(x, n);
    const kontext = { ident: farben, statistik, plan, erlaubt: (x) => [...x.ident].every((c) => farben.includes(c)), beliebt: (x) => gespielt[x.name] ?? 0, synergie: () => 0, grund: () => '', profil: { gruende: () => [] } };
    return { format: format('commander'), kommandeure: [karten.get(d.karten[0].karte)], haupt, kontext, bau: { auswahl }, fest: new Set(fest), hinweise: [] };
  } };
  const p = new Passung({ bank: { karte: (id) => karten.get(id), stand: 1 }, decks: { liste }, bauer });
  return { p, liste, ausgewertet: () => ausgewertet, kurz: async (x) => (await p.fuer(x.id)).map((e) => [e.deck.name, e.art, e.raus?.name ?? null]) };
}
const wald = k('Forest', { typ: 'Basic Land — Forest', kosten: '' });
const voll = (...l) => [...l.map((x) => [x, 1]), [wald, 99 - l.length]];

test('Passung: nennt alle passenden Decks, das beste zuerst, und was weichen kann', async () => {
  const [stark, schwach, neu] = [k('Stark'), k('Schwach'), k('Neu')];
  const { kurz } = aufbau([
    { name: 'Drin', haupt: voll(neu) },
    { name: 'Besetzt', haupt: voll(stark), werte: { Stark: 80, Neu: 60 }, gespielt: { Neu: 0.3 } },
    { name: 'Selten', haupt: voll(schwach), werte: { Schwach: 20, Neu: 60 }, gespielt: { Neu: 0.02 } },
    { name: 'Mittel', haupt: voll(stark, schwach), werte: { Stark: 80, Schwach: 20, Neu: 60 }, gespielt: { Neu: 0.2 } },
    { name: 'Bestes', haupt: voll(stark, schwach), werte: { Stark: 80, Schwach: 20, Neu: 60 }, gespielt: { Neu: 0.7 } },
    { name: 'Blau', haupt: voll(schwach), farben: 'U', werte: { Neu: 60 }, gespielt: { Neu: 0.7 } },
  ]);
  assert.deepEqual(await kurz(neu), [['Bestes', 'gut', 'Schwach'], ['Mittel', 'gut', 'Schwach'], ['Besetzt', 'auch', null], ['Drin', 'drin', null]]);
  assert.deepEqual(await kurz(wald), []);
});

test('Passung: Combo-Karten und Game Changer weichen nicht, freie Plätze brauchen keinen Tausch', async () => {
  const [combo, mittel, neu] = [k('Combo'), k('Mittel'), k('Neu')];
  const werte = { Combo: 5, Mittel: 30, Neu: 60 };
  const { kurz } = aufbau([
    { name: 'Combo', haupt: voll(combo, mittel), fest: [combo], werte, gespielt: { Neu: 0.4 } },
    { name: 'Offen', haupt: [[combo, 1], [wald, 40]], werte, gespielt: { Neu: 0.3 } },
  ]);
  assert.deepEqual((await kurz(neu)).sort(), [['Combo', 'gut', 'Mittel'], ['Offen', 'gut', null]]);
});

test('Passung: wertet ein Deck nur nach Änderungen neu aus und übergeht regelwidrige', async () => {
  const [a, neu] = [k('A'), k('Neu')];
  const { p, liste, ausgewertet, kurz } = aufbau([{ name: 'X', haupt: voll(a), werte: { Neu: 60 }, gespielt: { Neu: 0.4 } }, { name: 'Kaputt', haupt: voll(a), kaputt: true }]);
  await Promise.all([p.bereite(), kurz(neu), kurz(neu)]);
  assert.equal(ausgewertet(), 2);
  liste[0].geaendert = '2';
  assert.deepEqual(await kurz(neu), [['X', 'gut', 'A']]);
  assert.equal(ausgewertet(), 3);
  liste.shift();
  assert.deepEqual(await kurz(neu), []);
});
