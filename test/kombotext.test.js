// Combo-Abläufe und Ergebnisse auf Deutsch

const test = require('node:test');
const assert = require('node:assert/strict');
const { uebersetzeAblauf, ergebnis, vorlage } = require('../src/kern/kombotext.js');

const KARTEN = [{ en: 'Basalt Monolith', de: 'Basaltmonolith' }, { en: "Rings of Brighthearth", de: 'Ringe von Hellherz' }, { en: 'Abdel Adrian, Gorion\'s Ward', de: 'Abdel Adrian, Gorions Mündel' }, { en: 'Unbekannte Karte', de: null }];
const de = (text) => uebersetzeAblauf(text, KARTEN).text;

test('Übersetzt die üblichen Schritte mit deutschen Kartennamen', () => {
  for (const [en, soll] of [
    ['Activate Basalt Monolith by tapping it, adding {C} {C}{C}.', 'Basaltmonolith tappen: {C}{C}{C} erzeugen.'],
    ['Cast Basalt Monolith by paying {3}.', 'Basaltmonolith für {3} wirken.'],
    ['Rings of Brighthearth triggers, causing you to pay {2} to copy the ability.', 'Ringe von Hellherz triggert: {2} bezahlen, dann die Fähigkeit kopieren.'],
    ['When Abdel Adrian enters the battlefield, it triggers, exiling Basalt Monolith.', 'Abdel Adrian kommt ins Spiel → sie triggert: Basaltmonolith ins Exil schicken.'],
    ['Resolve the Rings of Brighthearth trigger, creating two 1/1 red Goblin creature tokens with haste.', 'Den Trigger von Ringe von Hellherz verrechnen: zwei 1/1 Goblin-Tokens (rot) mit Eile erzeugen.'],
    ['Resolve the persist trigger, returning the creature from your graveyard to the battlefield with a -1/-1 counter on it.', 'Den Persist-Trigger verrechnen: die Kreatur aus deinem Friedhof mit einer -1/-1-Marke ins Spiel zurückbringen.'],
    ['Cast Basalt Monolith by paying {4}, causing you to lose half your life total rounded up and draw your library due to Rings of Brighthearth.', 'Basaltmonolith für {4} wirken: die Hälfte deiner Lebenspunkte verlieren (aufgerundet) und deine ganze Bibliothek ziehen (durch Ringe von Hellherz).'],
    ['Basalt Monolith triggers, causing Rings of Brighthearth to become an artifact creature until end of turn.', 'Basaltmonolith triggert: Ringe von Hellherz wird zu einer Artefaktkreatur (bis zum Ende des Zuges).'],
    ['Repeat from step 2.', 'Ab Schritt 2 wiederholen.'],
    ['Cast Unbekannte Karte by paying its mana cost.', 'Unbekannte Karte wirken.'],
  ]) assert.equal(de(en), soll);
});

test('Was keine Regel kennt, bleibt unverändert auf Englisch', () => {
  const satz = 'Basalt Monolith somehow does an unusual thing nobody described before.';
  const r = uebersetzeAblauf(`${satz}\nRepeat.`, KARTEN);
  assert.deepEqual(r, { text: `${satz}\nWiederholen.`, offen: 1, anzahl: 2 });
});

test('Übersetzt Ergebnisse und fehlende Kartenarten', () => {
  assert.equal(ergebnis('Infinite colorless mana'), 'Unendlich viel farbloses Mana');
  assert.equal(ergebnis('Near-infinite +1/+1 counters on creatures you control'), 'Fast unendlich viele +1/+1-Marken auf Kreaturen unter deiner Kontrolle');
  assert.equal(ergebnis('Win the game'), 'Du gewinnst das Spiel');
  assert.equal(ergebnis('Something entirely new'), 'Something entirely new');
  assert.equal(vorlage('Persist Creature'), 'Kreatur mit Persist');
  assert.equal(vorlage('Creature castable for {0}'), 'Kreatur für {0}');
});
