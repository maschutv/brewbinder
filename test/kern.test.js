const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');

const { liesCsv, schreibeCsv, MANABOX_KOPF } = require('../src/kern/csv.js');
const { wandle } = require('../src/kern/wandler.js');
const { Kartenbank } = require('../src/kern/kartenbank.js');
const { Sammlung } = require('../src/kern/sammlung.js');
const { Decks, pruefe } = require('../src/kern/decks.js');
const { leseText, alsText, deckAusDatei, dekodiere, dateiname } = require('../src/kern/deckdatei.js');
const { passtZusammen, darfAnfuehren } = require('../src/kern/kommandeur.js');
const { oberflaechenDatei, bildQuelle, erlaubterLink } = require('../src/kern/adressen.js');
const { FORMATE } = require('../src/kern/formate.js');
const { sammleDeutsch, verdichteDeutsch, ergaenzeDeutsch, liesDeutsch, deutscherName } = require('../src/kern/deutsch.js');
const { typzeileDeutsch } = require('../src/kern/typzeile.js');
const { kurzeId, langeId, liesDruckbilder } = require('../src/kern/druckbilder.js');
const { slug } = require('../src/kern/quellen.js');

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ALLE_LEGAL = Object.fromEntries(FORMATE.filter((f) => f.legal).map((f) => [f.legal, 'legal']));

/** Scryfall-Karte mit sinnvollen Vorgaben */
function karte(n, name, felder = {}) {
  return {
    id: uuid(n), oracle_id: uuid(1000 + n), name, lang: 'en', layout: 'normal', released_at: '2020-01-01', set: 'tst', set_name: 'Testset', set_type: 'expansion', collector_number: String(n),
    rarity: 'rare', finishes: ['nonfoil', 'foil'], games: ['paper'], prices: { eur: '1.50', eur_foil: '3.00' }, type_line: 'Creature — Elf', mana_cost: '{1}{G}', cmc: 2, oracle_text: '',
    colors: ['G'], color_identity: ['G'], keywords: [], legalities: ALLE_LEGAL, border_color: 'black', edhrec_rank: n * 10, ...felder,
  };
}
const BASIS = [
  karte(1, 'Jötun Grunt', { color_identity: ['W'], colors: ['W'] }),
  karte(2, 'Forest', { type_line: 'Basic Land — Forest', mana_cost: '', cmc: 0, produced_mana: ['G'], colors: [] }),
  karte(3, 'Ezuri, Testanführer', { type_line: 'Legendary Creature — Elf Warrior' }),
  karte(4, 'Fire // Ice', { layout: 'split', color_identity: ['U', 'R'] }),
  karte(5, 'Verbotene Karte', { legalities: { ...ALLE_LEGAL, commander: 'banned' } }),
  karte(6, 'Shadowborn Apostle', { color_identity: ['B'], oracle_text: 'A deck can have any number of cards named Shadowborn Apostle.' }),
  karte(7, 'Partner A', { type_line: 'Legendary Creature — Elf', oracle_text: 'Partner (You can have two commanders if both have partner.)' }),
  karte(8, 'Partner B', { type_line: 'Legendary Creature — Elf', oracle_text: 'Partner (You can have two commanders if both have partner.)' }),
  karte(9, 'Freund', { type_line: 'Legendary Creature — Elf', oracle_text: 'Partner—Friends forever (…)' }),
];

async function bankMit(karten = BASIS) {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'mtg-test-'));
  // Der Wandler verlangt zum Schutz vor abgebrochenen Downloads eine Mindestmenge.
  const fuell = Array.from({ length: 20000 }, (_, i) => karte(5000 + i, `Füllkarte ${i}`));
  const strom = (l) => Readable.from(l.map((x) => `${JSON.stringify(x)}\n`));
  await wandle(strom([...karten, ...fuell]), strom([{ slug: 'mana-dork', taggings: [{ oracle_id: uuid(1001) }] }]), ordner);
  const bank = new Kartenbank(ordner);
  assert.equal(bank.laden(), true);
  return { bank, ordner };
}
const bereit = bankMit();

test('CSV: Anführungszeichen, Kommas und Zeilenumbrüche überstehen Schreiben und Lesen', () => {
  const zeilen = [{ a: 'Jace, der "Große"', b: 'x\ny' }, { a: '', b: '1' }];
  assert.deepEqual(liesCsv(`\ufeff${schreibeCsv(['a', 'b'], zeilen)}`), zeilen);
});

test('Namenssuche ignoriert Akzente und findet einzelne Kartenhälften', async () => {
  const { bank } = await bereit;
  assert.equal(bank.findeName('jotun grunt').name, 'Jötun Grunt');
  assert.equal(bank.findeName('Fire/Ice').name, 'Fire // Ice');
  assert.equal(bank.findeName('Fire').name, 'Fire // Ice');
  assert.equal(bank.findeName('Gibt es nicht'), null);
});

test('Unvollständige Kartendaten werden abgelehnt und überschreiben nichts', async () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'mtg-test-'));
  const strom = (l) => Readable.from(l.map((x) => `${JSON.stringify(x)}\n`));
  await assert.rejects(wandle(strom(BASIS), strom([]), ordner), /unvollständig/);
  assert.deepEqual(fs.readdirSync(ordner), []);
});

