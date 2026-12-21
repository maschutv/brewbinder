const test = require('node:test');
const assert = require('node:assert/strict');
const { Auswahl, stelleZusammen, verbesserungen } = require('../src/deckbau/optimierer.js');
const { stufeVon, sinnvollerTausch } = require('../src/deckbau/commander.js');
const { farbabzug, zaehleQuellen, landFarben, getappt, landzahl, waehleLaender, bezahlbar, farbsymbole } = require('../src/deckbau/manabasis.js');
const { simuliere, farbenReichen } = require('../src/deckbau/simulation.js');
const { archetypen } = require('../src/deckbau/turnier.js');
const { lerneProfil } = require('../src/deckbau/profil.js');
const { rollenVon } = require('../src/deckbau/rollen.js');

let nr = 0;
function k(name, felder = {}) {
  const karte = { id: `k${++nr}`, name, kosten: '{1}{G}', mw: 2, typ: 'Creature — Elf', text: '', mana: '', tags: [], stich: [], farben: 'G', ident: 'G', rang: 100, gc: false, layout: 'normal', eur: 1, ...felder };
  karte.rollen = felder.rollen ?? rollenVon(karte);
  return karte;
}
const wald = k('Forest', { typ: 'Basic Land — Forest', mana: 'G', mw: 0, kosten: '' });
const plan = (felder = {}) => ({ wert: (x) => x.w ?? 50, wunsch: () => 1, ziele: {}, kurve: { 1: 99, 2: 99, 3: 99, 4: 99, 5: 99, 6: 99, 7: 99 }, kreaturen: 99, begrenzt: [], ...felder });

test('Rollen: Landsuche ist Ramp, aber keine Suchkarte; Länder sind nur Länder', () => {
  assert.deepEqual(k('Cultivate', { typ: 'Sorcery', tags: ['land-ramp', 'tutor-to-hand', 'tutor-land-basic'] }).rollen, ['ramp']);
  assert.deepEqual(k('Demonic Tutor', { typ: 'Sorcery', tags: ['tutor-card', 'tutor-to-hand'] }).rollen, ['tutor']);
  assert.deepEqual(wald.rollen, ['land']);
});

test('Optimierer endet, füllt genau auf und deckt die Rollen ab', () => {
  const pool = [...Array.from({ length: 40 }, (_, i) => k(`Stark ${i}`, { w: 60 + i / 10 })), ...Array.from({ length: 8 }, (_, i) => k(`Removal ${i}`, { w: 45, rollen: ['removal'] }))];
  const a = stelleZusammen(plan({ ziele: { removal: [5, 40] } }), pool.map((x) => [x, 1]), 30);
  assert.equal(a.anzahl, 30);
  assert.ok(a.rollen.removal >= 3, `Removal: ${a.rollen.removal}`);
});

test('Optimierer hält harte Grenzen und feste Karten ein', () => {
  const gc = Array.from({ length: 6 }, (_, i) => k(`GC ${i}`, { w: 99, gc: true }));
  const fest = k('Fest', { w: 1 });
  const pool = [...gc, fest, ...Array.from({ length: 30 }, (_, i) => k(`N ${i}`))];
  const a = stelleZusammen(plan({ begrenzt: [{ passt: (x) => x.gc, max: 3 }] }), pool.map((x) => [x, 1]), 20, [fest]);
  assert.equal([...a.karten.keys()].filter((x) => x.gc).length, 3);
  assert.ok(a.karten.has(fest));
  assert.equal(stelleZusammen(plan(), [[fest, 1]], 10).anzahl, 1, 'zu kleine Sammlung führt nicht zur Endlosschleife');
});

test('Verbesserungen tauschen Schwaches gegen Starkes und wiederholen sich nicht', () => {
  const schwach = Array.from({ length: 5 }, (_, i) => k(`Schwach ${i}`, { w: 10 + i }));
  const stark = Array.from({ length: 3 }, (_, i) => k(`Stark ${i}`, { w: 80 + i }));
  const a = stelleZusammen(plan(), schwach.map((x) => [x, 1]), 5);
  const v = verbesserungen(a, stark, 10);
  assert.deepEqual(v.map((x) => x.rein.name), ['Stark 2', 'Stark 1', 'Stark 0']);
  assert.deepEqual(v.map((x) => x.raus.name), ['Schwach 0', 'Schwach 1', 'Schwach 2']);
});

