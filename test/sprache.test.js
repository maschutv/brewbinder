// Jeder Anzeigetext braucht eine englische Übersetzung mit denselben Platzhaltern.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tr, setzeSprache, WOERTER } = require('../src/kern/sprache.js');

const WURZEL = path.join(__dirname, '..');
/** kombotext.js übersetzt selbst und läuft nur in der deutschen App. */
const OHNE = ['sprache.js', 'kombotext.js'];
const DATEIEN = ['main.js', ...['src/kern', 'src/deckbau', 'src/dienst', 'src/scan', 'src/gegner', 'ui/js'].flatMap((o) => fs.readdirSync(path.join(WURZEL, o)).filter((n) => n.endsWith('.js') && !OHNE.includes(n)).map((n) => `${o}/${n}`))];
const { en } = WOERTER;

/** Alle Texte einer Quelldatei: { text, mitTr }. Vorlagen werden zu „… {0} …“; Kommentare und reguläre Ausdrücke bleiben außen vor. */
function texteIn(s) {
  const liste = [];
  const zeichen = (i) => {
    if (i >= s.length) throw new Error('Text ohne Ende, der Scanner versteht diese Datei nicht');
    return s[i] === '\\' ? [s[i + 1] === 'n' ? '\n' : s[i + 1], i + 2] : [s[i], i + 1];
  };
  const code = (i, bis) => {
    let vorher = '';
    while (i < s.length) {
      const c = s[i];
      if (bis && c === bis) return i + 1;
      if (c === '/' && s[i + 1] === '/') i = (s.indexOf('\n', i) + 1 || s.length + 1) - 1;
      else if (c === '/' && s[i + 1] === '*') i = s.indexOf('*/', i) + 2;
      else if (c === '/' && (vorher === '' || '(,=:[!&|?{};>'.includes(vorher) || /\breturn\s*$/.test(s.slice(Math.max(0, i - 12), i)))) {
        for (let klasse = false, j = i + 1; ; j++) {
          if (s[j] === '\\') j++;
          else if (s[j] === '[') klasse = true;
          else if (s[j] === ']') klasse = false;
          else if (s[j] === '/' && !klasse) { i = j + 1; break; }
        }
        vorher = ')';
      } else if (c === "'" || c === '"') {
        const mitTr = s.slice(i - 3, i) === 'tr(';
        let text = '';
        let z;
        for (i++; s[i] !== c; ) [z, i] = zeichen(i), (text += z);
        i++;
        liste.push({ text, mitTr });
        vorher = ')';
      } else if (c === '`') {
        const mitTr = /\btr$/.test(s.slice(Math.max(0, i - 3), i));
        let text = '';
        let nr = 0;
        let z;
        for (i++; s[i] !== '`'; ) {
          if (s[i] === '$' && s[i + 1] === '{') {
            text += `{${nr++}}`;
            i = code(i + 2, '}');
          } else [z, i] = zeichen(i), (text += z);
        }
        i++;
        liste.push({ text, mitTr });
        vorher = ')';
      } else if (c === '{') {
        i = code(i + 1, '}');
        vorher = '}';
      } else {
        if (!/\s/.test(c)) vorher = c;
        i++;
      }
    }
    return i;
  };
  code(0, null);
  return liste;
}

const gefunden = new Map();
const nackt = [];
for (const datei of DATEIEN) {
  for (const { text, mitTr } of texteIn(fs.readFileSync(path.join(WURZEL, datei), 'utf8'))) {
    if (mitTr) gefunden.set(text, datei);
    else if (/[äöüßÄÖÜ„]/.test(text)) nackt.push(`${datei}: ${text}`);
  }
}
for (const m of fs.readFileSync(path.join(WURZEL, 'ui/index.html'), 'utf8').matchAll(/data-text>([^<]+)<|aria-label="([^"]+)"/g)) gefunden.set(m[1] ?? m[2], 'ui/index.html');

test('Jeder Text ist übersetzt, keine Übersetzung ist verwaist', () => {
  const GLEICH = new Set(['Decks']);
  assert.ok(gefunden.size > 400);
  assert.deepEqual([...gefunden].filter(([k]) => !(k in en) && !GLEICH.has(k)), []);
  assert.deepEqual(Object.keys(en).filter((k) => !gefunden.has(k)), []);
});

test('Übersetzungen behalten alle Platzhalter', () => {
  const platz = (s) => (s.match(/\{\d+\}/g) ?? []).sort().join();
  for (const [de, e] of Object.entries(en)) assert.equal(platz(e), platz(de), de);
});

test('Wer Sprachfunktionen benutzt, holt sie sich auch', () => {
  for (const datei of DATEIEN) {
    const s = fs.readFileSync(path.join(WURZEL, datei), 'utf8');
    const geholt = [...s.matchAll(/(?:import|const) \{([^}]*)\}[^\n]*sprache\.js'/g)].flatMap((m) => m[1].split(',').map((x) => x.trim()));
    for (const [name, muster] of [['tr', /\btr[(`]/], ['GEBIET', /\bGEBIET\b/], ['SPRACHE', /\bSPRACHE\b/], ['gebietsschema', /\bgebietsschema\(/]]) {
      if (muster.test(s)) assert.ok(geholt.includes(name), `${datei}: ${name} fehlt im Import`);
    }
  }
});

test('Kein deutscher Text ohne tr()', () => assert.deepEqual(nackt, []));

test('tr übersetzt einfache Texte und Vorlagen', () => {
  assert.equal(tr`${3} von ${60} Karten`, '3 von 60 Karten');
  setzeSprache('en');
  assert.equal(tr`${3} von ${60} Karten`, '3 of 60 cards');
  assert.equal(tr('Sammlung'), 'Collection');
  assert.equal(tr('Commander'), 'Commander');
  setzeSprache('de');
  assert.throws(() => setzeSprache('fr'));
});