test('Ein einzelner Fehlpreis bestimmt nicht den Marktpreis', async () => {
  const { bank } = await bankMit([karte(1, 'Ausreißer', { prices: { eur: '0.02' } }), karte(2, 'Ausreißer', { oracle_id: uuid(1001), prices: { eur: '7.00' } })]);
  assert.equal(bank.findeName('Ausreißer').eur, 7);
});

test('Sammlung: Import, Zusammenzählen, Ändern und verlustfreier Export', async () => {
  const { bank, ordner } = await bankMit();
  const s = new Sammlung(ordner, bank);
  const csv = schreibeCsv(MANABOX_KOPF, [
    { Name: 'Jötun Grunt', 'Set code': 'TST', 'Set name': 'Testset', 'Collector number': '1', Foil: 'foil', Rarity: 'rare', Quantity: 2, 'ManaBox ID': '77', 'Scryfall ID': uuid(1), 'Purchase price': 0.5, Misprint: false, Altered: false, Signed: true, Condition: 'light_played', Language: 'de', Proxy: false, 'Purchase price currency': 'EUR', Added: '2024-01-01T00:00:00.000Z' },
  ]);
  assert.deepEqual(await s.importiere(csv, 'ersetzen'), { zeilen: 1, karten: 2, vorhanden: 0, probleme: [], quelle: 'manabox' });
  assert.equal(s.exportiere(), csv);
  await s.importiere(csv, 'hinzu');
  assert.equal(s.eintraege.length, 1);
  assert.equal(s.bestand().get(uuid(1001)).anzahl, 4);
  assert.equal(s.preis(s.eintraege[0]), 3);

  const uid = s.einfuegen({ druck: uuid(1), anzahl: 1 });
  assert.equal(s.eintraege.length, 2, 'andere Ausführung ist ein eigener Eintrag');
  s.setzeAnzahl(uid, 0);
  assert.equal(new Sammlung(ordner, bank).eintraege.length, 1, 'Änderungen stehen auf der Platte');
  assert.throws(() => s.setzeAnzahl(s.eintraege[0].uid, 1.5), /Ungültige Anzahl/);
  assert.throws(() => s.einfuegen({ druck: uuid(1), anzahl: -1 }), /Ungültige Anzahl/);
});

test('Ein unbrauchbarer Import lässt die Sammlung unverändert', async () => {
  const { bank, ordner } = await bankMit();
  const s = new Sammlung(ordner, bank);
  s.einfuegen({ druck: uuid(1), anzahl: 3 });
  await assert.rejects(s.importiere('foo,bar\n1,2\n', 'ersetzen'), /kein Sammlungs-Export von ManaBox oder Moxfield/);
  await assert.rejects(s.importiere('Name,Scryfall ID\nUnbekannt,\n', 'ersetzen'), /keine einzige bekannte Karte/);
  assert.equal(s.bestand().get(uuid(1001)).anzahl, 3);
});

test('Deckprüfung erkennt Regelverstöße in Commander', async () => {
  const { bank } = await bereit;
  const id = (n) => bank.findeName(n).id;
  const deck = { format: 'commander', karten: [{ karte: id('Ezuri, Testanführer'), anzahl: 1, zone: 'kommandeur' }, { karte: id('Forest'), anzahl: 99, zone: 'haupt' }] };
  assert.deepEqual(pruefe(deck, bank), []);
  deck.karten[1].anzahl = 94;
  deck.karten.push({ karte: id('Füllkarte 1'), anzahl: 2, zone: 'haupt' }, { karte: id('Jötun Grunt'), anzahl: 1, zone: 'haupt' }, { karte: id('Verbotene Karte'), anzahl: 1, zone: 'haupt' });
  const fehler = pruefe(deck, bank).join('|');
  assert.match(fehler, /99 von 100/);
  assert.match(fehler, /Füllkarte 1: 2 Exemplare/);
  assert.match(fehler, /Jötun Grunt passt nicht zur Farbidentität/);
  assert.match(fehler, /Verbotene Karte ist in Commander nicht legal/);
});

test('Deckprüfung: 60-Karten-Formate, Sonderfall beliebig viele Kopien', async () => {
  const { bank } = await bereit;
  const id = (n) => bank.findeName(n).id;
  const deck = (n) => ({ format: 'modern', karten: [{ karte: id('Shadowborn Apostle'), anzahl: 36, zone: 'haupt' }, { karte: id('Forest'), anzahl: 24 - n, zone: 'haupt' }, { karte: id('Füllkarte 1'), anzahl: n, zone: 'haupt' }] });
  assert.deepEqual(pruefe(deck(4), bank), []);
  assert.match(pruefe(deck(5), bank).join(), /5 Exemplare, erlaubt 4/);
});

test('Partner-Regeln', async () => {
  const { bank } = await bereit;
  const k = (n) => bank.findeName(n);
  assert.equal(passtZusammen(k('Partner A'), k('Partner B')), true);
  assert.equal(passtZusammen(k('Partner A'), k('Freund')), false);
  assert.equal(passtZusammen(k('Partner A'), k('Ezuri, Testanführer')), false);
  assert.equal(darfAnfuehren(k('Jötun Grunt'), 'commander'), false);
});

