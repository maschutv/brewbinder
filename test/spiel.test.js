const test = require('node:test');
const assert = require('node:assert/strict');
const { spielkarte, tokens, sucheTokens, eigenesToken, manaquelle } = require('../src/deckbau/testspiel.js');

const kern = import('../ui/js/spielkern.js');

let nr = 0;
const karte = (name, felder = {}) => ({ id: `k${++nr}`, name, kosten: '', typ: 'Creature — Elf', text: '', mana: '', sta: '2', wid: '2', loy: null, layout: 'normal', ...felder });
const imDeck = (k, anzahl = 1, zone = 'haupt') => ({ ...spielkarte(k), anzahl, zone, druck: k.id, rueck: false });
const wald = karte('Forest', { typ: 'Basic Land — Forest', text: '({T}: Add {G}.)', mana: 'G' });
const elf = karte('Elf', { kosten: '{1}{G}' });
const chef = karte('Chef', { kosten: '{G}', typ: 'Legendary Creature — Elf' });

/** Spiel mit offener Hand: legt die genannten Karten ohne Kosten aufs Feld. */
async function spiel(karten, optionen = {}) {
  const { Testspiel } = await kern;
  let a = 1;
  const s = new Testspiel(karten, { zufall: () => (a = (a * 16807) % 2147483647) / 2147483647, ...optionen });
  s.hole = (name) => ['hand', 'bibliothek', 'kommando', 'feld', 'friedhof', 'exil'].flatMap((z) => s.stand[z]).find((o) => s.seite(o, 0).name === name && !s.stand.feld.includes(o));
  return s;
}
const alle = (s) => ['bibliothek', 'hand', 'feld', 'friedhof', 'exil', 'kommando'].flatMap((z) => s.stand[z]).map((o) => o.uid).sort((x, y) => x - y);

test('Manaquellen: Ertrag zur Wahl, feste Erträge, Opfer, je Karte', () => {
  const wahl = (...a) => manaquelle(...a).wahl;
  assert.deepEqual(manaquelle('{T}: Add {C}{C}.', 'Artifact', 'C'), { farben: 'C', menge: 2, wahl: ['CC'] });
  assert.deepEqual(wahl('{1}, {T}: Add {W}{U}.', 'Artifact', 'WU'), ['W', 'U']);
  assert.deepEqual(wahl('This land enters tapped.\n{T}: Add {G}{U}.', 'Land', 'GU'), ['GU']);
  assert.deepEqual(wahl('{T}: Add {C}.\n{T}: Add {U} or {R}. This artifact deals 1 damage to you.', 'Artifact', 'CUR'), ['C', 'U', 'R']);
  assert.deepEqual(wahl('{T}: Add three mana of any one color.', 'Artifact', 'GW'), ['GGG', 'WWW']);
  assert.equal(manaquelle('{T}, Sacrifice this artifact: Add one mana of any color.', 'Artifact', 'GW').opfer, true);
  assert.equal(manaquelle('{T}: Add {G} for each Elf you control.', 'Creature — Elf', 'G').je, 'Elf');
  assert.equal(manaquelle("{T}: Add an amount of {G} equal to this creature's power.", 'Creature — Elf', 'G').variabel, true);
  assert.equal(manaquelle('Add {B}{B}{B}.', 'Instant', 'B'), null);
});

test('Tokens: aus dem Kartentext, dazu immer die gängigen Artefakt-Tokens', () => {
  const t = tokens([karte('A', { text: 'Create two 1/1 red Goblin creature tokens with haste.' }), karte('B', { text: 'Whenever this attacks, create a 1/1 red Goblin creature token with haste and a Treasure token.' })]);
  assert.deepEqual(t.filter((x) => x.deck).map((x) => [x.name, x.sta, x.farben, x.text]).slice(0, 1), [['Goblin', '1', 'R', 'haste']]);
  assert.deepEqual(t.filter((x) => x.deck).map((x) => x.name), ['Goblin', 'Treasure']);
  assert.ok(t.some((x) => x.name === 'Clue' && !x.deck));
  assert.deepEqual(t.find((x) => x.name === 'Goblin').durch, ['A', 'B']);
});

