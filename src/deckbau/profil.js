// Lernt aus echten Decks, welche Eigenschaften eine Strategie ausmachen, und bewertet damit
// auch Karten, die in der Statistik selbst nicht auftauchen (z. B. ältere Karten aus der Sammlung).

const { tr } = require('../kern/sprache.js');

const gemerkt = new WeakMap();

const ARTEN = ['Creature', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Planeswalker', 'Legendary', 'Equipment', 'Aura', 'Vehicle', 'Saga', 'Battle'];

/** Alle vergleichbaren Eigenschaften einer Karte: Community-Tags, Kartenart, Kreaturentyp, Schlüsselwörter. */
function merkmale(k) {
  let m = gemerkt.get(k);
  if (m) return m;
  m = new Set(k.tags);
  for (const teil of k.typ.split(' // ')) {
    const [links, rechts = ''] = teil.split(' — ');
    for (const a of ARTEN) if (links.includes(a) || rechts.includes(a)) m.add(`art:${a}`);
    if (/Creature|Kindred|Tribal/.test(links)) for (const t of rechts.split(' ').filter(Boolean)) m.add(`typ:${t}`);
  }
  for (const s of k.stich) m.add(`kw:${s}`);
  m = [...m];
  gemerkt.set(k, m);
  return m;
}

class Profil {
  /** gewichte: Map Merkmal → Gewicht > 0; mass: Rohwert, der als „sehr passend“ (0,8) gilt */
  constructor(gewichte, mass) {
    this.gewichte = gewichte;
    this.mass = mass;
  }

  roh(k) {
    let s = 0;
    for (const m of merkmale(k)) s += this.gewichte.get(m) ?? 0;
    return s;
  }

  /** 0 … 1 */
  passung(k) {
    return this.mass > 0 ? 1 - Math.exp((-1.6 * this.roh(k)) / this.mass) : 0;
  }

  /** Die wichtigsten Gründe, warum eine Karte zur Strategie passt. */
  gruende(k, anzahl = 2) {
    return merkmale(k).filter((m) => this.gewichte.has(m) && aussagekraeftig(m)).sort((a, b) => this.gewichte.get(b) - this.gewichte.get(a)).slice(0, anzahl).map(lesbar);
  }

  themen(anzahl = 8) {
    return [...this.gewichte].filter(([m]) => aussagekraeftig(m)).sort((a, b) => b[1] - a[1]).slice(0, anzahl).map(([m]) => lesbar(m));
  }
}

const DEUTSCH = {
  'gives-p1-p1-counters': tr('+1/+1-Marken'), 'gains-p1-p1-counters': tr('+1/+1-Marken'), 'p1-p1-counters-matter': tr('+1/+1-Marken'), 'repeatable-p1-p1-counters': tr('+1/+1-Marken'),
  'counters-matter': tr('Marken'), 'repeatable-creature-tokens': tr('Kreaturenspielsteine'), 'sacrifice-outlet-creature': tr('Opfern'), 'death-trigger': tr('Death Trigger'),
  'synergy-artifact': tr('Artefakte'), 'synergy-enchantment': tr('Verzauberungen'), 'synergy-instant': tr('Spontanzauber'), 'synergy-sorcery': tr('Hexereien'), 'synergy-equipment': tr('Ausrüstungen'),
  'reanimate-creature': 'Reanimation', 'lifegain-matters': 'Lifegain', 'repeatable-lifegain': 'Lifegain', lifegain: 'Lifegain', landfall: tr('Landung'), 'land-ramp': tr('Land-Ramp'),
  'draw-engine': tr('Card Draw'), 'mill-self': tr('Self-Mill'), 'cards-in-graveyard-matter': tr('Friedhof'), 'cast-trigger-you': tr('Cast Trigger'), sweeper: tr('Boardwipes'),
  anthem: tr('Anthem-Effekte'), 'attacking-matters': tr('Angreifen'), 'burn-player': 'Burn', 'synergy-planeswalker': 'Planeswalker', 'extra-turn': tr('Zusätzliche Züge'),
  creaturefall: tr('Kreaturen kommen ins Spiel'), artifactfall: tr('Artefakte kommen ins Spiel'), enchantmentfall: tr('Verzauberungen kommen ins Spiel'), tokenfall: tr('Spielsteine'), permanentfall: tr('Permanents kommen ins Spiel'),
  'synergy-noncreature': tr('Nichtkreatur-Zaubersprüche'), 'creature-count-matters': tr('Viele Kreaturen'), 'synergy-legendary': tr('Legendäre Karten'), 'synergy-commander': tr('Commander-Synergie'),
  'synergy-artifact-creature': tr('Artefaktkreaturen'), 'land-count-matters': tr('Viele Länder'), 'lands-matter': tr('Länder'), 'power-matters': tr('Hohe Stärke'), 'synergy-low-power': tr('Kreaturen mit geringer Stärke'), 'toughness-matters': tr('Widerstandskraft'),
  'synergy-aura': tr('Auren'), 'synergy-vehicle': tr('Fahrzeuge'), 'life-loss-matters': tr('Lebenspunkteverlust'), 'your-sacrifice-matters': tr('Opfern'), 'charge-counters-matter': tr('Ladungsmarken'), 'm1-m1-counters-matter': tr('-1/-1-Marken'),
  'synergy-token-creature': tr('Kreaturenspielsteine'), 'synergy-token': tr('Spielsteine'), 'hand-size-matters': tr('Viele Handkarten'), 'self-discard-matters': tr('Abwerfen'), 'opponent-discard-matters': tr('Gegner werfen ab'),
  'card-types-in-graveyard-matter': tr('Friedhof'), 'lands-in-graveyard-matter': tr('Länder im Friedhof'), 'synergy-graveyard-cast': tr('Wirken aus dem Friedhof'), 'reanimate-matters': 'Reanimation', 'synergy-mill': tr('Millen'),
  'synergy-flying': tr('Kreaturen mit Flugfähigkeit'), 'draw-matters': tr('Karten ziehen'), 'second-draw-matters': tr('Zweite gezogene Karte im Zug'), 'second-spell-matters': tr('Zweiter Zauberspruch im Zug'), 'storm-count-matters': tr('Viele Zaubersprüche pro Zug'),
  'top-matters': tr('Oberste Karte der Bibliothek'), 'synergy-food': tr('Speise-Spielsteine'), 'synergy-treasure': tr('Schatz-Spielsteine'), 'synergy-clue': tr('Hinweis-Spielsteine'), 'synergy-arcane': tr('Arkane Zaubersprüche'), 'high-mana-value-matters': tr('Hoher Manabetrag'),
  'synergy-multicolor': tr('Mehrfarbige Karten'), 'synergy-colorless': tr('Farblose Karten'), 'synergy-burn': 'Burn', 'synergy-snow': tr('Verschneite Permanents'), 'artifact-count-matters': tr('Viele Artefakte'), 'synergy-historic': tr('Historische Karten'),
  'monarch-matters': 'Monarch', 'synergy-modified': tr('Modifizierte Kreaturen'), 'synergy-cycling': tr('Umwandlung'), 'synergy-poison': tr('Giftmarken'), 'synergy-party': tr('Abenteurergruppe'), 'synergy-gate': tr('Tore'), 'synergy-dice': tr('Würfeln'),
  'synergy-exile-cast': tr('Wirken aus dem Exil'), 'synergy-shrine': tr('Schreine'), 'synergy-theft': tr('Kontrolle übernehmen'), 'synergy-dungeon': tr('Gewölbe'), 'synergy-defender': tr('Verteidiger'), 'x-cost-matters': tr('X-Zaubersprüche'), 'synergy-enchantment-creature': tr('Verzauberungskreaturen'),
};
/** Nur Merkmale, die einem Spieler als Begründung etwas sagen; der Rest wirkt still in der Bewertung mit. */
const aussagekraeftig = (m) => m in DEUTSCH || /^(kw|typ):/.test(m);

function lesbar(m) {
  if (DEUTSCH[m]) return DEUTSCH[m];
  const [art, wert] = m.includes(':') ? m.split(':') : ['', m];
  if (art === 'typ') return `${wert} Typal`;
  if (art === 'kw') return wert;
  return wert;
}

/**
 * Vergleicht die Häufigkeit jedes Merkmals in den Vorbildkarten mit der in allen spielbaren Karten.
 * vorbilder: [[karte, gewicht]], vergleich: Karten, die grundsätzlich infrage kommen
 */
function lerneProfil(vorbilder, vergleich) {
  const beste = vorbilder.filter(([k, g]) => g > 0 && !k.rollen.includes('land'));
  const summe = beste.reduce((s, [, g]) => s + g, 0);
  if (beste.length < 8 || !summe) return new Profil(new Map(), 0);
  const dort = new Map();
  const treffer = new Map();
  for (const [k, g] of beste) {
    for (const m of merkmale(k)) {
      dort.set(m, (dort.get(m) ?? 0) + g / summe);
      treffer.set(m, (treffer.get(m) ?? 0) + 1);
    }
  }
  const normalwert = new Map();
  for (const k of vergleich) for (const m of merkmale(k)) if (dort.has(m)) normalwert.set(m, (normalwert.get(m) ?? 0) + 1 / vergleich.length);
  const gewichte = new Map();
  for (const [m, anteil] of dort) {
    if (treffer.get(m) < 3) continue;
    const ueber = Math.log((anteil + 0.01) / ((normalwert.get(m) ?? 0) + 0.01));
    if (ueber > 0.26) gewichte.set(m, ueber * Math.sqrt(anteil));
  }
  return mitMass(gewichte, beste.map(([k]) => k));
}

function mitMass(gewichte, karten) {
  const p = new Profil(gewichte, 1);
  const rohe = karten.map((k) => p.roh(k)).sort((a, b) => a - b);
  p.mass = rohe[Math.floor(rohe.length * 0.75)] || 1;
  return p;
}

// Was eine Belohnungskarte („… matters“) an passenden Zulieferern braucht.
const ZULIEFERER = {
  'p1-p1-counters-matter': ['gives-p1-p1-counters', 'repeatable-p1-p1-counters', 'repeatable-proliferate'], 'gives-p1-p1-counters': ['p1-p1-counters-matter', 'repeatable-proliferate'],
  'counters-matter': ['repeatable-proliferate', 'gives-p1-p1-counters'], 'lifegain-matters': ['lifegain', 'repeatable-lifegain', 'drain-life', 'gives-lifelink'],
  'synergy-token-creature': ['repeatable-creature-tokens', 'multiple-bodies'], 'synergy-token': ['repeatable-creature-tokens', 'multiple-bodies'], 'creature-count-matters': ['repeatable-creature-tokens', 'multiple-bodies'],
  landfall: ['land-ramp', 'extra-land', 'tutor-land-to-battlefield', 'lands-matter'], 'lands-matter': ['land-ramp', 'extra-land', 'landfall'],
  'cards-in-graveyard-matter': ['mill-self', 'graveyard-fuel-creature', 'discard-outlet'], 'reanimate-creature': ['mill-self', 'discard-outlet', 'graveyard-fuel-creature'], 'synergy-mill': ['mill-self', 'mill-any', 'mill-opponent'],
  'your-sacrifice-matters': ['sacrifice-outlet-creature', 'repeatable-creature-tokens', 'death-trigger'], 'death-trigger': ['sacrifice-outlet-creature', 'repeatable-creature-tokens', 'reanimate-creature'], 'sacrifice-outlet-creature': ['death-trigger', 'repeatable-creature-tokens'],
  'draw-matters': ['draw-engine', 'pure-draw', 'burst-draw'], 'second-draw-matters': ['draw-engine', 'pure-draw'], 'second-spell-matters': ['cantrip', 'cost-reducer'], 'storm-count-matters': ['cantrip', 'ritual'],
  'synergy-instant': ['cantrip'], 'discard-matters': ['discard-outlet', 'repeatable-loot'], 'self-discard-matters': ['discard-outlet', 'repeatable-loot'], 'opponent-discard-matters': ['discard'],
  'attacking-matters': ['anthem', 'gives-haste', 'gives-trample', 'repeatable-creature-tokens'], 'toughness-matters': ['toughness-matters'], 'synergy-treasure': ['synergy-artifact'],
};

/** Ersatzprofil nur aus den Texten der Kommandeure, falls keine Statistik vorliegt. */
function profilAusText(kommandeure, vergleich) {
  const gewichte = new Map();
  const merke = (m, g) => gewichte.set(m, Math.max(gewichte.get(m) ?? 0, g));
  const alleTypen = new Set(vergleich.flatMap(merkmale).filter((m) => m.startsWith('typ:')).map((m) => m.slice(4)));
  for (const k of kommandeure) {
    const text = k.text.replaceAll(k.name.split(',')[0], '');
    for (const m of k.tags) {
      if (/^(synergy-|typal-)|matters?$|fall$/.test(m)) merke(m, 1);
      for (const z of ZULIEFERER[m] ?? []) merke(z, 0.8);
    }
    for (const [wort] of text.matchAll(/\b[A-Z][a-z]+\b/g)) {
      const einzahl = [wort, wort.replace(/s$/, ''), wort.replace(/ves$/, 'f'), wort.replace(/ies$/, 'y')].find((w) => alleTypen.has(w));
      if (einzahl) merke(`typ:${einzahl}`, 1.4);
    }
    for (const a of ['artifact', 'enchantment', 'instant', 'sorcery', 'equipment', 'aura', 'planeswalker', 'vehicle', 'saga', 'legendary']) {
      if (new RegExp(`\\b${a}`, 'i').test(text)) merke(`art:${a[0].toUpperCase()}${a.slice(1)}`, 0.7);
    }
  }
  return mitMass(gewichte, vergleich.filter((k) => merkmale(k).some((m) => gewichte.has(m))));
}

module.exports = { merkmale, lerneProfil, profilAusText, Profil };