test('Decklisten: gängige Schreibweisen werden gelesen und wieder ausgegeben', async () => {
  const { bank } = await bereit;
  const r = leseText('Commander (1)\n1x Ezuri, Testanführer (TST) 3 *F*\n\nDeck:\n4 Forest [TST]\nFire // Ice\n2 Quatschkarte\n\nSideboard\n1 Jötun Grunt', bank);
  assert.deepEqual(r.unbekannt, ['2 Quatschkarte']);
  assert.deepEqual(r.karten.map((e) => [bank.karte(e.karte).name, e.anzahl, e.zone]), [['Ezuri, Testanführer', 1, 'kommandeur'], ['Forest', 4, 'haupt'], ['Fire // Ice', 1, 'haupt'], ['Jötun Grunt', 1, 'side']]);
  assert.deepEqual(leseText(alsText(r, bank, { mitDruck: true }), bank).karten, r.karten);
});

test('Decks: speichern, belegte Karten zählen, löschen', async () => {
  const { bank, ordner } = await bankMit();
  const d = new Decks(ordner, bank);
  const id = bank.findeName('Füllkarte 1').id;
  const deck = d.speichern({ name: '  ', format: 'modern', karten: [{ karte: id, anzahl: 2, zone: 'haupt' }, { karte: id, anzahl: 1, zone: 'haupt' }, { karte: 'unbekannt', anzahl: 1, zone: 'haupt' }] });
  assert.equal(deck.name, 'Neues Deck');
  assert.deepEqual(deck.karten, [{ karte: id, anzahl: 3, zone: 'haupt' }]);
  assert.equal(d.belegt().get(id), 3);
  assert.equal(d.belegt(deck.id).size, 0);
  d.loesche(deck.id);
  assert.equal(new Decks(ordner, bank).liste.length, 0);
  assert.throws(() => d.loesche(deck.id), /gibt es nicht mehr/);
});

test('Interne Adressen: keine Ausbrüche aus dem Ordner, nur bekannte Bildquellen', () => {
  const w = path.resolve('ui');
  assert.equal(oberflaechenDatei(w, 'app://ui/js/app.js').datei, path.join(w, 'js', 'app.js'));
  for (const boese of ['app://ui/..%2f..%2fpackage.json', 'app://ui/%2e%2e/main.js', 'app://andere/index.html', 'app://ui/index.html%00.js', 'file:///c:/x.html']) {
    const r = oberflaechenDatei(w, boese);
    assert.ok(r === null || r.datei.startsWith(w + path.sep), boese);
  }
  assert.equal(bildQuelle(`karte://bild/grid/front/${uuid(1)}`).quelle, `https://cards.scryfall.io/grid/front/0/0/${uuid(1)}.webp`);
  assert.equal(bildQuelle(`karte://bild/large/back/${uuid(1)}`).quelle, `https://cards.scryfall.io/large/back/0/0/${uuid(1)}.jpg`);
  assert.equal(bildQuelle('karte://symbol/WU').quelle, 'https://svgs.scryfall.io/card-symbols/WU.svg');
  for (const boese of ['karte://bild/grid/front/../../x', 'karte://bild/riesig/front/' + uuid(1), 'karte://symbol/../x', 'karte://anders/x']) assert.equal(bildQuelle(boese), null, boese);
  assert.equal(erlaubterLink('https://www.cardmarket.com/de/Magic'), true);
  assert.equal(erlaubterLink('https://www.cardmarket.com.boese.example/'), false);
  assert.equal(erlaubterLink('https://github.com/Card-Forge/forge'), false);
  assert.equal(erlaubterLink('file:///c:/windows'), false);
});

test('EDHREC-Kurznamen', () => {
  assert.equal(slug("Atraxa, Praetors' Voice"), 'atraxa-praetors-voice');
  assert.equal(slug('Esika, God of the Tree // The Prismatic Bridge'), 'esika-god-of-the-tree');
  assert.equal(slug('Jötun Grunt'), 'jotun-grunt');
});

test('Deckdatei: ManaBox-Text mit Set, Nummer, Foil, Kommandeur-Block und Tokens', async () => {
  const { bank } = await bereit;
  const r = leseText('// COMMANDER\n1 Ezuri, Testanführer (TST) 3 *F*\n\n2 Forest (TST) 2\n1 Fremder Name (TST) 1\n\n// SIDEBOARD\n1 Fire // Ice (TST) 4\n\n// MAYBEBOARD\n1 Füllkarte 1\n\n// TOKENS\n1 Elf Warrior (TTST) 5', bank);
  assert.deepEqual(r.unbekannt, []);
  assert.deepEqual(r.karten.map((e) => [bank.karte(e.karte).name, e.anzahl, e.zone, e.druck ?? null, e.foil ?? null]), [
    ['Ezuri, Testanführer', 1, 'kommandeur', uuid(3), 'foil'], ['Forest', 2, 'haupt', uuid(2), null], ['Jötun Grunt', 1, 'haupt', uuid(1), null],
    ['Fire // Ice', 1, 'side', uuid(4), null], ['Füllkarte 1', 1, 'vielleicht', null, null],
  ]);
});