const quelle = (uid, wahl, zusatz = {}) => ({ uid, wahl, farben: [...new Set(wahl.join(''))].join(''), menge: wahl[0].length, ...zusatz });

test('Bezahlen: Farben müssen passen, vielseitige Quellen bleiben übrig, Überschuss wird gemeldet', async () => {
  const { bezahle, leseKosten } = await kern;
  const q = [quelle(1, [...'WUBRG']), quelle(2, ['G']), quelle(3, ['CC'])];
  assert.deepEqual(bezahle(leseKosten('{2}{G}'), q), { quellen: [2, 3], pool: '', ueber: '' });
  assert.deepEqual(bezahle(leseKosten('{U}{G}'), q).quellen.sort(), [1, 2]);
  assert.equal(bezahle(leseKosten('{U}{U}'), q), null);
  assert.equal(bezahle(leseKosten('{X}{G}', 4), q), null);
  assert.deepEqual(leseKosten('{X}{2}{W/U}{B/P}', 3), { symbole: ['WU', 'B'], rest: 5 });
  assert.deepEqual(bezahle(leseKosten('{1}'), [quelle(8, ['G'], { opfer: true }), quelle(9, [...'WUBRG'])]).quellen, [9]);
  assert.deepEqual(bezahle(leseKosten('{1}'), [quelle(3, ['CC'])]), { quellen: [3], pool: '', ueber: 'C' });
  assert.deepEqual(bezahle(leseKosten('{U}'), [quelle(4, ['WWW', 'UUU'])]), { quellen: [4], pool: '', ueber: 'UU' });
  assert.equal(bezahle(leseKosten('{G}{G}'), [quelle(5, ['GU'])]), null, 'ein Land mit {G}{U} zahlt kein {G}{G}');
  assert.deepEqual(bezahle(leseKosten('{1}{G}'), [quelle(2, ['G']), quelle('pool:C', ['CC'], { pool: true })]), { quellen: [2], pool: 'C', ueber: '' });
});

test('Mana-Pool: Tappen füllt ihn, Ausspielen leert ihn zuerst, Enttappen nimmt Mana zurück', async () => {
  const sol = karte('Sol Ring', { typ: 'Artifact', kosten: '{1}', text: '{T}: Add {C}{C}.', mana: 'C' });
  const ritual = karte('Ritual', { typ: 'Instant', kosten: '{G}', text: 'Add {G}{G}{G}.' });
  const druide = karte('Druide', { text: '{T}: Add {G} for each Elf you control.', mana: 'G' });
  const s = await spiel([imDeck(wald, 20), imDeck(elf, 5), imDeck(sol), imDeck(ritual), imDeck(druide)]);
  s.behalte();
  const lege = (name) => {
    const { uid } = s.hole(name);
    s.bewege(uid, 'feld');
    return uid;
  };
  const [w1, w2, r] = [lege('Forest'), lege('Forest'), lege('Sol Ring')];
  s.tappe(w1, 'G');
  assert.equal(s.stand.pool.G, 1);
  s.tappe(w1);
  assert.deepEqual([s.stand.pool.G, s.finde(w1).o.getappt], [0, false]);
  s.tappe(w1, 'G');
  s.tappe(r, 'CC');
  assert.equal(s.freiesMana, 4);
  s.spiele(s.hole('Elf').uid);
  assert.deepEqual([s.stand.pool.G, s.stand.pool.C, s.finde(w2).o.getappt], [0, 1, false], 'bezahlt aus dem Pool, das zweite Land bleibt frei');
  s.tappe(r);
  assert.equal(s.stand.pool.C, 1, 'nach dem Ausgeben nimmt Enttappen kein Mana mehr zurück');
  s.spiele(s.hole('Ritual').uid);
  assert.deepEqual([s.stand.pool.G, s.finde(w2).o.getappt], [3, true]);
  s.aenderePool('G', -1);
  s.aenderePool('U', 1);
  assert.deepEqual([s.stand.pool.G, s.stand.pool.U], [2, 1]);
  s.naechsterZug();
  assert.ok(Object.values(s.stand.pool).every((n) => n === 0), 'der Pool leert sich');
  const d = lege('Druide');
  s.erzeugeToken({ name: 'Elf', typ: 'Creature — Elf', sta: '1', wid: '1', mana: null }, 2);
  assert.deepEqual(s.quelle(s.finde(d).o).wahl, ['GGGG'], 'Elf, Druide und zwei Tokens');
  // Sol Ring zahlt {1}, das zweite Mana bleibt im Pool.
  for (const w of [w1, w2]) s.tappe(w);
  s.stand.hand.push({ uid: 999, nr: 2, seite: 0, marken: {} });
  s.spiele(999);
  assert.equal(s.stand.pool.C, 1);
});

