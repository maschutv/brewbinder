// Bereitet ein Deck für das Testspiel vor: was man zum Ausspielen einer Karte wissen muss, und welche Tokens das Deck erzeugt.

const { getappt } = require('./manabasis.js');
const { istLand } = require('./rollen.js');
const { anzeigename } = require('../kern/deutsch.js');

const ALLE = 'WUBRG';
const ZAHL = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, ten: 10 };
const ohneKlammern = (text) => text.replace(/\([^)]*\)/g, '');

/**
 * Was liefert eine Kartenseite, wenn man sie nur tappt? null = kein Mana
 * wahl:     die möglichen Erträge, zum Beispiel ['CC'], ['U', 'R'] oder ['GU']
 * je:       Ertrag je bleibender Karte dieses Typs („for each Elf you control“)
 * variabel: Menge steht nicht fest, der Spieler nennt sie
 * opfer:    die Quelle wird dabei geopfert
 */
function manaquelle(text, typ, mana) {
  const zeilen = text.replace(/[()]/g, '\n').split('\n').map((z) => z.match(/^(\{(?:1|[WUBRG]\/[WUBRG])\}, )?(?:\{T\}(?:, Pay \d+ life)?|(?=Sacrifice))((?:, )?Sacrifice this \w+)?: Add (.+)/)).filter(Boolean);
  const bedingt = (z) => /Activate only/.test(z[3]);
  const gut = zeilen.some((z) => !bedingt(z)) ? zeilen.filter((z) => !bedingt(z)) : zeilen;
  if (!gut.length) return /\bLand\b/.test(typ) && mana ? { farben: mana, menge: 1, wahl: [...mana] } : null;
  const wahl = new Set();
  const zusatz = {};
  for (const [, vorkosten, , rest] of gut) {
    const satz = rest.split('.')[0];
    const je = satz.match(/for each ([\w'-]+) (?:you control|on the battlefield)/)?.[1];
    if (je) zusatz.je = je;
    else if (/for each|equal to|\bX\b|amount of/.test(satz)) zusatz.variabel = true;
    const reihen = [...satz.matchAll(/(?:\{[WUBRGC]\})+/g)].map((m) => m[0].replace(/[{}]/g, ''));
    const wort = ZAHL[satz.match(/^(\w+) mana\b/)?.[1]] ?? 1;
    const ertrag = reihen.length ? reihen : [...mana].map((f) => f.repeat(wort));
    // Signets und Filterländer kosten selbst ein Mana: Unter dem Strich bleibt eines in einer der beiden Farben.
    for (const e of ertrag) for (const x of vorkosten ? e : [e]) wahl.add(x);
  }
  const liste = [...wahl];
  return { farben: [...new Set(liste.join(''))].join(''), menge: Math.max(...liste.map((w) => w.length)), wahl: liste, ...zusatz, ...(gut.every((z) => z[2]) && { opfer: true }) };
}

/** Die ausspielbaren Seiten einer Karte. Nur die vordere hat bekannte Werte für Stärke und Widerstandskraft. */
function seiten(k) {
  const namen = anzeigename(k).split(' // ');
  const typen = k.typ.split(' // ');
  const texte = k.text.split('\n//\n');
  const kosten = k.kosten.split(' // ');
  return typen.map((typ, i) => {
    const text = texte[i] ?? '';
    const rein = ohneKlammern(text);
    return {
      name: namen[i] ?? namen[0], typ, text, kosten: kosten[i] ?? '', sta: i ? null : k.sta, wid: i ? null : k.wid, loy: i ? null : k.loy,
      mana: manaquelle(text, typ, k.mana),
      ritual: /\b(Instant|Sorcery)\b/.test(typ) ? rein.match(/^Add ((?:\{[WUBRGC]\})+)\./m)?.[1].replace(/[{}]/g, '') ?? '' : '',
      getappt: /\bLand\b/.test(typ) && !i ? getappt(k) === 2 : /\benters tapped\.(?!\s*If)/.test(rein),
      bleibtGetappt: /doesn't untap during your untap step/.test(rein.split('\n').filter((z) => /^(This|~)/.test(z)).join('\n')),
      eile: /^(?:[A-Z][a-z ]+, )*haste\b/im.test(rein),
    };
  });
}

const spielkarte = (k) => ({ id: k.id, name: anzeigename(k), englisch: k.name, layout: k.layout, land: istLand(k), seiten: seiten(k) });

const FARBWORT = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
/** Die gängigen Artefakt-Tokens; sie stehen immer zur Wahl. */
const FESTE = {
  Treasure: '{T}, Sacrifice this token: Add one mana of any color.',
  Clue: '{2}, Sacrifice this token: Draw a card.',
  Food: '{2}, {T}, Sacrifice this token: You gain 3 life.',
  Blood: '{1}, {T}, Discard a card, Sacrifice this token: Draw a card.',
  Map: '{1}, {T}, Sacrifice this token: Target creature you control explores. Activate only as a sorcery.',
};

/**
 * Was passiert, wenn man ein Token wie Clue oder Food opfert? null = keine solche Fähigkeit
 * ziehe und leben erledigt das Testspiel selbst, den Text von rest führt der Spieler aus.
 */
function einsatz(text) {
  const m = ohneKlammern(text).match(/^((?:\{\d+\})?)(?:, )?(?:\{T\}, )?(Discard a card, )?Sacrifice this \w+: (.+)/m);
  if (!m || /^Add /.test(m[3])) return null;
  const ziehe = /^Draw a card\./.test(m[3]) ? 1 : 0;
  const leben = Number(m[3].match(/^You gain (\d+) life\./)?.[1] ?? 0);
  return { kosten: m[1], ziehe, leben, rest: m[2] ? 'Discard a card' : ziehe || leben ? '' : m[3].trim() };
}

/** Ergänzt ein Token um alles, was das Testspiel darüber wissen muss. */
function spieltoken({ von: _, vielleicht: __, ...t }) {
  const text = t.text ?? '';
  const artefakt = /^Artifact — /.test(t.typ);
  return {
    deck: false, ...t, text, eile: /\bhaste\b/i.test(ohneKlammern(text)), mana: manaquelle(text, t.typ, ALLE), einsatz: einsatz(text),
    // Treasure, Clue und Co. liegen im Vorrat am Rand, bis man sie einzeln braucht.
    vorrat: artefakt && (/Sacrifice this/.test(text) || t.name === 'Powerstone'), rueck: Boolean(t.zweite),
    ...(t.zweite && { zweite: { ...t.zweite, mana: null, eile: false } }),
  };
}

/** Sucht das passende Bild zu einem Token, das es so nicht gedruckt gibt: gleicher Name, möglichst gleiche Farbe und Größe. */
function bebildere(t, katalog) {
  const punkte = (k) => (k.farben === t.farben ? 4 : 0) + (k.sta === t.sta && k.wid === t.wid ? 2 : 0) + (k.text ? 0 : 1);
  const name = t.name.toLowerCase();
  const gleich = katalog.filter((k) => k.name.toLowerCase() === name && /Creature/.test(k.typ) === /Creature/.test(t.typ)).sort((a, b) => punkte(b) - punkte(a))[0];
  return gleich ? { ...t, druck: gleich.druck, ...(gleich.rueckseite && { rueckseite: true }) } : t;
}

/** Tokens, die ein Kartentext beschreibt; Ersatz für Karten, die der Katalog noch nicht kennt. */
function ausText(k) {
  const gefunden = [];
  for (const [, sta, wid, mitte, kann = ''] of ohneKlammern(k.text).matchAll(/\b(\d+|X|\*)\/(\d+|X|\*) ([^.,;\n"]*?)\bcreature tokens?\b(?: with ([a-z][^."\n]*))?/g)) {
    const name = [...mitte.matchAll(/\b[A-Z][\w'-]*/g)].map((x) => x[0]).join(' ');
    if (!name) continue;
    const faehig = kann.match(/^(?:(?:flying|haste|trample|lifelink|vigilance|deathtouch|reach|menace|defender|hexproof|indestructible|first strike|double strike|prowess|decayed|toxic \d)(?:, and |, | and )?)+/)?.[0].replace(/(, and|,| and) ?$/, '') ?? '';
    gefunden.push({ name, typ: `${/\bartifact\b/.test(mitte) ? 'Artifact ' : ''}Creature — ${name}`, sta, wid, farben: Object.entries(FARBWORT).filter(([w]) => new RegExp(`\\b${w}\\b`).test(mitte)).map(([, f]) => f).join(''), text: faehig });
  }
  return gefunden;
}

/**
 * Tokens und Emblems, die das Deck erzeugt (deck: true, durch: Namen der Karten), dazu die gängigen Artefakt-Tokens.
 * katalog: alle gedruckten Tokens mit Bild und den Karten, die sie erzeugen (src/kern/tokens.js)
 */
function tokens(karten, katalog = []) {
  const gefunden = new Map();
  const merke = (t, deck, durch = null) => {
    const s = [t.name, t.sta, t.wid, t.farben, t.typ, ohneKlammern(t.text).trim().toLowerCase()].join('|');
    const alt = gefunden.get(s);
    const e = alt ?? { ...spieltoken(t), deck, durch: [] };
    e.deck ||= deck;
    if (durch && !e.durch.includes(durch)) e.durch.push(durch);
    gefunden.set(s, e);
  };
  const fest = (name) => katalog.find((t) => t.name === name && t.typ === `Artifact — ${name}`) ?? { name, typ: `Artifact — ${name}`, sta: null, wid: null, farben: '', text: FESTE[name] };
  for (const k of karten) {
    const namen = new Set([k.name, ...k.name.split(' // ')]);
    const bekannt = katalog.filter((t) => (t.von.length ? t.von : t.vielleicht ?? []).some((n) => namen.has(n)));
    for (const t of bekannt) merke(t, true, anzeigename(k));
    const text = ohneKlammern(k.text);
    if (!bekannt.length) for (const t of ausText(k)) merke(bebildere(t, katalog), true, anzeigename(k));
    for (const name of Object.keys(FESTE)) if (new RegExp(`\\b${name} tokens?\\b`).test(text)) merke(fest(name), true, anzeigename(k));
  }
  for (const name of Object.keys(FESTE)) merke(fest(name), false);
  return [...gefunden.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Sucht im Katalog nach Name, Typ und Größe, zum Beispiel „zombie 2/2“. */
function sucheTokens(text, katalog, anzahl = 40) {
  const worte = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (!worte.length) return [];
  const passt = (t) => {
    const such = `${t.name} ${t.typ} ${t.sta ?? ''}/${t.wid ?? ''}`.toLowerCase();
    return worte.every((w) => such.includes(w));
  };
  const rang = (t) => (t.name.toLowerCase().startsWith(worte[0]) ? 0 : 1);
  return katalog.filter(passt).sort((a, b) => rang(a) - rang(b) || b.von.length - a.von.length || a.name.localeCompare(b.name)).slice(0, anzahl).map(spieltoken);
}

/** Ein selbst zusammengestelltes Token, wenn möglich mit passendem Bild. */
const eigenesToken = (t, katalog) => spieltoken(bebildere(t, katalog));

module.exports = { spielkarte, tokens, sucheTokens, eigenesToken, manaquelle };