test('Deckdatei: Format und Kommandeur werden ohne Überschriften erkannt', async () => {
  const { bank } = await bereit;
  const viele = Array.from({ length: 64 }, (_, i) => `1 Füllkarte ${i}`).join('\n');
  const c = deckAusDatei('Mein Elfendeck.txt', `1 Ezuri, Testanführer\n${viele}\n\n35 Forest\n`, bank);
  assert.deepEqual([c.name, c.format, c.anzahl], ['Mein Elfendeck', 'commander', 100]);
  assert.deepEqual(c.karten.filter((e) => e.zone !== 'haupt').map((e) => [bank.karte(e.karte).name, e.zone]), [['Ezuri, Testanführer', 'kommandeur']]);
  assert.deepEqual(pruefe(c, bank), []);
  assert.deepEqual(pruefe(deckAusDatei('x.txt', `Commander\n1 Ezuri, Testanführer\n${viele}\n35 Forest`, bank), bank), []);
  const sechzig = deckAusDatei('y.txt', `${Array.from({ length: 10 }, (_, i) => `4 Füllkarte ${i}`).join('\n')}\n20 Forest\n\n3 Füllkarte 20`, bank);
  assert.equal(sechzig.karten.filter((e) => e.zone === 'side').length, 1);
  assert.deepEqual(pruefe(sechzig, bank), []);
});

test('Deckdatei: Kodierungen und Dateinamen', () => {
  for (const b of [Buffer.from('\ufeff1 Jötun', 'utf8'), Buffer.from('\ufeff1 Jötun', 'utf16le'), Buffer.from('1 Jötun', 'latin1')]) assert.equal(dekodiere(b), '1 Jötun');
  assert.deepEqual(['Krenko: "Gobbos" / B4', '..\\..\\x', 'CON', ' . '].map(dateiname), ['Krenko Gobbos B4', 'x', 'CON_', 'Deck']);
});

test('Karten in eigenen Decks zählen zur Sammlung, auch nach Änderungen am Deck und neuem Sammlungsimport', async () => {
  const { bank, ordner } = await bankMit();
  const d = new Decks(ordner, bank);
  const s = new Sammlung(ordner, bank, () => d.eigeneKarten());
  const [a, b] = [bank.findeName('Füllkarte 1'), bank.findeName('Füllkarte 2')];
  s.einfuegen({ druck: a.druck, anzahl: 1 });
  const karten = [{ karte: a.id, anzahl: 2, zone: 'haupt', druck: a.druck, foil: 'foil' }];
  const deck = d.speichern({ name: 'Meins', format: 'modern', karten, besitz: karten });
  assert.equal(s.bestand().get(a.id).anzahl, 3);
  assert.equal(s.listenbestand().get(a.id).anzahl, 1);
  assert.deepEqual(s.ansicht().map((e) => [e.name, e.anzahl, e.foil, e.setName, e.deck?.name ?? null]), [['Füllkarte 1', 1, 'normal', 'Testset', null], ['Füllkarte 1', 2, 'foil', 'Testset', 'Meins']]);
  // Eine eingetauschte Karte wird nicht zu Besitz.
  d.speichern({ id: deck.id, name: 'Meins', format: 'modern', karten: [...karten, { karte: b.id, anzahl: 2, zone: 'haupt' }] });
  d.gibHerausgenommeneFrei(() => assert.fail('Es wurde nichts herausgenommen'));
  assert.equal(s.bestand().has(b.id), false);
  await s.importiere(`Name,Scryfall ID,Quantity\nFüllkarte 2,${b.druck},1`, 'ersetzen');
  assert.equal(s.bestand().get(a.id).anzahl, 2);
  assert.equal(s.exportiere().includes('Füllkarte 1,'), false);
  assert.deepEqual(new Decks(ordner, bank).orte().get(b.id), ['Meins']);
  d.setzeBesitz(deck.id, false);
  assert.equal(s.bestand().has(a.id), false);
});

test('Aus dem Deck genommene Karten stehen danach nur noch in der Sammlung', async () => {
  const { bank, ordner } = await bankMit(ZWEI_DRUCKE);
  const d = new Decks(ordner, bank);
  const s = new Sammlung(ordner, bank, () => d.eigeneKarten());
  const x = uuid(1020);
  const karten = [{ karte: x, anzahl: 2, zone: 'haupt', druck: uuid(20), foil: 'normal' }, { karte: x, anzahl: 1, zone: 'haupt', druck: uuid(21), foil: 'foil' }, { karte: uuid(1001), anzahl: 1, zone: 'haupt' }];
  const { id } = d.speichern({ name: 'Meins', format: 'modern', karten, besitz: karten });
  const stand = () => s.ansicht().filter((e) => e.karte === x).map((e) => [e.druck, e.foil, e.anzahl, e.deck?.name ?? null]).sort();
  const aendere = (neu) => {
    d.speichern({ id, name: 'Meins', format: 'modern', karten: neu });
    d.gibHerausgenommeneFrei((k) => s.uebernimm(k));
    assert.equal(s.bestand().get(x).anzahl, 3); // Der Besitz bleibt immer gleich.
  };
  aendere([{ ...karten[0], anzahl: 1 }, karten[1], karten[2]]);
  assert.deepEqual(stand(), [[uuid(20), 'normal', 1, null], [uuid(20), 'normal', 1, 'Meins'], [uuid(21), 'foil', 1, 'Meins']]);
  aendere([{ ...karten[0], anzahl: 1 }, { ...karten[1], zone: 'vielleicht' }, karten[2]]);
  assert.deepEqual(stand(), [[uuid(20), 'normal', 1, null], [uuid(20), 'normal', 1, 'Meins'], [uuid(21), 'foil', 1, null]]);
  aendere([]);
  assert.deepEqual(stand(), [[uuid(20), 'normal', 2, null], [uuid(21), 'foil', 1, null]]);
  assert.equal(d.hole(id).besitz, null);
  assert.equal(new Sammlung(ordner, bank).bestand().get(x).anzahl, 3); // Auch gespeichert, und vom Deck unabhängig.
  d.loesche(id);
  assert.equal(s.bestand().get(x).anzahl, 3);
});