test('Starthand: London Mulligan, in Commander ist der erste kostenlos', async () => {
  for (const [kommandeurformat, unten] of [[true, 0], [false, 1]]) {
    const s = await spiel([imDeck(wald, 40)], { kommandeurformat });
    s.mulligan();
    assert.equal(s.stand.hand.length, 7);
    assert.equal(s.abzulegen, unten);
    assert.equal(s.behalte([]), unten === 0);
    if (unten) assert.equal(s.behalte([s.stand.hand[0].uid]), true);
    // Commander: sieben plus Karte für Zug 1. Duell: sechs, der Startspieler zieht nicht.
    assert.equal(s.stand.hand.length, kommandeurformat ? 8 : 6);
    assert.equal(s.stand.zug, 1);
  }
});

test('Ausspielen tappt passende Länder; ohne Mana passiert nichts', async () => {
  const s = await spiel([imDeck(wald, 10), imDeck(elf, 10)]);
  s.behalte();
  const e = s.hole('Elf').uid;
  assert.equal(s.spiele(e), false);
  s.bewege(s.hole('Forest').uid, 'feld');
  s.bewege(s.hole('Forest').uid, 'feld');
  assert.equal(s.freiesMana, 2);
  assert.equal(s.spiele(e), true);
  assert.equal(s.finde(e).zone, 'feld');
  assert.equal(s.freiesMana, 0);
  s.naechsterZug();
  assert.equal(s.freiesMana, 2);
});

test('Commander: Tax steigt, statt in den Friedhof geht er in die Kommandozone', async () => {
  const s = await spiel([imDeck(wald, 30), imDeck(chef, 1, 'kommandeur')], { kommandeurformat: true });
  s.behalte();
  const c = s.stand.kommando[0].uid;
  for (let i = 0; i < 3; i++) s.bewege(s.hole('Forest').uid, 'feld');
  assert.equal(s.spiele(c), true);
  assert.equal(s.bewege(c, 'friedhof'), 'kommando');
  assert.equal(s.spiele(c), false, 'nur noch 2 Mana, er kostet jetzt 3');
  s.naechsterZug();
  assert.equal(s.spiele(c), true);
  assert.equal(s.freiesMana, 0);
});

test('Marken, Tokens und Anlegen', async () => {
  const ring = karte('Ring', { typ: 'Artifact — Equipment' });
  const aura = karte('Aura', { typ: 'Enchantment — Aura' });
  const s = await spiel([imDeck(wald, 20), imDeck(elf), imDeck(ring), imDeck(aura)]);
  s.behalte();
  const [e, r, a] = ['Elf', 'Ring', 'Aura'].map((n) => s.hole(n).uid);
  for (const uid of [e, r, a]) s.bewege(uid, 'feld');
  s.legeAn(r, e);
  s.legeAn(a, e);
  s.marke(e, '+1/+1', 2);
  s.erzeugeToken({ name: 'Goblin', typ: 'Creature — Goblin', sta: '1', wid: '1', farben: 'R', text: '', mana: null }, 3, true);
  s.markeAlle('+1/+1', 1);
  assert.deepEqual(s.werte(s.finde(e).o), [5, 5]);
  const goblins = s.stand.feld.filter((o) => o.token);
  assert.deepEqual(goblins.map((o) => [...s.werte(o), o.getappt]), Array(3).fill([2, 2, true]));
  s.marke(e, '+1/+1', -5);
  assert.deepEqual(s.finde(e).o.marken, {});
  s.bewege(goblins[0].uid, 'friedhof');
  assert.equal(s.finde(goblins[0].uid), null, 'Tokens verschwinden');
  s.bewege(e, 'friedhof');
  assert.equal(s.finde(a).zone, 'friedhof', 'Aura geht mit');
  assert.deepEqual([s.finde(r).zone, s.finde(r).o.an], ['feld', null], 'Ausrüstung bleibt');
});

