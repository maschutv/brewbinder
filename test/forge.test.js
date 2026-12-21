const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { istForge, findeForge, version, deckordner, liesEditionen, deckText, schreibeDeck, forgeName } = require('../src/kern/forge.js');
const { dateiname } = require('../src/kern/deckdatei.js');

function forgeOrdner() {
  const o = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-'));
  fs.mkdirSync(path.join(o, 'res', 'editions'), { recursive: true });
  fs.writeFileSync(path.join(o, 'forge.exe'), '');
  fs.writeFileSync(path.join(o, 'forge-gui-desktop-2.0.9-jar-with-dependencies.jar'), '');
  fs.writeFileSync(path.join(o, 'forge-gui-desktop-2.0.16-jar-with-dependencies.jar'), '');
  fs.writeFileSync(path.join(o, 'res', 'editions', 'Kaldheim.txt'), '[metadata]\nCode=KHM\nDate=2021-02-05\nScryfallCode=KHM\n\n[cards]\n1 C Axgard Braggart @Svetlin Velinov\n114 M Valki, God of Lies @Yongjae Choi\n');
  fs.writeFileSync(path.join(o, 'res', 'editions', 'The List.txt'), '[metadata]\nCode=PLIST\nDate=2020-01-01\nScryfallCode=PLST\n\n[cards]\n1 U Fire // Ice @Franz Vohwinkel\n');
  fs.writeFileSync(path.join(o, 'res', 'editions', 'Zukunft.txt'), '[metadata]\nCode=ZZZ\nDate=2999-01-01\n\n[cards]\n1 C Neue Karte\n');
  return o;
}

test('Forge: von selbst gefunden, auch entpackt im Download-Ordner', () => {
  const heim = fs.mkdtempSync(path.join(os.tmpdir(), 'heim-'));
  assert.equal(findeForge(heim, {}), null);
  const o = forgeOrdner();
  const ziel = path.join(heim, 'Downloads', 'forge-2.0.16', 'forge');
  fs.mkdirSync(path.dirname(ziel), { recursive: true });
  fs.cpSync(o, ziel, { recursive: true });
  assert.equal(findeForge(heim, {}), ziel);
});

test('Forge: Ordner, Version, Kartenbestand und Deckordner', () => {
  const o = forgeOrdner();
  assert.equal(istForge(o), true);
  assert.equal(istForge(path.join(o, 'res')), false);
  assert.equal(version(o), '2.0.16');
  const e = liesEditionen(o);
  assert.ok(e.namen.has('valki, god of lies') && e.namen.has('fire // ice'));
  assert.equal(e.sets.get('plst').code, 'PLIST');
  assert.equal(e.stand, '2021-02-05', 'angekündigte Sets zählen nicht als Stand');
  assert.equal(deckordner(o, { APPDATA: 'C:\\A' }), path.join('C:\\A', 'Forge', 'decks'));
  fs.writeFileSync(path.join(o, 'forge.profile.properties'), 'userDir=\ndecksDir=Meine Decks\n');
  assert.equal(deckordner(o, {}), path.join(o, 'Meine Decks'));
});

test('Forge: Deckdatei mit Editionen, unbekannten Karten und ohne fremde Decks zu überschreiben', () => {
  const o = forgeOrdner();
  const e = liesEditionen(o);
  assert.equal(forgeName({ name: 'Valki, God of Lies // Tibalt, Cosmic Impostor', layout: 'modal_dfc' }), 'Valki, God of Lies');
  assert.equal(forgeName({ name: 'Fire // Ice', layout: 'split' }), 'Fire // Ice');
  const deck = { name: 'Test: Deck', format: 'commander', karten: [
    { name: 'Valki, God of Lies // Tibalt, Cosmic Impostor', layout: 'modal_dfc', anzahl: 1, zone: 'kommandeur', set: 'khm' },
    { name: 'Fire // Ice', layout: 'split', anzahl: 1, zone: 'haupt', set: 'plst' },
    { name: 'Axgard Braggart', layout: 'normal', anzahl: 1, zone: 'haupt', set: 'sld' },
    { name: 'Ganz Neu', layout: 'normal', anzahl: 2, zone: 'haupt', set: null },
  ] };
  const { text, unterordner, unbekannt } = deckText(deck, e);
  assert.equal(unterordner, 'commander');
  assert.deepEqual(unbekannt, ['Ganz Neu']);
  assert.match(text, /\[Commander\]\n1 Valki, God of Lies\|KHM\n\[Main\]\n1 Fire \/\/ Ice\|PLIST\n1 Axgard Braggart\n2 Ganz Neu\n\[Sideboard\]\n$/);
  const ziel = path.join(o, 'decks');
  fs.mkdirSync(path.join(ziel, 'commander'), { recursive: true });
  fs.writeFileSync(path.join(ziel, 'commander', 'Test Deck.dck'), '[metadata]\nName=Test Deck\n[Main]\n1 Island\n');
  const erst = schreibeDeck(ziel, deck, e, dateiname);
  assert.equal(path.basename(erst.datei), 'Test Deck (Brewbinder).dck', 'das Deck aus Forge bleibt');
  assert.equal(fs.readFileSync(path.join(ziel, 'commander', 'Test Deck.dck'), 'utf8'), '[metadata]\nName=Test Deck\n[Main]\n1 Island\n');
  assert.equal(schreibeDeck(ziel, { ...deck, karten: deck.karten.slice(0, 1) }, e, dateiname).datei, erst.datei, 'eigene Datei wird ersetzt');
  assert.doesNotMatch(fs.readFileSync(erst.datei, 'utf8'), /Fire/);
  assert.equal(schreibeDeck(ziel, { ...deck, format: 'modern' }, e, dateiname).unterordner, 'constructed');
});