const ZWEI_DRUCKE = [...BASIS, karte(20, 'Zweifach'), { ...karte(20, 'Zweifach'), id: uuid(21), set: 'alt', set_name: 'Altes Set', collector_number: '7a' }];

test('Edition und Foil ändern: ganze Einträge, einzelne Exemplare, Zusammenlegen', async () => {
  const { bank, ordner } = await bankMit(ZWEI_DRUCKE);
  const s = new Sammlung(ordner, bank);
  const uid = s.einfuegen({ druck: uuid(20), anzahl: 3 });
  const neu = { druck: uuid(21), foil: 'foil', zustand: 'near_mint', sprache: 'de' };
  const zwei = s.aendere(uid, { ...neu, anzahl: 1 });
  assert.deepEqual(s.ansicht().map((e) => [e.setName, e.nr, e.foil, e.sprache, e.anzahl]), [['Altes Set', '7a', 'foil', 'de', 1], ['Testset', '20', 'normal', 'en', 2]]);
  assert.equal(s.aendere(uid, neu), zwei); // gleicher Druck: wird zusammengelegt
  assert.deepEqual(s.eintraege.map((e) => e.anzahl), [3]);
  assert.throws(() => s.aendere(zwei, { ...neu, druck: uuid(1) }), /passt nicht/);
});

test('Sprache und Zustand: auch für Karten, die über ein Deck zur Sammlung gehören', async () => {
  const { bank, ordner } = await bankMit(ZWEI_DRUCKE);
  const d = new Decks(ordner, bank);
  const s = new Sammlung(ordner, bank, () => d.eigeneKarten());
  const karten = [{ karte: uuid(1020), anzahl: 3, zone: 'haupt', druck: uuid(20) }];
  const deck = d.speichern({ name: 'x', format: 'modern', karten, besitz: karten });
  const [eins] = d.eigeneKarten();
  assert.deepEqual([eins.sprache, eins.zustand, eins.anzahl], ['en', 'near_mint', 3]);
  d.setzeAusgabe(deck.id, eins, { druck: uuid(20), foil: 'normal', sprache: 'de', zustand: 'excellent', anzahl: 1 });
  const stand = () => d.eigeneKarten().map((e) => [e.anzahl, e.sprache, e.zustand]).sort();
  assert.deepEqual(stand(), [[1, 'de', 'excellent'], [2, 'en', 'near_mint']]);
  assert.deepEqual(d.hole(deck.id).karten, karten, 'das Deck selbst bleibt gleich');
  // Das deutsche Exemplar zurück auf Englisch: wieder ein Eintrag mit 3.
  const deutsch = d.eigeneKarten().find((e) => e.sprache === 'de');
  d.setzeAusgabe(deck.id, deutsch, { druck: uuid(20), foil: 'normal', sprache: 'en', zustand: 'near_mint' });
  assert.deepEqual(stand(), [[3, 'en', 'near_mint']]);
  assert.deepEqual(d.hole(deck.id).besitz, [{ karte: uuid(1020), druck: uuid(20), foil: 'normal', anzahl: 3 }]);
  // Aus dem Deck genommen, behält das Exemplar Sprache und Zustand in der Sammlung.
  d.setzeAusgabe(deck.id, d.eigeneKarten()[0], { druck: uuid(20), foil: 'normal', sprache: 'ja', zustand: 'played', anzahl: 1 });
  d.speichern({ id: deck.id, name: 'x', format: 'modern', karten: [{ ...karten[0], anzahl: 2 }] });
  d.gibHerausgenommeneFrei((k) => s.uebernimm(k));
  assert.equal(s.bestand().get(uuid(1020)).anzahl, 3);
  assert.deepEqual(s.eintraege.map((e) => [e.anzahl, e.sprache, e.zustand]), [[1, 'ja', 'played']]);
});