test('Planeswalker und Sagen bekommen ihre Marken', async () => {
  const s = await spiel([imDeck(wald, 20), imDeck(karte('Jace', { typ: 'Planeswalker — Jace', loy: '4' })), imDeck(karte('Saga', { typ: 'Enchantment — Saga' }))]);
  s.behalte();
  const [j, g] = ['Jace', 'Saga'].map((n) => s.hole(n).uid);
  s.bewege(j, 'feld');
  s.bewege(g, 'feld');
  s.naechsterZug();
  assert.deepEqual([s.finde(j).o.marken, s.finde(g).o.marken], [{ Loyalty: 4 }, { Lore: 2 }]);
});

test('Karten mit zwei Seiten: Land auf der Rückseite, Abenteuer geht ins Exil', async () => {
  const mdfc = karte('Zauber // Wiese', { layout: 'modal_dfc', typ: 'Sorcery // Land', kosten: '{2}{G}', text: 'Draw a card.\n//\nThis land enters tapped.\n{T}: Add {G}.', mana: 'G' });
  const riese = karte('Riese // Wurf', { layout: 'adventure', typ: 'Creature — Giant // Instant — Adventure', kosten: '{2}{R} // {1}{R}', text: '\n//\nDeals 2 damage.' });
  const s = await spiel([imDeck(wald, 20), imDeck(mdfc), imDeck(riese)]);
  s.behalte();
  const m = s.hole('Zauber').uid;
  assert.deepEqual(s.spielbar(s.finde(m).o), [0, 1]);
  assert.equal(s.spiele(m, { seite: 1 }), true);
  assert.deepEqual([s.finde(m).zone, s.finde(m).o.getappt, s.stand.laender], ['feld', true, 1]);
  const r = s.hole('Riese').uid;
  s.spiele(r, { seite: 1, zahlen: false });
  assert.deepEqual([s.finde(r).zone, s.finde(r).o.seite], ['exil', 0]);
});

test('Scry: Reihenfolge oben, Rest nach unten oder in den Friedhof', async () => {
  const s = await spiel([imDeck(wald, 20)]);
  s.behalte();
  const [a, b, c, d] = s.stand.bibliothek.map((o) => o.uid);
  s.ordne([{ uid: c, ziel: 'oben' }, { uid: a, ziel: 'unten' }, { uid: b, ziel: 'friedhof' }]);
  assert.deepEqual(s.stand.bibliothek.slice(0, 2).map((o) => o.uid), [c, d]);
  assert.equal(s.stand.bibliothek.at(-1).uid, a);
  assert.equal(s.stand.friedhof[0].uid, b);
});

