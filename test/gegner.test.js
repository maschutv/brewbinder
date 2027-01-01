const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { liesEditionen, deckText, kernName, liesFertigdeck, liesFertigdecks } = require('../src/gegner/deckdatei.js');

const neuerOrdner = (n) => fs.mkdtempSync(path.join(os.tmpdir(), n));
function kernOrdner() {
  const o = neuerOrdner('kern-');
  const lege = (datei, text) => {
    fs.mkdirSync(path.dirname(path.join(o, 'res', datei)), { recursive: true });
    fs.writeFileSync(path.join(o, 'res', datei), text);
  };
  lege('editions/Kaldheim.txt', '[metadata]\nCode=KHM\nDate=2021-02-05\nScryfallCode=KHM\n\n[cards]\n1 C Axgard Braggart @Svetlin Velinov\n114 M Valki, God of Lies @Yongjae Choi\n');
  lege('editions/The List.txt', '[metadata]\nCode=PLIST\nDate=2020-01-01\nScryfallCode=PLST\n\n[cards]\n1 U Fire // Ice @Franz Vohwinkel\n');
  lege('quest/commanderprecons/a.dck', '[metadata]\nName=Elven Empire [KHC] [2021]\n[Commander]\n1 Lathril, Blade of the Elves+|KHC\n[Main]\n10 Forest|KHM\n1 Sol Ring|KHC\n');
  lege('quest/precons/b.dck', '[shop]\nCredits=1200\n[metadata]\nName=Abzan Siege\n[Main]\n6 Forest|KTK\n1 Ivorytusk Fortress+|KTK\n');
  return o;
}

test('Gegner: Deckdatei mit Editionen und unbekannten Karten', () => {
  const e = liesEditionen(kernOrdner());
  assert.equal(e.sets.get('plst').code, 'PLIST');
  assert.equal(kernName({ name: 'Valki, God of Lies // Tibalt, Cosmic Impostor', layout: 'modal_dfc' }), 'Valki, God of Lies');
  const { name, text, unbekannt } = deckText({ name: 'Test: Deck', karten: [
    { name: 'Valki, God of Lies // Tibalt, Cosmic Impostor', layout: 'modal_dfc', anzahl: 1, zone: 'kommandeur', set: 'khm' },
    { name: 'Fire // Ice', layout: 'split', anzahl: 1, zone: 'haupt', set: 'plst' },
    { name: 'Axgard Braggart', layout: 'normal', anzahl: 1, zone: 'haupt', set: 'sld' },
    { name: 'Ganz Neu', layout: 'normal', anzahl: 2, zone: 'haupt', set: null },
  ] }, e);
  assert.equal(name, 'Test  Deck', 'der Name taugt als Dateiname');
  assert.deepEqual(unbekannt, ['Ganz Neu']);
  assert.match(text, /\[Commander\]\n1 Valki, God of Lies\|KHM\n\[Main\]\n1 Fire \/\/ Ice\|PLIST\n1 Axgard Braggart\n2 Ganz Neu\n\[Sideboard\]\n$/);
});

test('Gegner: fertige Decks mit und ohne Commander', () => {
  const { commander, klassisch } = liesFertigdecks(kernOrdner());
  assert.deepEqual(commander, [{ name: 'Elven Empire [KHC] [2021]', kurz: 'Elven Empire', jahr: '2021', chef: ['Lathril, Blade of the Elves'], karten: [{ name: 'Lathril, Blade of the Elves', anzahl: 1 }, { name: 'Forest', anzahl: 10 }, { name: 'Sol Ring', anzahl: 1 }] }]);
  assert.deepEqual(klassisch.map((d) => [d.kurz, d.jahr, d.karten.length]), [['Abzan Siege', '', 2]]);
  assert.equal(liesFertigdeck('kein Deck'), null);
});