test('Edition im Deck wechseln nimmt das eigene Exemplar mit; Text behält Set, Nummer und Foil', async () => {
  const { bank, ordner } = await bankMit(ZWEI_DRUCKE);
  const d = new Decks(ordner, bank);
  const karten = [{ karte: uuid(1020), anzahl: 1, zone: 'haupt', druck: uuid(20) }, { karte: uuid(1020), anzahl: 1, zone: 'side', druck: uuid(1) }];
  const deck = d.speichern({ name: 'x', format: 'modern', karten, besitz: [karten[0]] });
  assert.equal(deck.karten[1].druck, undefined); // fremder Druck wird verworfen
  d.setzeAusgabe(deck.id, { karte: uuid(1020), druck: uuid(20), foil: 'normal' }, { druck: uuid(21), foil: 'etched' }, 'haupt');
  assert.deepEqual(deck.besitz, [{ karte: uuid(1020), druck: uuid(21), foil: 'etched', anzahl: 1 }]);
  // Nur das Aussehen im Deck: Der Besitz bleibt, wie er ist, und lässt sich danach trotzdem noch umstellen.
  const nurAnsicht = d.speichern({ name: 'y', format: 'modern', karten: [karten[0]], besitz: [karten[0]] });
  d.setzeAusgabe(nurAnsicht.id, { karte: uuid(1020), druck: uuid(20), foil: 'normal' }, { druck: uuid(21), foil: 'foil' }, 'haupt', false);
  assert.deepEqual([nurAnsicht.karten[0].druck, nurAnsicht.besitz[0].druck, nurAnsicht.besitz[0].foil], [uuid(21), uuid(20), 'normal']);
  d.setzeAusgabe(nurAnsicht.id, { karte: uuid(1020), druck: uuid(21), foil: 'foil' }, { druck: uuid(21), foil: 'etched' }, 'haupt', true);
  assert.deepEqual([nurAnsicht.besitz[0].druck, nurAnsicht.besitz[0].foil], [uuid(21), 'etched']);
  const text = alsText(deck, bank, { mitDruck: true });
  assert.equal(text, 'Deck\n1 Zweifach (ALT) 7a *E*\n\nSideboard\n1 Zweifach\n');
  assert.deepEqual(leseText(text, bank).karten, deck.karten);
});

test('Moxfield: Sammlung lesen und schreiben, eigener Abgleich neben ManaBox', async () => {
  const { bank, ordner } = await bankMit(ZWEI_DRUCKE);
  const s = new Sammlung(ordner, bank);
  await s.importiere(`Name,Scryfall ID,Quantity\nForest,${uuid(2)},2`, 'ersetzen');
  const moxfield = '\ufeff"Count","Tradelist Count","Name","Edition","Condition","Language","Foil","Tags","Last Modified","Collector Number","Alter","Proxy","Purchase Price"\n'
    + '"2","0","Zweifach","alt","LP","German","etched","","2024-05-01 10:00:00.000000","7a","TRUE","False","1.25"\n'
    + '"1","0","Zweifach","tst","Near Mint","English","","","","20","","","",\n';
  const r = await s.importiere(moxfield, 'hinzu');
  assert.deepEqual([r.quelle, r.karten, r.probleme], ['moxfield', 3, []]);
  const e = s.eintraege.find((x) => x.druck === uuid(21));
  assert.deepEqual([e.anzahl, e.foil, e.zustand, e.sprache, e.altered, e.proxy, e.kaufpreis, e.hinzugefuegt], [2, 'etched', 'excellent', 'de', true, false, 1.25, '2024-05-01T10:00:00.000Z']);
  // Für ManaBox ist alles aus Moxfield neu, für Moxfield nur der Wald aus ManaBox.
  assert.deepEqual(s.neueEintraege().map((x) => x.anzahl).sort(), [1, 2]);
  assert.deepEqual(s.neueEintraege('moxfield').map((x) => [x.druck, x.anzahl]), [[uuid(2), 2]]);
  const aus = liesCsv(s.exportiere(false, 'moxfield'));
  assert.deepEqual(Object.keys(aus[0]), ['Count', 'Name', 'Edition', 'Condition', 'Language', 'Foil', 'Collector Number', 'Alter', 'Playtest Card', 'Purchase Price']);
  assert.deepEqual(aus.find((z) => z.Edition === 'alt'), { Count: '2', Name: 'Zweifach', Edition: 'alt', Condition: 'Lightly Played', Language: 'de', Foil: 'etched', 'Collector Number': '7a', Alter: 'TRUE', 'Playtest Card': 'FALSE', 'Purchase Price': '1.25' });
  // Wieder eingelesen ergibt sich derselbe Bestand.
  const zweite = new Sammlung(fs.mkdtempSync(path.join(os.tmpdir(), 'mx-')), bank);
  await zweite.importiere(s.exportiere(false, 'moxfield'), 'ersetzen');
  assert.deepEqual(zweite.eintraege.map((x) => [x.druck, x.anzahl, x.foil, x.zustand, x.sprache]).sort(), s.eintraege.map((x) => [x.druck, x.anzahl, x.foil, x.zustand, x.sprache]).sort());
  s.merkeAbgleich('moxfield');
  assert.equal(new Sammlung(ordner, bank).neueEintraege('moxfield').length, 0);
  assert.throws(() => s.exportiere(false, 'archidekt'), /Unbekanntes Programm/);
});