test('Zufällige Aktionen verlieren keine Karte, und Rückgängig stellt jeden Stand wieder her', async () => {
  let a = 99;
  const zufall = (n) => Math.floor(((a = (a * 48271) % 2147483647) / 2147483647) * n);
  const s = await spiel([imDeck(wald, 30), imDeck(elf, 20), imDeck(karte('Ring', { typ: 'Artifact — Equipment' }), 9), imDeck(chef, 1, 'kommandeur')], { kommandeurformat: true });
  const karten = alle(s);
  s.behalte();
  const zonen = ['bibliothek', 'hand', 'feld', 'friedhof', 'exil'];
  for (let i = 0; i < 1500; i++) {
    const vorher = structuredClone(s.stand);
    const tiefe = s.alt.at(-1);
    const da = zonen.flatMap((z) => s.stand[z]).filter((o) => !o.token);
    const o = da[zufall(da.length)];
    const ziel = s.stand.feld[zufall(s.stand.feld.length)];
    [
      () => s.spiele(o.uid, { zahlen: i % 2 === 0 }), () => s.bewege(o.uid, zonen[zufall(5)], { unten: i % 3 === 0 }), () => s.naechsterZug(), () => s.ziehe(2), () => s.mahle(2),
      () => ziel && s.legeAn(s.stand.feld[zufall(s.stand.feld.length)].uid, ziel.uid), () => s.erzeugeToken({ name: 'T', typ: 'Creature', sta: '1', wid: '1', mana: null }), () => ziel && s.bewege(ziel.uid, 'friedhof'), () => s.markeAlle('+1/+1', 1),
      () => s.bewege(s.stand.friedhof[0]?.uid ?? o.uid, 'bibliothek'), () => s.mische(),
    ][zufall(11)]();
    assert.deepEqual(alle(s).filter((uid) => uid <= karten.length), karten);
    if (s.alt.at(-1) !== tiefe && i % 5 === 0) {
      s.zurueck();
      assert.deepEqual(s.stand, vorher);
    }
  }
});

const katalog = [
  { name: 'Treasure', typ: 'Artifact — Treasure', text: '{T}, Sacrifice this token: Add one mana of any color.', sta: null, wid: null, farben: '', druck: 't1', von: ['Smothering Tithe'] },
  { name: 'Clue', typ: 'Artifact — Clue', text: '{2}, Sacrifice this token: Draw a card.', sta: null, wid: null, farben: '', druck: 'c1', von: [] },
  { name: 'Elf Warrior', typ: 'Creature — Elf Warrior', text: '', sta: '1', wid: '1', farben: 'G', druck: 'e1', von: ['Lathril'] },
  { name: 'Zombie', typ: 'Creature — Zombie', text: '', sta: '2', wid: '2', farben: 'B', druck: 'z1', von: ['X'] },
  { name: 'Zombie', typ: 'Creature — Zombie', text: 'Flying', sta: '2', wid: '2', farben: 'U', druck: 'z2', von: [] },
  { name: 'Incubator', typ: 'Artifact — Incubator', text: '{2}: Transform this artifact.', sta: null, wid: null, farben: '', druck: 'i1', zweite: { name: 'Phyrexian', typ: 'Artifact Creature — Phyrexian', text: '', sta: '0', wid: '0', farben: '' }, von: [] },
];

test('Tokens haben Bilder: aus dem Katalog, über den Text und für eigene', () => {
  const liste = tokens([{ name: 'Lathril', text: '' }, { name: 'Neu', text: 'Create a 3/3 black Zombie creature token and a Clue token.' }], katalog);
  const finde = (n) => liste.find((t) => t.name === n);
  assert.deepEqual([finde('Elf Warrior').druck, finde('Elf Warrior').deck, finde('Elf Warrior').von], ['e1', true, undefined]);
  assert.deepEqual([finde('Zombie').druck, finde('Zombie').sta], ['z1', '3'], 'nicht gedruckte Größe: Bild des gleichnamigen Tokens');
  assert.deepEqual([finde('Clue').deck, finde('Clue').druck, finde('Treasure').deck], [true, 'c1', false]);
  assert.deepEqual(finde('Clue').einsatz, { kosten: '{2}', ziehe: 1, leben: 0, rest: '' });
  assert.equal(finde('Treasure').einsatz, null);
  assert.equal(finde('Treasure').mana.opfer, true);
  assert.deepEqual(finde('Food').einsatz.leben, 3);
  assert.deepEqual(sucheTokens('zombie 2/2', katalog).map((t) => t.druck), ['z1', 'z2']);
  assert.equal(eigenesToken({ name: 'zombie', typ: 'Creature — zombie', sta: '5', wid: '5', farben: 'U', text: '' }, katalog).druck, 'z2');
  assert.equal(eigenesToken({ name: 'Wolpertinger', typ: 'Creature — Wolpertinger', sta: '1', wid: '1', farben: '', text: '' }, katalog).druck, undefined);
});