test('Verbesserungen opfern keine starken Karten, weil das Deck über einer Grenze liegt', () => {
  const gc = Array.from({ length: 5 }, (_, i) => k(`GC ${i}`, { w: 90, gc: true }));
  const schwach = k('Schwach', { w: 10 });
  const a = new Auswahl(plan({ begrenzt: [{ passt: (x) => x.gc, max: 3 }] }));
  for (const x of [...gc, schwach]) a.aendere(x, 1);
  const v = verbesserungen(a, [k('Mittel', { w: 50 }), k('GC neu', { w: 99, gc: true })], 10);
  assert.deepEqual(v.map((x) => [x.raus.name, x.rein.name]), [['Schwach', 'Mittel']]);
});

test('Tauschregel: Game Changer und Staples weichen keiner nur beliebten Karte', () => {
  const synergie = new Map();
  const tausch = sinnvollerTausch({ plan: { wert: (x) => x.w }, synergie: (x) => synergie.get(x) ?? 0 });
  const teferi = k("Teferi's Protection", { w: 40, gc: true, rang: 111 });
  const greaves = k('Lightning Greaves', { w: 60, rang: 13 });
  const staple = k('Staple', { w: 40, rang: 165 });
  const passend = k('Passend', { w: 60, rang: 4000 });
  synergie.set(passend, 0.4);
  assert.equal(tausch(teferi, greaves), false);
  assert.equal(tausch(teferi, passend), false);
  assert.equal(tausch(staple, greaves), false);
  assert.equal(tausch(staple, passend), true);
  assert.equal(tausch(k('Nische', { w: 20, rang: 9000 }), greaves), true);
  assert.equal(tausch(passend, staple), false);
});

test('Bracket eines vorhandenen Decks richtet sich nach dem, was schon drin ist', () => {
  const gc = (n) => Array.from({ length: n }, (_, i) => k(`GC ${i}`, { gc: true }));
  assert.deepEqual([stufeVon(gc(0)), stufeVon(gc(3)), stufeVon(gc(4)), stufeVon([k('Armageddon', { tags: ['mass-land-denial'] })])], [3, 3, 4, 4]);
});

test('Manabasis: Farben und Tempo von Ländern', () => {
  const fetch = k('Windswept Heath', { typ: 'Land', text: '{T}, Pay 1 life, Sacrifice: Search your library for a Forest or Plains card, put it onto the battlefield.' });
  assert.equal(landFarben(fetch, 'WG'), 'WG');
  assert.equal(landFarben(fetch, 'UG'), 'G');
  assert.equal(landFarben(k('Evolving Wilds', { typ: 'Land', text: 'Search your library for a basic land card, put it onto the battlefield tapped' }), 'UB'), 'UB');
  assert.equal(getappt(k('Gate', { typ: 'Land', text: 'This land enters tapped.' })), 2);
  assert.equal(getappt(k('Check', { typ: 'Land', text: 'This land enters tapped unless you control a Forest.' })), 1);
  assert.equal(getappt(wald), 0);
});

test('Manabasis: Landzahl passt zur Kurve und Standardländer folgen dem Farbbedarf', () => {
  const guenstig = Array.from({ length: 36 }, (_, i) => [k(`a${i}`, { mw: 1.5 }), 1]);
  const teuer = Array.from({ length: 36 }, (_, i) => [k(`b${i}`, { mw: 4 }), 1]);
  assert.ok(landzahl(guenstig, 60) < landzahl(teuer, 60));
  assert.ok(landzahl(teuer, 100) <= 40);
  const zauber = [...Array.from({ length: 30 }, () => [k('g', { kosten: '{G}{G}' }), 1]), ...Array.from({ length: 10 }, () => [k('u', { kosten: '{1}{U}', farben: 'U', ident: 'U' }), 1])];
  const r = waehleLaender({ anzahl: 37, ident: 'UG', zauber, kandidaten: [], beliebt: () => 0, groesse: 100, maxKopien: () => 1 });
  assert.equal(r.standard.U + r.standard.G, 37);
  assert.ok(r.standard.G > r.standard.U && r.standard.U >= 7, JSON.stringify(r.standard));
});