test('Import mit Abgleich: nur was über den Bestand hinausgeht, Vorschau vorher', async () => {
  const { bank, ordner } = await bankMit(ZWEI_DRUCKE);
  const s = new Sammlung(ordner, bank, () => [{ druck: uuid(21), foil: 'normal', anzahl: 1 }]); // eine Karte steckt in einem Deck
  s.einfuegen({ druck: uuid(20), anzahl: 2 });
  s.einfuegen({ druck: uuid(20), anzahl: 1, foil: 'foil' });
  const datei = '"Count","Name","Edition","Condition","Language","Foil","Collector Number"\n'
    + '"3","Zweifach","tst","LP","German","","20"\n"1","Zweifach","tst","NM","English","foil","20"\n"2","Zweifach","alt","NM","English","","7a"\n';
  const gelesen = await s.lies(datei);
  assert.deepEqual(s.vorschau(gelesen), { quelle: 'moxfield', zeilen: 3, karten: 6, vorhanden: 4, neu: 2, probleme: 0, sammlung: 3 });
  assert.equal(s.eintraege.length, 2, 'die Vorschau ändert nichts');
  const r = s.uebernimmImport(gelesen, 'abgleich');
  assert.deepEqual([r.karten, r.vorhanden], [2, 4]);
  const zaehle = (druck, foil) => s.eintraege.filter((e) => e.druck === druck && e.foil === foil).reduce((n, e) => n + e.anzahl, 0);
  assert.deepEqual([zaehle(uuid(20), 'normal'), zaehle(uuid(20), 'foil'), zaehle(uuid(21), 'normal')], [3, 1, 1]);
  // Dieselbe Datei noch einmal: nichts Neues, und Moxfield gilt danach als abgeglichen.
  assert.equal((await s.importiere(datei, 'abgleich')).karten, 0);
  assert.equal(s.neueEintraege('moxfield').length, 1, 'nur die eigenen 2 normalen von vorher kennt Moxfield noch nicht ganz');
  await assert.rejects(s.importiere(datei, 'irgendwas'), /Unbekannte Import-Art/);
});

test('ManaBox-Abgleich: nur neue Karten werden exportiert', async () => {
  const { bank, ordner } = await bankMit();
  const s = new Sammlung(ordner, bank);
  await s.importiere(`Name,Scryfall ID,Quantity\nForest,${uuid(2)},2`, 'ersetzen');
  assert.equal(s.neueEintraege().length, 0);
  s.einfuegen({ druck: uuid(2), anzahl: 3 });
  s.einfuegen({ druck: uuid(1), anzahl: 1, foil: 'foil' });
  assert.deepEqual(liesCsv(s.exportiere(true)).map((z) => [z.Name, z.Quantity, z.Foil]), [['Forest', '3', 'normal'], ['Jötun Grunt', '1', 'foil']]);
  s.merkeAbgleich();
  assert.equal(new Sammlung(ordner, bank).neueEintraege().length, 0);
  await s.importiere(`Name,Scryfall ID,Quantity\nForest,${uuid(2)},1`, 'hinzu');
  assert.equal(s.neueEintraege().length, 0);
});

test('Warteschlange: begrenzt gleichzeitige Aufgaben, Neuestes zuerst, wiederholt Fehler', async () => {
  const { Warteschlange } = require('../src/kern/warteschlange.js');
  const w = new Warteschlange({ gleichzeitig: 2, versuche: 3, pauseMs: 1 });
  let laufend = 0;
  let hoechstens = 0;
  const reihenfolge = [];
  const aufgabe = (n) => async () => {
    hoechstens = Math.max(hoechstens, ++laufend);
    await new Promise((r) => setImmediate(r));
    laufend--;
    reihenfolge.push(n);
    return n;
  };
  assert.deepEqual(await Promise.all([1, 2, 3, 4, 5].map((n) => w.hole(aufgabe(n)))), [1, 2, 3, 4, 5]);
  assert.equal(hoechstens, 2);
  assert.deepEqual(reihenfolge, [1, 2, 5, 4, 3]);

  let anlaeufe = 0;
  const wackelig = async () => {
    if (++anlaeufe < 3) throw new Error('kurz weg');
    return 'da';
  };
  assert.equal(await w.hole(wackelig), 'da');
  let einmal = 0;
  await assert.rejects(w.hole(async () => {
    einmal++;
    throw Object.assign(new Error('404'), { endgueltig: true });
  }), /404/);
  assert.equal(einmal, 1);
});

test('Deutsche Namen: jüngste Fassung zuerst, ältere bleiben, geteilte Karten ohne Doppelung', () => {
  const karten = new Map();
  const de = (felder) => ({ oracle_id: 'a', name: 'Craw Wurm', lang: 'de', released_at: '2000-01-01', ...felder });
  sammleDeutsch(karten, de({ printed_name: 'Zackenwurm', released_at: '2010-01-01', printed_type_line: 'Kreatur — Wurm' }));
  sammleDeutsch(karten, de({ printed_name: 'Gekrümmter Wurm', printed_type_line: 'Wurm' }));
  sammleDeutsch(karten, de({ oracle_id: 'b', name: 'Find // Finality', card_faces: [{ printed_name: 'Auftreiben // Aufreiben' }, { printed_name: 'Auftreiben // Aufreiben' }] }));
  sammleDeutsch(karten, de({ oracle_id: 'c', name: 'Fire // Ice', card_faces: [{ printed_name: 'Feuer' }, { printed_name: 'Eis' }] }));
  assert.deepEqual(verdichteDeutsch(karten), { a: [['Zackenwurm', 'Gekrümmter Wurm'], 'Kreatur — Wurm', ''], b: [['Auftreiben // Aufreiben'], '', ''], c: [['Feuer // Eis'], '', ''] });
});