test('Vorrat: Treasure und Clue liegen gesammelt, einzeln verwendbar, können Kreaturen werden', async () => {
  const s = await spiel([imDeck(wald, 20), imDeck(elf, 20)]);
  s.behalte();
  const vorlagen = tokens([], katalog);
  const nimm = (n) => vorlagen.find((t) => t.name === n);
  s.erzeugeToken(nimm('Treasure'), 3);
  s.erzeugeToken(nimm('Clue'), 2);
  const zahl = () => Object.fromEntries(s.vorrat().map((g) => [g.token.name, g.alle.length]));
  assert.deepEqual(zahl(), { Treasure: 3, Clue: 2 });
  const [t1, t2] = s.vorrat()[0].alle.map((o) => o.uid);
  s.werdeKreatur(t1, { sta: '4', wid: '4', bisZugende: true });
  assert.deepEqual([zahl().Treasure, s.istTyp(s.finde(t1).o, 'Creature'), s.werte(s.finde(t1).o)], [2, true, [4, 4]]);
  s.stelle(t2, { x: 0.5, y: 2 });
  assert.deepEqual([zahl().Treasure, s.finde(t2).o.pos.y, s.frei], [1, 1, true]);
  const hand = s.stand.hand.length;
  assert.equal(s.setzeEin(s.vorrat()[1].alle[0].uid), true, 'Clue, bezahlt mit zwei Treasures');
  assert.equal(s.stand.hand.length, hand + 1);
  assert.equal(s.stand.feld.filter((o) => o.token.name === 'Treasure').length, 1);
  assert.equal(s.setzeEin(s.vorrat().find((g) => g.token.name === 'Clue').alle[0].uid), false, 'kein Mana mehr');
  s.zurueck();
  assert.deepEqual([s.stand.hand.length, zahl().Clue], [hand, 2]);
  s.naechsterZug();
  assert.equal(s.istTyp(s.finde(t1).o, 'Creature'), false, 'nur bis zum Ende des Zuges');
  s.raeumeAuf();
  assert.deepEqual([zahl().Treasure, s.frei], [3, false]);
  s.werdeKreatur(t1, { sta: '1', wid: '1' });
  assert.equal(zahl().Treasure, 2);
  s.legeZurueck(t1);
  assert.equal(zahl().Treasure, 3, 'zurück im Vorrat ist es keine Kreatur mehr');
  const food = { ...nimm('Food') };
  s.erzeugeToken(food);
  s.setzeEin(s.stand.feld.at(-1).uid, false);
  assert.equal(s.stand.leben, s.leben + 3);
  s.erzeugeToken(eigenesToken(katalog[5], katalog));
  const { uid } = s.stand.feld.at(-1);
  s.wende(uid);
  assert.equal(s.seite(s.finde(uid).o).name, 'Phyrexian');
});

test('Frei hinlegen: Platz bleibt, beim Verlassen des Feldes vergessen; Aura kommt gleich an die Kreatur', async () => {
  const aura = karte('Aura', { typ: 'Enchantment — Aura', kosten: '{G}' });
  const s = await spiel([imDeck(wald, 20), imDeck(elf, 10), imDeck(aura)]);
  s.behalte();
  const { uid } = s.hole('Elf');
  s.bewege(uid, 'feld', { pos: { x: 0.2, y: 0.3 } });
  assert.deepEqual([s.finde(uid).o.pos.x, s.finde(uid).o.pos.y], [0.2, 0.3]);
  const a = s.hole('Aura').uid;
  s.spiele(a, { zahlen: false, an: uid });
  assert.equal(s.finde(a).o.an, uid);
  s.stelle(a, { x: 0.9, y: 0.9 });
  assert.equal(s.finde(a).o.an, null);
  s.bewege(uid, 'hand');
  assert.equal(s.finde(uid).o.pos, null);
});