test('Bezahlbarkeit: Hybrid- und phyrexianisches Mana', () => {
  assert.equal(bezahlbar(k('h', { kosten: '{W/U}{W/U}' }), 'U'), true);
  assert.equal(bezahlbar(k('h', { kosten: '{W}{U}' }), 'U'), false);
  assert.equal(bezahlbar(k('p', { kosten: '{1}{B/P}' }), 'G'), true);
  assert.deepEqual(farbsymbole('{2}{G/W}{G} // {U}'), ['GW', 'G']);
});

test('Simulation: Farbzuordnung und plausible Quoten', () => {
  assert.equal(farbenReichen([1, 2], [3, 1]), true, 'Doppelland muss für die zweite Farbe frei bleiben');
  assert.equal(farbenReichen([1, 1], [3, 2]), false);
  const zauber = Array.from({ length: 62 }, (_, i) => [k(`z${i}`, { mw: 1 + (i % 5), kosten: '{G}' }), 1]);
  const gut = simuliere([...zauber, [wald, 37]], { ident: 'G', spiele: 1500 });
  const schlecht = simuliere([...Array.from({ length: 20 }, (_, i) => [k(`y${i}`), 1]), ...zauber, [wald, 17]], { ident: 'G', spiele: 1500 });
  assert.ok(gut.haltbar > 0.75 && gut.haltbar < 0.95, String(gut.haltbar));
  assert.ok(schlecht.haltbar < gut.haltbar && schlecht.duerre > gut.duerre);
  assert.equal(gut.farbprobleme, 0);
  assert.deepEqual(simuliere([...zauber, [wald, 37]], { ident: 'G', spiele: 1500 }), gut, 'gleiches Deck, gleiches Ergebnis');
});

test('Profil erkennt die Strategie und bewertet unbekannte passende Karten höher', () => {
  const elfen = Array.from({ length: 12 }, (_, i) => k(`Elf ${i}`, { tags: ['typal-elf'] }));
  const andere = Array.from({ length: 100 }, (_, i) => k(`Anderer ${i}`, { typ: 'Creature — Human' }));
  const p = lerneProfil(elfen.map((x) => [x, 0.5]), [...elfen, ...andere]);
  assert.ok(p.passung(k('Neuer Elf')) > p.passung(k('Neuer Mensch', { typ: 'Creature — Human' })) + 0.2);
  assert.ok(p.themen().includes('Elf Typal'));
});

test('Archetypen: gleiche Decks werden gruppiert, verschiedene getrennt', () => {
  const rot = Array.from({ length: 10 }, (_, i) => k(`Rot ${i}`, { kosten: '{R}', farben: 'R' }));
  const blau = Array.from({ length: 10 }, (_, i) => k(`Blau ${i}`, { kosten: '{U}', farben: 'U' }));
  const bank = { karte: (id) => [...rot, ...blau, wald].find((x) => x.id === id) };
  const deck = (karten, platz) => ({ datum: '2026-01-01', event: 'Test', liga: false, platz, side: new Map(), haupt: new Map([...karten.map((x) => [x.id, 4]), [wald.id, 20]]) });
  const typen = archetypen([deck(rot, 1), deck(rot.slice(1), 2), deck(rot, 3), deck(blau, 4), deck(blau.slice(1), 5)], bank);
  assert.deepEqual(typen.map((t) => [t.farben, t.decks]), [['R', 3], ['U', 2]]);
  assert.equal(typen[0].vorlage.platz, 1);
});

test('Manabasis: Karten, deren Farbkosten die Quellen überfordern, verlieren Punkte', () => {
  const quellen = { B: 12, G: 28 };
  const tripel = k('Citadel', { kosten: '{3}{B}{B}{B}', mw: 6, farben: 'B', ident: 'B' });
  const einfach = k('Elf', { kosten: '{1}{G}', mw: 2 });
  assert.equal(farbabzug(einfach, quellen, 100), 0);
  assert.ok(farbabzug(tripel, quellen, 100) > 15);
  assert.equal(farbabzug(k('Hybrid', { kosten: '{B/G}{B/G}' }), quellen, 100), 0);
});

test('Manabasis: Manasteine zählen als halbe Quelle', () => {
  const stein = k('Siegel', { typ: 'Artifact', kosten: '{2}', mana: 'BG', rollen: ['ramp'], farben: '' });
  assert.deepEqual(zaehleQuellen([[wald, 10], [stein, 1]], 'BG'), { B: 0.5, G: 10.5 });
});