test('Suche und Decklisten verstehen deutsche Namen, Englisch geht vor', async () => {
  const { ordner } = await bankMit();
  fs.writeFileSync(path.join(ordner, 'deutsch.json'), JSON.stringify({
    [uuid(1001)]: [['Jötun-Grobian'], 'Kreatur — Riese', ''], [uuid(1002)]: [['Wald'], 'Standardland — Wald', ''], [uuid(1004)]: [['Feuer // Eis'], '', ''],
    [uuid(1006)]: [['Großer Füßling', 'Forest'], '', ''],
  }));
  const bank = new Kartenbank(ordner);
  bank.laden();
  const namen = (text) => bank.sucheNamen(text).map((k) => k.name);
  assert.deepEqual(namen('wald'), ['Forest']);
  assert.deepEqual(namen('jotun'), ['Jötun Grunt']);
  assert.deepEqual(namen('FUSSLING'), ['Shadowborn Apostle']);
  assert.equal(bank.deutscherTreffer(bank.findeName('Wald'), 'wal'), 'Wald');
  assert.equal(bank.deutscherTreffer(bank.findeName('Forest'), 'for'), null);
  assert.equal(bank.findeName('Forest').id, uuid(1002));
  assert.equal(bank.findeName('Feuer').name, 'Fire // Ice');
  assert.equal(leseText('2 Wald', bank).karten[0].karte, uuid(1002));
});

test('Typzeilen auf Deutsch', () => {
  assert.equal(typzeileDeutsch('Legendary Creature — Elf Noble'), 'Legendäre Kreatur — Elf, Adliger');
  assert.equal(typzeileDeutsch('Legendary Artifact'), 'Legendäres Artefakt');
  assert.equal(typzeileDeutsch('Enchantment Creature — God // Instant'), 'Verzauberungskreatur — Gott // Spontanzauber');
  assert.equal(typzeileDeutsch('Basic Snow Land — Forest'), 'Verschneites Standardland — Wald');
  assert.equal(typzeileDeutsch('Creature — Wurzel'), 'Kreatur — Wurzel', 'Unbekanntes bleibt stehen');
});

test('Deutsche Anzeigenamen: zweiteilige Karten ohne Lücken', () => {
  assert.equal(deutscherName('Lightning Bolt', ['Blitzschlag', 'Alt']), 'Blitzschlag');
  assert.equal(deutscherName('Shivan Dragon', []), 'Shivan Dragon');
  assert.equal(deutscherName('Adventurous Eater // Have a Bite', ['Abenteuerlustiger Gourmet // ']), 'Abenteuerlustiger Gourmet // Have a Bite');
  assert.equal(deutscherName('Feral Deathgorger // Dusk Sight', ['Feral Deathgorger // Dämmersicht', 'Wilder Todesfresser // Dämmersicht']), 'Wilder Todesfresser // Dämmersicht');
});

test('Deutsche Kartenbilder: dieselbe Ausgabe, sonst ein Musterdruck, Ausschnitte bleiben', () => {
  assert.equal(langeId(kurzeId(uuid(7))), uuid(7));
  const bank = new Kartenbank('gibt-es-nicht');
  bank.karten = [{ id: 'a', druck: uuid(1) }, { id: 'b', druck: uuid(2) }];
  for (const d of [[uuid(1), 'a', 'khm', '1', 'common', 1, 1, 1, '2021-01-01', 0, 1], [uuid(2), 'b', 'sld', '9', 'rare', 1, 1, 1, '2022-01-01', 0, 1], [uuid(3), 'b', 'm21', '300', 'rare', 1, 1, 1, '2020-07-01', 0, 1], [uuid(4), 'b', 'm21', '12', 'rare', 1, 1, 1, '2020-07-01', 0, 1]]) bank.druckAufnehmen(d);
  const bild = bank.deutscheBilder({ khm: { 1: kurzeId(uuid(11)) }, m21: { 12: kurzeId(uuid(14)), 300: kurzeId(uuid(13)) } });
  assert.deepEqual([...bild], [[uuid(1), uuid(11)], [uuid(3), uuid(13)], [uuid(4), uuid(14)]]);
  assert.deepEqual(bank.karten.map((k) => k.muster), [undefined, uuid(4)]);
  assert.ok(bildQuelle(`karte://bild/grid/front/${uuid(1)}`, bild).quelle.includes(uuid(11)));
  assert.ok(bildQuelle(`karte://bild/art/front/${uuid(1)}`, bild).quelle.includes(uuid(1)));
  assert.ok(bildQuelle(`karte://bild/grid/front/${uuid(2)}`, bild).quelle.includes(uuid(2)));
});

test('Neuere deutsche Karten werden seitenweise ergänzt', async () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'mtg-test-'));
  const adressen = [];
  const n = await ergaenzeDeutsch(ordner, async (url) => {
    adressen.push(url);
    const nr = adressen.length;
    return { data: [{ oracle_id: `neu${nr}`, id: uuid(50 + nr), set: 'neu', collector_number: String(nr), image_status: nr === 1 ? 'lowres' : 'placeholder', name: 'New', printed_name: `Neu ${nr}`, released_at: '2099-01-01' }], has_more: nr === 1, next_page: 'https://api.scryfall.com/seite2' };
  });
  assert.equal(n, 2);
  assert.equal(adressen[1], 'https://api.scryfall.com/seite2');
  assert.deepEqual(liesDeutsch(ordner).karten.neu2[0], ['Neu 2']);
  assert.deepEqual(liesDruckbilder(ordner).neu, { 1: kurzeId(uuid(51)) }, 'nur echte Bilder zählen');
});