test('Hand sortieren: Karte einstecken, zurücknehmen, vom Feld an eine bestimmte Stelle', async () => {
  const s = await spiel([imDeck(wald, 20), imDeck(elf, 10)]);
  const lage = () => s.stand.hand.map((o) => o.uid);
  const [a, b, c, ...rest] = lage();
  assert.equal(s.ordneHand(c, a), true, 'geht schon vor dem Behalten');
  assert.deepEqual(lage(), [c, a, b, ...rest]);
  assert.equal(s.ordneHand(c, a), false, 'liegt schon dort');
  assert.equal(s.ordneHand(rest.at(-1)), false, 'liegt schon ganz rechts');
  s.ordneHand(c);
  assert.deepEqual(lage(), [a, b, ...rest, c]);
  s.zurueck();
  s.zurueck();
  assert.deepEqual(lage(), [a, b, c, ...rest]);
  s.behalte();
  s.bewege(a, 'feld');
  s.bewege(a, 'hand', { vor: c });
  assert.deepEqual(lage().slice(0, 3), [b, a, c]);
  const vorher = lage();
  s.ziehe();
  assert.deepEqual(lage().slice(0, -1), vorher, 'neue Karten kommen rechts dazu');
});

test('Zuschauersicht: Hand, Bibliothek und Verdecktes verraten nirgends einen Namen oder ein Bild', async () => {
  const { zuschauersicht, offeneKarte } = await import('../ui/js/spielsicht.js');
  const namen = Array.from({ length: 30 }, (_, i) => `Geheim${i}x`);
  const s = await spiel([...namen.map((n) => imDeck(karte(n, { id: `bild-${n}`, typ: 'Artifact — Saga', loy: '4' }))), imDeck(chef, 1, 'kommandeur')], { kommandeurformat: true });
  const sicht = () => zuschauersicht(s, { name: 'Deck', tokens: [], verlaufstext: (e) => `${e.art} ${e.name ?? 'eine Karte'}` });
  const verraten = () => {
    const text = JSON.stringify(sicht());
    return namen.filter((n) => text.includes(n));
  };
  const nimm = () => s.stand.hand[0];
  assert.equal(sicht().hand, 7);
  s.mulligan();
  assert.deepEqual(verraten(), []);
  s.behalte();
  assert.deepEqual(verraten(), []);
  // Hand und Bibliothek untereinander: Die Zuschauer erfahren nur, dass sich etwas bewegt hat.
  s.bewege(nimm().uid, 'bibliothek');
  s.bewege(s.stand.bibliothek[5].uid, 'hand');
  s.bewege(nimm().uid, 'bibliothek', { unten: true });
  s.ordneHand(nimm().uid, null);
  assert.deepEqual(verraten(), []);
  assert.ok(sicht().verlauf.some((e) => e.text === 'bewege eine Karte'));
  assert.ok(s.stand.verlauf.some((e) => e.art === 'bewege' && namen.includes(e.name))); // der eigene Verlauf nennt sie
  assert.equal(offeneKarte(s, nimm()), null);
  assert.equal(offeneKarte(s, s.stand.bibliothek[0]), null);
  // Verdeckt aufs Feld und wieder auf die Hand; weder Reihe noch Marken verraten den Typ.
  const m = nimm();
  s.bewege(m.uid, 'feld', { verdeckt: true });
  s.naechsterZug();
  assert.deepEqual(verraten(), []);
  assert.deepEqual([sicht().feld.Creature.length, sicht().feld.Creature[0].karte, sicht().feld.Creature[0].marken], [1, null, []]);
  s.bewege(m.uid, 'hand');
  assert.deepEqual(verraten(), []);
  // Offene Karten sind zu sehen, auch wenn sie danach auf die Hand gehen.
  const o = nimm();
  const { name } = s.seite(o);
  s.bewege(o.uid, 'friedhof');
  assert.deepEqual([sicht().friedhof.oben.name, sicht().friedhof.oben.druck], [name, `bild-${name}`]);
  assert.deepEqual(verraten(), [name]);
  s.bewege(o.uid, 'hand');
  assert.ok(sicht().verlauf.some((e) => e.text === `bewege ${name}`));
  assert.equal(sicht().friedhof.oben, null);
  assert.equal(sicht().kommando[0].karte.name, 'Chef');
});
