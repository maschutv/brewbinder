// Übersetzt die englischen Combo-Abläufe von Commander Spellbook in knappes Deutsch.
// Die Texte sind aus wenigen Satzmustern gebaut. Übersetzt wird deshalb Satzteil für Satzteil, im Telegrammstil mit dem Verb am Ende
// („Sol Ring tappen: {C}{C} erzeugen“); so stimmt die Grammatik immer. Was die Regeln nicht kennen, bleibt ganz auf Englisch.

const NEIN = Symbol('unbekannt');
const nein = () => {
  throw NEIN;
};
const versuche = (tu) => {
  try {
    return tu();
  } catch (f) {
    if (f !== NEIN) throw f;
    return null;
  }
};

// ---------- Wortschatz ----------

const K = '\u0001\\d+\u0001'; // Platzhalter für einen Kartennamen
const M = '(?:\\{[^}]+\\})+';
const ZAHLEN = { one: 'eine', two: 'zwei', three: 'drei', four: 'vier', five: 'fünf', six: 'sechs', seven: 'sieben', eight: 'acht', nine: 'neun', ten: 'zehn', x: 'X' };
const Z = `(?:\\d+|X|${Object.keys(ZAHLEN).join('|')})`;
const zahl = (w) => ZAHLEN[w.toLowerCase()] ?? w;

/** Hauptwort: [Einzahl, Geschlecht, Mehrzahl, Mehrzahl im Dativ] */
const NOMEN = {
  creature: ['Kreatur', 'f', 'Kreaturen'], land: ['Land', 'n', 'Länder', 'Ländern'], artifact: ['Artefakt', 'n', 'Artefakte', 'Artefakten'], enchantment: ['Verzauberung', 'f', 'Verzauberungen'],
  permanent: ['Permanent', 'n', 'Permanents'], card: ['Karte', 'f', 'Karten'], spell: ['Zauberspruch', 'm', 'Zaubersprüche', 'Zaubersprüchen'], token: ['Token', 'n', 'Tokens'], copy: ['Kopie', 'f', 'Kopien'],
  opponent: ['Gegner', 'm', 'Gegner', 'Gegnern'], player: ['Spieler', 'm', 'Spieler', 'Spielern'], trigger: ['Trigger', 'm', 'Trigger', 'Triggern'], ability: ['Fähigkeit', 'f', 'Fähigkeiten'],
  counter: ['Marke', 'f', 'Marken'], instant: ['Spontanzauber', 'm', 'Spontanzauber', 'Spontanzaubern'], sorcery: ['Hexerei', 'f', 'Hexereien'], planeswalker: ['Planeswalker', 'm', 'Planeswalker', 'Planeswalkern'],
  equipment: ['Ausrüstung', 'f', 'Ausrüstungen'], aura: ['Aura', 'f', 'Auren'], turn: ['Zug', 'm', 'Züge', 'Zügen'], commander: ['Commander', 'm', 'Commander', 'Commandern'], target: ['Ziel', 'n', 'Ziele', 'Zielen'],
  dungeon: ['Dungeon', 'm', 'Dungeons'], vehicle: ['Fahrzeug', 'n', 'Fahrzeuge', 'Fahrzeugen'], saga: ['Saga', 'f', 'Sagas'], emblem: ['Emblem', 'n', 'Embleme', 'Emblemen'], effect: ['Effekt', 'm', 'Effekte', 'Effekten'],
  forest: ['Wald', 'm', 'Wälder', 'Wäldern'], island: ['Insel', 'f', 'Inseln'], swamp: ['Sumpf', 'm', 'Sümpfe', 'Sümpfen'], mountain: ['Gebirge', 'n', 'Gebirge', 'Gebirgen'], plains: ['Ebene', 'f', 'Ebenen'],
  'extra turn': ['Extrazug', 'm', 'Extrazüge', 'Extrazügen'], 'creature card': ['Kreaturenkarte', 'f', 'Kreaturenkarten'], 'land card': ['Länderkarte', 'f', 'Länderkarten'], 'artifact card': ['Artefaktkarte', 'f', 'Artefaktkarten'],
  'creature spell': ['Kreaturenzauber', 'm', 'Kreaturenzauber', 'Kreaturenzaubern'], 'artifact creature': ['Artefaktkreatur', 'f', 'Artefaktkreaturen'], 'basic land': ['Standardland', 'n', 'Standardländer', 'Standardländern'],
  'combat phase': ['Kampfphase', 'f', 'Kampfphasen'], 'main phase': ['Hauptphase', 'f', 'Hauptphasen'], 'postcombat main phase': ['zweite Hauptphase', 'f', 'Hauptphasen'], 'mana rock': ['Mana Rock', 'm', 'Mana Rocks'],
  'token copy': ['Token-Kopie', 'f', 'Token-Kopien'], 'mana ability': ['Manafähigkeit', 'f', 'Manafähigkeiten'], attacker: ['Angreifer', 'm', 'Angreifer', 'Angreifern'], blocker: ['Blocker', 'm', 'Blocker', 'Blockern'],
  'upkeep': ['Versorgungssegment', 'n', 'Versorgungssegmente', 'Versorgungssegmenten'], 'end step': ['Endsegment', 'n', 'Endsegmente', 'Endsegmenten'], 'draw step': ['Ziehsegment', 'n', 'Ziehsegmente', 'Ziehsegmenten'],
  'poison counter': ['Giftmarke', 'f', 'Giftmarken'], 'loyalty counter': ['Loyalitätsmarke', 'f', 'Loyalitätsmarken'], 'loyalty ability': ['Loyalitätsfähigkeit', 'f', 'Loyalitätsfähigkeiten'], 'charge counter': ['Ladungsmarke', 'f', 'Ladungsmarken'],
  'time counter': ['Zeitmarke', 'f', 'Zeitmarken'], 'energy counter': ['Energiemarke', 'f', 'Energiemarken'], 'experience counter': ['Erfahrungsmarke', 'f', 'Erfahrungsmarken'], 'library': ['Bibliothek', 'f', 'Bibliotheken'],
  'graveyard': ['Friedhof', 'm', 'Friedhöfe', 'Friedhöfen'], hand: ['Hand', 'f', 'Hände', 'Händen'], clone: ['Klon', 'm', 'Klone', 'Klonen'], 'replacement effect': ['Ersatzeffekt', 'm', 'Ersatzeffekte', 'Ersatzeffekten'], 'instant card': ['Spontanzauberkarte', 'f', 'Spontanzauberkarten'], nonland: ['Nichtland-Permanent', 'n', 'Nichtland-Permanents'], life: ['Leben', 'n', 'Leben'], power: ['Stärke', 'f', 'Stärken'], toughness: ['Widerstandskraft', 'f', 'Widerstandskräfte'], 'life total': ['Lebenspunktestand', 'm', 'Lebenspunktestände'], 'enchantment card': ['Verzauberungskarte', 'f', 'Verzauberungskarten'], 'permanent card': ['bleibende Karte', 'f', 'bleibende Karten'], 'untap step': ['Enttappsegment', 'n', 'Enttappsegmente'], combat: ['Kampf', 'm', 'Kämpfe'], ape: ['Ape', 'm', 'Apes'],
  instance: ['Auslösung', 'f', 'Auslösungen'], ring: ['Ring', 'm', 'Ringe', 'Ringen'],
};
const FAEHIG = 'persist/undying|enters-the-battlefield|enter-the-battlefield|enters the battlefield|leaves-the-battlefield|persist|undying|equip|ninjutsu|cascade|storm|earthbend|kicker|buyback|flashback|cycling|encore|unearth|sacrifice|death|modular|evoke|foretell|madness|exploit|myriad|landfall|magecraft|constellation|cumulative upkeep|untap|mana|loyalty|activated|triggered|replicate|dredge|escape|transmute|channel|reconfigure|outlast|adapt|exhaust|craft|warp|harmonize|firebend|waterbend|airbend|enlist|connive|explore|mentor|training|evolve|soulbond|offspring|bestow|embalm|eternalize|gravestorm|casualty|demonstrate|delve|crew|station|saddle|level up|fortify|morph|megamorph|disguise|cloak|suspend|vanishing|fading|echo|upkeep|ETB|LTB|attack|combat damage|damage|draw|token|copy|tap|enter|enters|spectacle|surge|prowl|dash|blitz|retrace|jump-start|aftermath|plot|scavenge|graft|convoke|improvise|affinity|annihilator|exalted|extort|haunt|hideaway|imprint|living weapon|myriad|recover|reinforce|renown|riot|ripple|splice|squad|tribute|unleash|boast|discover|collect evidence|impending|gift|freerunning|mayhem|sneak|web-slinging|mobilize|endure';
const FAEHIG_DE = { 'persist/undying': 'Persist- oder Undying', 'enters-the-battlefield': 'ETB', 'enter-the-battlefield': 'ETB', 'enters the battlefield': 'ETB', 'leaves-the-battlefield': 'LTB', sacrifice: 'Opfer', death: 'Sterbe', untap: 'Enttapp', loyalty: 'Loyalitäts', activated: 'aktivierte', attack: 'Angriffs', 'combat damage': 'Kampfschadens', damage: 'Schadens', draw: 'Zieh', enter: 'ETB', enters: 'ETB', 'cumulative upkeep': 'Cumulative-Upkeep' };
const gross = (t) => t.replace(/^(\u0001?)(\p{L})/u, (_, a, b) => a + b.toUpperCase());
/** Eigenschaftswörter, die gebeugt werden: Stamm */
const ADJ = {
  other: 'ander', first: 'erst', second: 'zweit', third: 'dritt', fourth: 'viert', fifth: 'fünft', last: 'letzt', next: 'nächst', original: 'ursprünglich', new: 'neu', additional: 'zusätzlich', extra: 'zusätzlich', legendary: 'legendär', untapped: 'ungetappt', tapped: 'getappt',
  red: 'rot', blue: 'blau', green: 'grün', black: 'schwarz', white: 'weiß', colorless: 'farblos', attacking: 'angreifend', remaining: 'übrig', same: 'gleich', copied: 'kopiert', enchanted: 'verzaubert', equipped: 'ausgerüstet', chosen: 'gewählt', exiled: 'ins Exil geschickt', sacrificed: 'geopfert', previous: 'vorherig', final: 'letzt', 'mana-producing': 'manaerzeugend', fetched: 'gesucht', animated: 'animiert', newest: 'neuest', oldest: 'ältest', surviving: 'überlebend', created: 'erzeugt', nonattacking: 'nicht angreifend', unblocked: 'ungeblockt', attached: 'angelegt', mutated: 'mutiert', earthbent: 'per Earthbend belebt', imprinted: 'eingeprägt', applicable: 'passend', newly: 'neu', 'so-exiled': 'so ins Exil geschickt', 'so-drawn': 'so gezogen', 'so-discarded': 'so abgeworfen', 'so-sacrificed': 'so geopfert', 'so-destroyed': 'so zerstört', 'so-milled': 'so gemillt', 'so-damaged': 'so getroffen', 'so-returned': 'so zurückgebracht', targeted: 'anvisiert', bounced: 'zurückgenommen',
};
const VORNE = { nonland: 'Nichtland-', noncreature: 'Nichtkreatur-', nontoken: 'Nichttoken-', nonbasic: 'Nichtstandard-', nonlegendary: 'nichtlegendäre ', 'persist/undying': 'Persist- oder Undying-', persist: 'Persist-', undying: 'Undying-', creature: 'Kreaturen-', artifact: 'Artefakt-', land: 'Land-', snow: 'Schnee-', mana: 'Mana-', enchantment: 'Verzauberungs-' };
const KEYWORDS = { haste: 'Eile', flying: 'Flugfähigkeit', lifelink: 'Lebensverknüpfung', deathtouch: 'Todesberührung', trample: 'Trampelschaden', vigilance: 'Wachsamkeit', indestructible: 'Unzerstörbarkeit', hexproof: 'Fluchsicherheit', 'double strike': 'Doppelschlag', 'first strike': 'Erstschlag', reach: 'Reichweite', menace: 'Bedrohlichkeit', defender: 'Verteidiger', shroud: 'Verhülltheit', flash: 'Aufblitzen', infect: 'Infizieren', wither: 'Welken', prowess: 'Bravour', decayed: 'Decayed', persist: 'Persist', undying: 'Undying', convoke: 'Convoke', cascade: 'Cascade', storm: 'Storm', flashback: 'Flashback', toxic: 'Toxic' };
const KW = `(?:${Object.keys(KEYWORDS).join('|')})`;

const ARTIKEL = {
  der: { m: { n: 'der', a: 'den', d: 'dem' }, f: { n: 'die', a: 'die', d: 'der' }, n: { n: 'das', a: 'das', d: 'dem' }, p: { n: 'die', a: 'die', d: 'den' } },
  ein: { m: { n: 'ein', a: 'einen', d: 'einem' }, f: { n: 'eine', a: 'eine', d: 'einer' }, n: { n: 'ein', a: 'ein', d: 'einem' } },
};
const wieDer = (stamm) => ({ m: { n: `${stamm}er`, a: `${stamm}en`, d: `${stamm}em` }, f: { n: `${stamm}e`, a: `${stamm}e`, d: `${stamm}er` }, n: { n: `${stamm}es`, a: `${stamm}es`, d: `${stamm}em` }, p: { n: `${stamm}e`, a: `${stamm}e`, d: `${stamm}en` } });
const wieEin = (stamm) => ({ m: { n: stamm, a: `${stamm}en`, d: `${stamm}em` }, f: { n: `${stamm}e`, a: `${stamm}e`, d: `${stamm}er` }, n: { n: stamm, a: stamm, d: `${stamm}em` }, p: { n: `${stamm}e`, a: `${stamm}e`, d: `${stamm}en` } });
Object.assign(ARTIKEL, { jeder: wieDer('jed'), dieser: wieDer('dies'), dein: wieEin('dein'), ihr: wieEin('ihr'), kein: wieEin('kein') });
/** Endung des Eigenschaftsworts. art: 'bestimmt' | 'gemischt' | 'ohne' */
function endung(art, g, fall) {
  if (g === 'p') return art === 'ohne' && fall !== 'd' ? 'e' : 'en';
  if (fall === 'd') return art === 'ohne' ? (g === 'f' ? 'er' : 'em') : 'en';
  if (g === 'm') return fall === 'a' ? 'en' : art === 'bestimmt' ? 'e' : 'er';
  return g === 'f' || art === 'bestimmt' ? 'e' : 'es';
}

// ---------- Hauptwortgruppen: „a 1/1 Soldier creature token you control“ ----------

const FUERWORT = { it: { n: 'sie', a: 'sie', d: 'ihr' }, itself: { n: 'sie', a: 'sich selbst', d: 'sich selbst' }, them: { n: 'sie', a: 'sie', d: 'ihnen' }, they: { n: 'sie', a: 'sie', d: 'ihnen' }, you: { n: 'du', a: 'dich', d: 'dir' }, yourself: { n: 'du', a: 'dich', d: 'dir' }, themselves: { n: 'sie', a: 'sich selbst', d: 'sich selbst' }, 'any target': { n: 'ein beliebiges Ziel', a: 'ein beliebiges Ziel', d: 'einem beliebigen Ziel' }, 'each other': { a: 'einander', d: 'einander', n: 'einander' }, 'the ring': { n: 'der Ring', a: 'den Ring', d: 'dem Ring' }, 'both': { n: 'beide', a: 'beide', d: 'beiden' }, 'one': { n: 'eine', a: 'eine', d: 'einer' } };

const PHRASEN = {
  'any applicable target': ['ein passendes Ziel', 'ein passendes Ziel', 'einem passenden Ziel'], 'the instant or sorcery': ['der Spontanzauber oder die Hexerei', 'den Spontanzauber oder die Hexerei', 'dem Spontanzauber oder der Hexerei'], 'the instant or sorcery spell': ['der Spontanzauber oder die Hexerei', 'den Spontanzauber oder die Hexerei', 'dem Spontanzauber oder der Hexerei'], 'an instant or sorcery spell': ['ein Spontanzauber oder eine Hexerei', 'einen Spontanzauber oder eine Hexerei', 'einem Spontanzauber oder einer Hexerei'],
  'a land card with a basic land type': ['eine Länderkarte mit Standardlandtyp', 'eine Länderkarte mit Standardlandtyp', 'einer Länderkarte mit Standardlandtyp'], 'the top card of your library': ['die oberste Karte deiner Bibliothek', 'die oberste Karte deiner Bibliothek', 'der obersten Karte deiner Bibliothek'], 'all other cards that were exiled with it': ['alle anderen damit ins Exil geschickten Karten', 'alle anderen damit ins Exil geschickten Karten', 'allen anderen damit ins Exil geschickten Karten'],
  "each spell you've cast this turn": ['jeder Zauberspruch, den du in diesem Zug gewirkt hast', 'jeden Zauberspruch, den du in diesem Zug gewirkt hast', 'jedem Zauberspruch, den du in diesem Zug gewirkt hast'], 'your life total': ['dein Lebenspunktestand', 'deinen Lebenspunktestand', 'deinem Lebenspunktestand'], "an opponent's": ['der eines Gegners', 'den eines Gegners', 'dem eines Gegners'], 'your hand': ['deine Hand', 'deine Hand', 'deiner Hand'],
  'each other creature': ['jede andere Kreatur', 'jede andere Kreatur', 'jeder anderen Kreatur'], 'the creature it is attached to': ['die Kreatur, an der sie angelegt ist', 'die Kreatur, an der sie angelegt ist', 'der Kreatur, an der sie angelegt ist'], 'the land it is attached to': ['das Land, an dem sie angelegt ist', 'das Land, an dem sie angelegt ist', 'dem Land, an dem sie angelegt ist'], 'the legend rule': ['die Legendenregel', 'die Legendenregel', 'der Legendenregel'],
};
const NACH = [
  [/ (?:that )?you control$/, () => ' unter deiner Kontrolle'],
  [/ under your control$/, () => ' unter deiner Kontrolle'],
  [/ (?:that )?(?:an|target|that) opponent controls$/, () => ' eines Gegners'],
  [/ (?:that )?your opponents control$/, () => ' deiner Gegner'],
  [/ (?:that )?each opponent controls$/, () => ' jedes Gegners'],
  [/ from step (\d+)$/, (m) => ` aus Schritt ${m[1]}`],
  [/ (?:cast|created|returned|activated|targeted|copied|exiled|sacrificed|put onto the battlefield|played|chosen) (?:in|during) step (\d+)$/, (m) => ` aus Schritt ${m[1]}`],
  [new RegExp(` that (?:doesn't|don't|didn't|does not) have (${KW})$`), (m) => ` ohne ${KEYWORDS[m[1]]}`], [/ without (flying|haste|persist|undying)$/, (m) => ` ohne ${KEYWORDS[m[1]]}`],
  [/ with (power|toughness|mana value) (\d+|X)( or (?:less|greater))?$/, (m) => ` mit ${{ power: 'Stärke', toughness: 'Widerstandskraft', 'mana value': 'Manabetrag' }[m[1]]} ${{ ' or less': 'höchstens ', ' or greater': 'mindestens ' }[m[3]] ?? ''}${m[2]}`],
  [new RegExp(` targeted by (${K})$`), (m) => ` (Ziel von ${m[1]})`], [/ (?:that )?you (?:don't|do not) control$/, () => ' (nicht unter deiner Kontrolle)'],
  [new RegExp(` (?:with|that has|that have) (${KW})(?:,? and (${KW}))?$`), (m) => ` mit ${KEYWORDS[m[1]]}${m[2] ? ` und ${KEYWORDS[m[2]]}` : ''}`],
  [new RegExp(` (?:with|that has) (.+ counters?) on (?:it|them)$`), (m) => ` mit ${np(m[1], 'd')}`],
  [/ without (.+ counters?) on (?:it|them)$/, (m) => ` ohne ${np(m[1].replace(/^an? /, ''), 'a')}`],
  [/ (?:from|in) your graveyard$/, () => ' in deinem Friedhof'],
  [/ (?:from|in) your hand$/, () => ' in deiner Hand'],
  [/ of your library$/, () => ' deiner Bibliothek'],
  [/ (?:on|onto) the battlefield$/, () => ' im Spiel'],
  [/ on the stack$/, () => ' auf dem Stapel'],
  [/ from steps (\d+) and (\d+)$/, (m) => ` aus den Schritten ${m[1]} und ${m[2]}`], [/ from step (\d+) and (\d+)$/, (m) => ` aus den Schritten ${m[1]} und ${m[2]}`],
  [/ except (?:for )?(.+)$/, (m) => ` außer ${np(m[1], 'd')}`], [/ other than (.+)$/, (m) => ` außer ${np(m[1], 'd')}`],
  [/ targeting (.+)$/, (m) => ` (Ziel: ${np(m[1], 'n')})`], [/ you have$/, () => ''],
  [/ (?:that (?:is|are|enters?) )?tapped and attacking$/, () => ' (getappt und angreifend)'], [/ that (?:aren't|isn't|is not|are not) legendary$/, () => ' (nicht legendär)'], [/,? except (?:it|they)(?: is|'s| are|'re|'s)? ?(?:not|n't|isn't|aren't) legendary$/, () => ' (nicht legendär)'],
  [/ that (?:is|are) (\d+\/\d+ [A-Z]\w+?)s?(?: creatures?)? in addition to (?:its|their) other (?:colors and )?types$/, (m) => ` (zusätzlich ${m[1]})`],
  [/ of your choice$/, () => ' deiner Wahl'],
  [/ (?:of|from) (.+)$/, (m) => ` von ${np(m[1], 'd')}`],
  [/ due to (.+)$/, (m) => ` (durch ${np(m[1], 'a')})`],
  [/ to which (.+) is attached$/, (m) => `, an der ${np(m[1], 'n')} angelegt ist`],
  [/ (?:that )?(.+) (?:is|are) attached to$/, (m) => `, an der ${np(m[1], 'n')} angelegt ist`],
];

function finde(wort) {
  const w = wort.toLowerCase();
  if (NOMEN[w]) return [NOMEN[w], false];
  if (w === 'copies') return [NOMEN.copy, true];
  if (w === 'abilities') return [NOMEN.ability, true];
  if (w === 'libraries') return [NOMEN.library, true];
  for (const [von, nach] of [[/abilities$/, 'ability'], [/copies$/, 'copy'], [/s$/, '']]) if (von.test(w) && NOMEN[w.replace(von, nach)]) return [NOMEN[w.replace(von, nach)], true];
  return null;
}

/** Liefert [Grundform, Geschlecht, Mehrzahl?, Eigenschaftswörter] für alles nach dem Artikel. */
function kern(t, fall) {
  const adj = [];
  let vorn = '';
  for (;;) {
    let m;
    const n = finde(t);
    if (n) {
      const [[ez, g, mz, mzd = mz], viele] = n;
      const wort = viele ? (fall === 'd' ? mzd : mz) : ez;
      return { wort: vorn + wort, g: viele ? 'p' : g, adj };
    }
    if ((m = /^([+-](?:\d+|X)\/[+-](?:\d+|X)) counters?$/.exec(t))) return { wort: `${m[1]}-Marke${t.endsWith('s') ? 'n' : ''}`, g: t.endsWith('s') ? 'p' : 'f', adj };
    if ((m = new RegExp(`^(${FAEHIG}) (ability|abilities|triggers?|costs?)$`, 'i').exec(t))) {
      const w = m[1].toLowerCase();
      if (w === 'activated') return { wort: m[2] === 'ability' ? 'Fähigkeit' : 'Fähigkeiten', g: m[2] === 'ability' ? 'f' : 'p', adj };
      const [[ez, g, mz]] = m[2].startsWith('cost') ? [[['Kosten', 'p', 'Kosten']]][0] : finde(m[2]);
      const viele = /ies$|s$/.test(m[2]);
      const de = FAEHIG_DE[w] ?? gross(m[1]);
      return { wort: `${de}-${viele ? mz : ez}`, g: viele ? 'p' : g, adj };
    }
    // Tokens: „1/1 white Soldier creature token(s)“
    if ((m = /^((?:\d+|X)\/(?:\d+|X) )?((?:(?:legendary|colorless|white|blue|black|red|green)(?:,? and |, | ))*)((?:[A-Z][\w'-]*(?: and | )?)*)((?:(?:artifact|creature|enchantment|land) )*)tokens?$/.exec(t))) {
      const farben = [...m[2].matchAll(/colorless|white|blue|black|red|green/g)].map(([f]) => ADJ[f]);
      const typ = m[3].trim().replace(/\s+/g, '-');
      const art = typ ? '' : /creature/.test(m[4]) ? 'Kreaturen' : /artifact/.test(m[4]) ? 'Artefakt' : /land/.test(m[4]) ? 'Land' : '';
      const wort = `${m[1] ?? ''}${typ ? `${typ}-Token` : art ? `${art}token` : 'Token'}${t.endsWith('s') ? 's' : ''}`;
      return { wort: `${wort}${farben.length ? ` (${farben.join(', ')})` : ''}`, g: t.endsWith('s') ? 'p' : 'n', adj };
    }
    if ((m = /^(Treasure|Food|Clue|Blood|Gold|Map|Powerstone|Junk|Incubator|Lander|Shard|Role|Mutagen|Eldrazi Spawn|Eldrazi Scion|Saproling|Squirrel|Zombie|Goblin|Soldier|Thopter|Servo|Elf|Human|Spirit|Dragon|Faerie|Rat|Bat|Insect|Plant|Elemental|Golem|Myr|Construct|Pest|Cat|Vampire|Wolf|Angel|Demon|Pirate|Merfolk|Ally|Sliver|Druid|Wizard|Knight|Rogue|Warrior)(s|\(s\))?$/.exec(t))) {
      const ding = /^(?:Treasure|Food|Clue|Blood|Gold|Map|Powerstone|Junk|Incubator|Lander|Shard|Role|Mutagen|Eldrazi)/.test(m[1]);
      return { wort: `${m[1].replace(' ', '-')}-${ding ? 'Token' : 'Kreatur'}${m[2] ? (ding ? 's' : 'en') : ''}`, g: m[2] ? 'p' : ding ? 'n' : 'f', adj };
    }
    const [erst] = t.split(' ');
    if ((m = /^([a-z]+)(?:-loyalty)? counters?$/.exec(t)) && !ADJ[m[1]]) return { wort: `${gross(m[1])}-Marke${t.endsWith('s') ? 'n' : ''}`, g: t.endsWith('s') ? 'p' : 'f', adj };
    if ((m = /^([a-z]{4,}) (ability|trigger)$/.exec(t)) && !ADJ[m[1]] && !VORNE[m[1]]) return { wort: `${gross(m[1])}-${NOMEN[m[2]][0]}`, g: NOMEN[m[2]][1], adj };
    if ((m = /^((?:[A-Z][a-z]+)(?: [A-Z][a-z]+)?)$/.exec(t)) && !NOMEN[t.toLowerCase()]) return { wort: `${t.replace(' ', '-').replace(/s$/, '')}-Permanent${/[^s]s$/.test(t) ? 's' : ''}`, g: /[^s]s$/.test(t) ? 'p' : 'n', adj };
    if (ADJ[erst.toLowerCase()] && t.length > erst.length) adj.push(ADJ[erst.toLowerCase()]);
    else if (VORNE[erst] && t.length > erst.length) vorn += VORNE[erst];
    else return nein();
    t = t.slice(erst.length + 1);
  }
}

function np(text, fall) {
  const t = text.trim();
  let m;
  if (new RegExp(`^${K}$`).test(t)) return t;
  if (FUERWORT[t.toLowerCase()]) return FUERWORT[t.toLowerCase()][fall];
  if (PHRASEN[t]) return PHRASEN[t][{ n: 0, a: 1, d: 2 }[fall]];
  if ((m = /^(an?|the|both) ([+-]1\/[+-]1) and (?:an? )?([+-]1\/[+-]1) counters?( on .+)?$/i.exec(t))) return `${/^a/i.test(m[1]) ? 'je eine' : fall === 'd' ? 'den' : 'die'} ${m[2]}- und ${m[3]}-Marke${/^a/i.test(m[1]) ? '' : 'n'}${m[4] ? ` auf ${np(m[4].slice(4), 'd')}` : ''}`;
  if (/persist or undying/.test(t)) return np(t.replace('persist or undying', 'persist/undying'), fall);
  if ((m = /^(.+?) (?:that (?:was|were) )?(exiled|drawn|discarded|sacrificed|destroyed|milled|returned|dealt damage)(?: in)? this way$/.exec(t)) && (m = /^(each|every|all|the|any|\w+) (.+)$/.exec(`${m[1]}|${m[2]}`))) {
    const [gruppe, wie] = m[2].split('|');
    return np(`${m[1]} so-${wie === 'dealt damage' ? 'damaged' : wie} ${gruppe}`, fall);
  }
  // Aufzählungen
  for (const [wort, de] of [['and', 'und'], ['or', 'oder'], ['and/or', 'und/oder']]) {
    const stellen = [...t.matchAll(new RegExp(`,? ${wort} `, 'g'))];
    for (const s of stellen) {
      const r = versuche(() => `${t.slice(0, s.index).split(/, /).map((x) => np(x, fall)).join(', ')} ${de} ${np(t.slice(s.index + s[0].length), fall)}`);
      if (r) return r;
    }
  }
  const mitKarte = [
    [`^(?:the|each|a|an) (${K})$`, (x) => x[1]],
    [`^(?:the )?(${K}) spell$`, (x) => x[1]],
    [`^(?:both|the|all) (${K}) spells$`, (x) => `${fall === 'd' ? 'allen' : 'alle'} ${x[1]}`],
    [`^(?:the )(oldest|newest|older|newer) (${K})$`, (x) => `die ${/^old/i.test(x[1]) ? 'ältere' : 'neuere'}${fall === 'd' ? 'n' : ''} Kopie von ${x[2]}`.replace(/^die/, fall === 'd' ? 'der' : 'die')],
    [`^either (${K})$`, (x) => `eine${fall === 'd' ? 'r' : ''} der beiden ${x[1]}`],
    [`^the additional (${K}) token$`, (x) => `${ARTIKEL.der.f[fall]} zusätzliche${fall === 'd' ? 'n' : ''} Token-Kopie von ${x[1]}`],
    [`^(.+?) (?:that has|with|which has) (${K}) attached(?: to (?:it|them))?$`, (x) => `${np(x[1], fall)} mit ${x[2]}`],
    [`^(${K})'s? first and second abilities$`, (x) => `${fall === 'd' ? 'der ersten und zweiten' : 'die erste und zweite'} Fähigkeit von ${x[1]}`],
    [`^(?:the |a |an )?(?:nontoken|original|real) (${K})$`, (x) => `${x[1]} (Original)`],
    [`^(?:the |a )?(?:token|copied) (${K})$`, (x) => `${x[1]} (Token)`],
    [`^(?:the |a |an |each )?(${K}) (?:creature )?token$`, (x) => `${ARTIKEL[/^an? /.test(t) ? 'ein' : 'der'].f[fall]} Token-Kopie von ${x[1]}`],
    [`^(?:the |all )?(${K}) (?:creature )?tokens$`, (x) => `${ARTIKEL.der.p[fall]} Token-Kopien von ${x[1]}`],
    [`^(?:the |a )?(?:new|newest|latest) (${K})(?: token)?$`, (x) => `${ARTIKEL.der.f[fall]} neue${fall === 'd' ? 'n' : ''} Token-Kopie von ${x[1]}`],
    [`^(?:the |a )?(?:first|previous|old|older) (${K})(?: token)?$`, (x) => `${ARTIKEL.der.f[fall]} vorherige${fall === 'd' ? 'n' : ''} Token-Kopie von ${x[1]}`],
    [`^(?:the )?(${K}) cop(y|ies)$`, (x) => (x[2] === 'y' ? `${ARTIKEL.der.f[fall]} Kopie von ${x[1]}` : `${ARTIKEL.der.p[fall]} Kopien von ${x[1]}`)],
    [`^(?:the )?(${K}) emblem$`, (x) => `${ARTIKEL.der.n[fall]} Emblem von ${x[1]}`],
    [`^another (${K})$`, (x) => `eine${fall === 'd' ? 'r' : ''} weitere${fall === 'd' ? 'n' : ''} Kopie von ${x[1]}`],
    [`^(all |both |the |any |each |a |an |that |one |(?:the )?(?:first |second |third |last |other |remaining |copied |original )?)?(${K})(?:'s?)? ((?:(?:first|second|third|fourth|last|final|other|copied) )?(?:(?:${FAEHIG}) )?(?:trigger|triggers|ability|abilities|triggered abilities|abiltiy))$`, (x) => eigene(x[1], x[3], x[2], fall)],
    [`^(?:the )?(${K})'s? (.+)$`, (x) => `${np(`the ${x[2]}`, fall)} von ${x[1]}`],
    [`^(?:the )?(first|second|third|last) (${K}) (trigger|ability)$`, (x) => eigene(x[1], x[3], x[2], fall)],
  ];
  for (const [r, tu] of mitKarte) if ((m = new RegExp(r, 'i').exec(t))) {
    const e = versuche(() => tu(m));
    if (e) return e;
  }
  if ((m = /^its (?:own )?(.+)$/.exec(t))) return np(`the ${m[1]}`, fall);
  if ((m = /^their (.+)$/.exec(t))) return np(`the ${m[1]}`, fall);
  if ((m = /^(.+?\w)(?:'s|(?<=s)') (.+)$/.exec(t)) && !/^(?:its|their)/.test(t)) {
    const e = versuche(() => `${np(`the ${m[2]}`, fall)} von ${np(m[1], 'd')}`.replace(/ von dem /, ' vom '));
    if (e) return e;
  }
  // Karte mit Zusatz oder Gruppe mit Zusatz am Ende
  for (const [r, tu] of NACH) if ((m = r.exec(t))) {
    const e = versuche(() => np(t.slice(0, m.index), fall) + tu(m));
    if (e) return e;
  }
  let rest = t;
  let artikel = null;
  let art = 'ohne';
  let vorweg = '';
  let nach = '';
  const nimm = (regex, a, b) => {
    const x = regex.exec(rest);
    if (!x) return null;
    rest = rest.slice(x[0].length);
    artikel = a;
    art = b;
    return x;
  };
  if (nimm(/^up to /i, null, 'ohne')) vorweg = 'bis zu ';
  else if (nimm(/^at least /i, null, 'ohne')) vorweg = 'mindestens ';
  else if (nimm(/^exactly /i, null, 'ohne')) vorweg = 'genau ';
  if (nimm(/^another target /i, 'ein', 'gemischt')) {
    nach = ' deiner Wahl';
    rest = `other ${rest}`;
  } else if ((m = nimm(new RegExp(`^(${Z}) (?:other )?target `, 'i'), null, 'ohne'))) {
    vorweg += `${zahl(m[1])} `;
    nach = ' deiner Wahl';
  } else if (nimm(/^target /i, 'ein', 'gemischt')) nach = ' deiner Wahl';
  else if (nimm(/^another /i, 'ein', 'gemischt')) rest = `other ${rest}`;
  else if (nimm(/^an? /i, 'ein', 'gemischt') || nimm(/^one /i, 'ein', 'gemischt'));
  else if (nimm(/^(?:one of|any number of|any amount of) (?:the )?/i, null, 'ohne')) vorweg += /^one/i.test(t) ? `${fall === 'd' ? 'einer' : 'eine'} der ` : 'beliebig viele ';
  else if (nimm(/^all (?:of )?(?:the )?(?:other )?/i, null, 'bestimmt')) {
    vorweg += fall === 'd' ? 'allen ' : 'alle ';
    if (/^all (?:of )?(?:the )?other /i.test(t)) rest = `other ${rest}`;
  } else if (nimm(/^(?:each|every) /i, 'jeder', 'bestimmt') || nimm(/^(?:that|this|those|these) (?!many )/i, 'dieser', 'bestimmt') || nimm(/^any /i, 'ein', 'gemischt') || nimm(/^(?:your|you) /i, 'dein', 'gemischt') || nimm(/^no /i, 'kein', 'gemischt'));
  else if (nimm(/^both (?:of )?(?:the )?/i, null, 'bestimmt')) vorweg += fall === 'd' ? 'beiden ' : 'beide ';
  else if ((m = nimm(new RegExp(`^the (?=(?:${Z}) )`, 'i'), 'der', 'bestimmt')));
  else if (nimm(/^the /i, 'der', 'bestimmt'));
  else if (nimm(/^(?:that many|an equal number of) /i, null, 'ohne')) vorweg += 'so viele ';
  else if ((m = nimm(/^(many|enough|several) /i, null, 'ohne'))) vorweg += { many: fall === 'd' ? 'den meisten ' : 'die meisten ', enough: 'genug ', several: fall === 'd' ? 'einigen ' : 'einige ' }[m[1].toLowerCase()];
  let anzahl = '';
  if ((m = new RegExp(`^(${Z}) `, 'i').exec(rest)) && !/^one /i.test(rest)) {
    anzahl = `${zahl(m[1])} `;
    rest = rest.slice(m[0].length);
  }
  const k = kern(rest, fall);
  let a = '';
  if (artikel === 'ein' && k.g === 'p') artikel = null;
  if (artikel) a = `${ARTIKEL[artikel][k.g][fall]} `;
  const e = endung(artikel ? art : vorweg.startsWith('alle') || vorweg.startsWith('beide') ? 'bestimmt' : 'ohne', k.g, fall);
  return vorweg + a + anzahl + k.adj.map((x) => (/ /.test(x) ? `${x}${e}` : `${x}${e}`)).map((x) => `${x} `).join('') + k.wort + nach;
}

/** „the second ability of X“, „all X triggers“: Fähigkeiten und Trigger einer Karte */
function eigene(menge, was, karte, fall) {
  const w = was.replace('abiltiy', 'ability').replace('triggered abilities', 'triggers');
  const vor = (menge ?? '').trim().toLowerCase();
  const det = /^(all|both|any|each|that)$/.test(vor) ? vor : /^(a|an|one)$/.test(vor) ? 'a' : `the${/^(the )?(first|second|third|last|other|remaining|copied|original)$/.test(vor) ? ` ${vor.replace('the ', '')}` : ''}`;
  return `${np(`${det} ${w}`, fall)} von ${karte}`;
}

// ---------- Orte, Kosten, Marken ----------

const VON = {
  'your graveyard': 'aus deinem Friedhof', 'the graveyard': 'aus dem Friedhof', exile: 'aus dem Exil', 'your hand': 'aus der Hand', hand: 'aus der Hand', 'the battlefield': 'aus dem Spiel', 'the command zone': 'aus der Command Zone', 'your library': 'aus deiner Bibliothek', 'the top of your library': 'oben von deiner Bibliothek', 'the stack': 'vom Stapel',
  'either your hand or your graveyard': 'aus der Hand oder dem Friedhof', 'your hand or graveyard': 'aus der Hand oder dem Friedhof', 'anywhere': 'von überall', "an opponent's graveyard": 'aus dem Friedhof eines Gegners', 'a graveyard': 'aus einem Friedhof', 'any graveyard': 'aus einem beliebigen Friedhof', 'outside the game': 'von außerhalb des Spiels',
};
const von = (t) => (t === undefined ? '' : `${VON[t.trim()] ?? nein()} `);
const NACHORT = {
  'the battlefield untapped': 'ungetappt ins Spiel', 'the battlefield face down': 'verdeckt ins Spiel', "their owner's library": 'in die Bibliothek des Besitzers', 'the bottom of their library': 'unter die Bibliothek',
  'the battlefield': 'ins Spiel', 'the battlefield tapped': 'getappt ins Spiel', 'the battlefield under your control': 'unter deiner Kontrolle ins Spiel', 'the battlefield tapped and attacking': 'getappt und angreifend ins Spiel', 'your hand': 'auf die Hand', "its owner's hand": 'auf die Hand des Besitzers', "their owner's hand": 'auf die Hand der Besitzer', "their owners' hands": 'auf die Hände der Besitzer',
  'your graveyard': 'in deinen Friedhof', 'the graveyard': 'in den Friedhof', exile: 'ins Exil', 'the top of your library': 'oben auf deine Bibliothek', 'top of your library': 'oben auf deine Bibliothek', 'the bottom of your library': 'unter deine Bibliothek', 'the command zone': 'in die Command Zone', 'your library': 'in deine Bibliothek', 'the stack': 'auf den Stapel',
};
const nach = (t) => {
  const m = /^the battlefield attached to (.+)$/.exec(t.trim());
  return m ? `an ${np(m[1], 'a')} angelegt ins Spiel` : NACHORT[t.trim()] ?? nein();
};

const mana = (t) => {
  let m;
  const x = t.trim();
  if ((m = /^(?:an amount of|any amount of) (.+)$/.exec(x)) && !/mana|equal/.test(x)) return `beliebig viel ${mana(m[1])}`;
  if ((m = /^at most (.+)$/.exec(x))) return `höchstens ${mana(m[1])}`;
  if ((m = /^(at least )?enough mana to (?:cast|activate) (.+)$/.exec(x))) return `${m[1] ? 'mindestens ' : ''}genug Mana für ${np(m[2], 'a')}`;
  if (new RegExp(`^${M}$`).test(x)) return x;
  if ((m = new RegExp(`^(${M}) or (${M})$`).exec(x))) return `${m[1]} oder ${m[2]}`;
  if ((m = /^at least (.+)$/.exec(x))) return `mindestens ${mana(m[1])}`;
  if ((m = /^up to (.+)$/.exec(x))) return `bis zu ${mana(m[1])}`;
  if ((m = new RegExp(`^an additional (.+)$`).exec(x))) return `zusätzlich ${mana(m[1])}`;
  if ((m = new RegExp(`^(${Z}) (${M})$`, 'i').exec(x))) return `${zahl(m[1])}-mal ${m[2]}`.replace(/^eine-mal/, 'einmal').replace(/^(\d+|X)-mal/, '$1×');
  if ((m = new RegExp(`^(${Z}|that much|infinite|enough|an amount of|any amount of) (?:additional )?(colorless |red |blue |green |black |white |colored )?mana(?: of any (?:one )?(color|type)| in any combination of colors| of any combination of colors)?$`, 'i').exec(x))) {
    const wie = { 'that much': 'so viel', infinite: 'unendlich viel', enough: 'genug', 'an amount of': '', 'any amount of': 'beliebig viel' }[m[1].toLowerCase()] ?? (m[1].toLowerCase() === 'one' ? 'ein' : zahl(m[1]));
    const farbe = m[2] ? (m[2].trim() === 'colored' ? 'farbiges ' : `${ADJ[m[2].trim()]}es `) : '';
    return `${wie} ${farbe}Mana${/any (?:one )?color/.test(x) ? ' einer beliebigen Farbe' : /any type/.test(x) ? ' eines beliebigen Typs' : /combination/.test(x) ? ' in beliebigen Farben' : ''}`.trim();
  }
  if ((m = new RegExp(`^an amount of (.+?) equal to (.+)$`).exec(x))) return `${mana(m[1])} in Höhe von ${menge(m[2])}`;
  if ((m = new RegExp(`^(.+) for each (.+)$`).exec(x))) return `${mana(m[1])} für ${np(`each ${m[2]}`, 'a')}`;
  return nein();
};
const menge = (t) => {
  let m;
  if ((m = /^the number of (.+)$/.exec(t))) return `der Zahl ${np(`the ${m[1]}`, 'd').replace(/^den /, 'der ')}`.replace('der Zahl der', 'der Zahl von').replace(/^(der Zahl von) /, '$1 ');
  if ((m = /^(?:its|(.+?)'s?) (power|toughness|mana value)$/.exec(t))) return `${{ power: 'der Stärke', toughness: 'der Widerstandskraft', 'mana value': 'des Manabetrags' }[m[2]]}${m[1] ? ` von ${np(m[1], 'd')}` : ''}`;
  return nein();
};
const leben = (t) => {
  const x = t.trim();
  if (x === 'that much') return 'so viele Lebenspunkte';
  if (x === 'any amount of') return 'beliebig viele Lebenspunkte';
  if (new RegExp(`^${Z}$`, 'i').test(x)) return x === '1' || x === 'one' ? '1 Lebenspunkt' : `${zahl(x)} Lebenspunkte`;
  return nein();
};
const schaden = (t) => (t.trim() === 'that much' ? 'so viel Schaden' : new RegExp(`^${Z}$`, 'i').test(t.trim()) ? `${zahl(t.trim()).replace(/^eine$/, '1')} Schaden` : nein());
const karten = (t) => {
  let m;
  const x = t.trim();
  if (/^(a|one) card$/.test(x)) return 'eine Karte';
  if ((m = new RegExp(`^(up to )?(${Z}|that many) (?:additional )?cards$`, 'i').exec(x))) return `${m[1] ? 'bis zu ' : ''}${m[2] === 'that many' ? 'so viele' : zahl(m[2])} Karten`;
  if (x === 'an additional card') return 'eine weitere Karte';
  return nein();
};

/** Kosten hinter „by …“: mehrere, mit „and“ und Kommas verbunden */
function kosten(t) {
  let m;
  const x = t.trim();
  if (/^tapping (?:it|itself|them)$/.test(x)) return 'tappen';
  if (/^untapping (?:it|itself)$/.test(x)) return 'enttappen';
  if (/^sacrificing (?:it|itself|them)$/.test(x)) return 'opfern';
  if (/^exiling (?:it|itself)$/.test(x)) return 'ins Exil schicken';
  if (/^tapping and sacrificing (?:it|them)$/.test(x)) return 'tappen und opfern';
  if (/^paying (?:its|their) mana costs?$/.test(x)) return 'Manakosten bezahlen';
  if ((m = /^(.+?),? and (.+)$/.exec(x))) {
    const e = versuche(() => `${kosten(m[1])}, ${kosten(/^\w+ing /.test(m[2]) ? m[2] : `${m[1].split(' ')[0]} ${m[2]}`)}`);
    if (e) return e;
  }
  if ((m = /^(.+?), (.+)$/.exec(x))) return `${kosten(m[1])}, ${kosten(m[2])}`;
  return vp(x);
}

// ---------- Tätigkeiten: Grundform → „… Verb“ ----------

const ING = { adding: 'add', untapping: 'untap', tapping: 'tap', putting: 'put', getting: 'get', cutting: 'cut', winning: 'win', copying: 'copy', paying: 'pay', dealing: 'deal', drawing: 'draw', returning: 'return', targeting: 'target', triggering: 'trigger', looting: 'loot', scrying: 'scry', surveilling: 'surveil', milling: 'mill', casting: 'cast', attaching: 'attach', searching: 'search', destroying: 'destroy', discarding: 'discard', gaining: 'gain', choosing: 'choose', creating: 'create', sacrificing: 'sacrifice', exiling: 'exile', removing: 'remove', losing: 'lose', giving: 'give', causing: 'cause', taking: 'take', blinking: 'blink', airbending: 'airbend', allowing: 'allow', making: 'make', revealing: 'reveal', playing: 'play', resolving: 'resolve', activating: 'activate', shuffling: 'shuffle', proliferating: 'proliferate', doubling: 'double', counting: 'count', countering: 'counter', bouncing: 'bounce', attacking: 'attack', moving: 'move', flipping: 'flip', transforming: 'transform', equipping: 'equip', letting: 'let', naming: 'name', declining: 'decline', phasing: 'phase', skipping: 'skip', killing: 'kill', populating: 'populate', investigating: 'investigate', reducing: 'reduce', having: 'have', turning: 'turn', swapping: 'swap', doing: 'do', fighting: 'fight', looking: 'look', repairing: 'repair', venturing: 'venture', becoming: 'become', animating: 'animate', using: 'use', connecting: 'connect', conniving: 'connive', enchanting: 'enchant', regenerating: 'regenerate', earthbending: 'earthbend' };
const zumGrund = (t) => t.replace(/^(then |also |instead )?(\w+ing)\b/, (g, a, w) => `${a ?? ''}${ING[w] ?? nein()}`);

const NAMEN_VERB = `(.+?)`;
const TAX = '(?:and|plus) command(?:er)? tax(?:,? (?:if applicable|if needed|if necessary))?';
const VERBEN = [
  [`cast (.+?) either from your hand or from the command zone by paying (${M}) ${TAX}`, (m) => `${np(m[1], 'a')} für ${m[2]} aus der Hand oder der Command Zone wirken (dort plus Commander Tax)`],
  [`cast (.+?)(?: from (.+?))? by paying (${M}) ${TAX}`, (m) => `${np(m[1], 'a')} ${von(m[2])}für ${m[3]} plus Commander Tax wirken`],
  [`cast (.+?)(?: from (.+?))? by paying its mana cost ${TAX}`, (m) => `${np(m[1], 'a')} ${von(m[2])}wirken (plus Commander Tax)`],
  [`cast (.+?)(?: from (.+?))? (?:for|by paying) (?:its mana cost|(${M}|at (?:least|most) ${M}))`, (m) => `${np(m[1], 'a')} ${von(m[2])}${m[3] ? `für ${mana(m[3])} ` : ''}wirken`],
  [`activate (.+?) (twice|(?:${Z}|that many|any number of) times)(?: by (.+))?`, (m) => `${np(m[1], 'a')} ${mal(m[2])} aktivieren${m[3] ? ` (${kosten(m[3])})` : ''}`],
  [`add (${M}) that can only be spent to activate abilities`, (m) => `${m[1]} erzeugen (nur für aktivierte Fähigkeiten)`],
  [`choose not to pay the cost and sacrifice it instead`, () => 'die Kosten nicht bezahlen und sie stattdessen opfern'],
  [`tap and sacrific(?:e|ing) (.+)`, (m) => `${np(m[1], 'a')} tappen und opfern`],
  [`fight (.+)`, (m) => `gegen ${np(m[1], 'a')} kämpfen`],
  [`animate (.+?) (?:using|with) (.+)`, (m) => `${np(m[1], 'a')} mit ${np(m[2], 'd')} animieren`],
  [`copy (.+?) targeting (.+)`, (m) => `${np(m[1], 'a')} kopieren (Ziel: ${np(m[2], 'n')})`],
  [`put (.+?) into (?:your|the|its owner's) graveyard due to the legend rule`, (m) => `${np(m[1], 'a')} wegen der Legendenregel in den Friedhof legen`],
  [`gain any amount of life`, () => 'beliebig viele Lebenspunkte dazubekommen'],
  [`gain life equal to the life lost this way`, () => 'ebenso viele Lebenspunkte dazubekommen'],
  [`venture into (?:the dungeon|Lost Mine of Phandelver)`, () => 'das Verlies erkunden'],
  [`lose half (?:your|the) life(?: total)?,? rounded (up|down)`, (m) => `die Hälfte deiner Lebenspunkte verlieren (${m[1] === 'up' ? 'auf' : 'ab'}gerundet)`],
  [`draw your (?:entire |whole )?library`, () => 'deine ganze Bibliothek ziehen'],
  [`(?:move|proceed|go) to (?:your|the) (.+)`, (m) => `in ${{ 'combat step': 'deine Kampfphase', combat: 'deine Kampfphase', 'combat phase': 'deine Kampfphase', 'additional combat step': 'die zusätzliche Kampfphase', 'additional combat phase': 'die zusätzliche Kampfphase', 'next combat phase': 'die nächste Kampfphase', 'second main phase': 'deine zweite Hauptphase', 'post-combat main phase': 'deine zweite Hauptphase', 'postcombat main phase': 'deine zweite Hauptphase', 'end step': 'dein Endsegment' }[m[1].toLowerCase()] ?? nein()} wechseln`],
  [`phase out (.+)`, (m) => `${np(m[1], 'a')} ausphasen lassen`],
  [`(?:choose to )?return nothing(?: to the battlefield)?`, () => 'nichts zurückbringen'],
  [`(?:pay|pay the cost)`, () => 'bezahlen'], [`do nothing`, () => 'nichts tun'], [`pass the turn`, () => 'den Zug beenden'],
  [`use (.+?) again`, (m) => `${np(m[1], 'a')} erneut verwenden`], [`use it to activate (.+)`, (m) => `damit ${np(m[1], 'a')} aktivieren`],
  [`optionally (.+)`, (m) => `wenn du willst ${vp(m[1])}`],
  [`turn (.+?) face[- ]up`, (m) => `${np(m[1], 'a')} aufdecken`],
  [`swap your life total with (?:an|target) opponent's(?: life total)?`, () => 'deinen Lebenspunktestand mit dem eines Gegners tauschen'],
  [`give you protection from everything until your next turn`, () => 'du hast bis zu deinem nächsten Zug Schutz vor allem'],
  [`give (.+?) ((?:an?|${Z}) .*counters?)`, (m) => `${np(m[1], 'd')} ${np(m[2], 'a')} geben`],
  [`draw (${K}) (?:from the top of your library|during your (?:next )?draw step)`, (m) => `${m[1]} ziehen`],
  [`(draw|mill) cards equal to (.+)`, (m) => `Karten in Höhe ${menge(m[2])} ${m[1] === 'draw' ? 'ziehen' : 'millen'}`],
  [`create (?:a number of|X|that many) (.+?) equal to the number of (.+?) you control`, (m) => `so viele ${np(m[1], 'a')} erzeugen, wie du ${np(m[2], 'a')} kontrollierst`],
  [`create (?:a number of) (.+?) equal to (.+)`, (m) => `${np(m[1], 'a')} in Höhe ${menge(m[2])} erzeugen`],
  [`create (.+? cop(?:y|ies) of .+?) that(?:'s| is| are) (?:an? )?((?:\\d+/\\d+ )?(?:[a-z]+ )?[A-Z]\\w+)(?: in addition to its other types)?`, (m) => `${np(m[1], 'a')} erzeugen (${m[2]})`],
  [`(?:deal|dealing) damage to (.+)`, (m) => `${np(m[1], 'd')} Schaden zufügen`],
  [`deal (?:an amount of )?damage to (.+?) equal to (.+)`, (m) => `${np(m[1], 'd')} Schaden in Höhe ${menge(m[2])} zufügen`],
  [`deal (?:an amount of )?damage equal to (.+?) to (.+)`, (m) => `${np(m[2], 'd')} Schaden in Höhe ${menge(m[1])} zufügen`],
  // Wirken, spielen, aktivieren
  [`cast ${NAMEN_VERB}(?: from (.+?))? by paying (?:its|their) mana costs?`, (m) => `${np(m[1], 'a')} ${von(m[2])}wirken`],
  [`cast ${NAMEN_VERB}(?: from (.+?))? without paying (?:its|their) mana costs?`, (m) => `${np(m[1], 'a')} ${von(m[2])}ohne Manakosten wirken`],
  [`cast ${NAMEN_VERB}(?: from (.+?))? for free`, (m) => `${np(m[1], 'a')} ${von(m[2])}kostenlos wirken`],
  [`cast ${NAMEN_VERB} either from your hand or from the command zone by paying (${M}) and commander tax`, (m) => `${np(m[1], 'a')} für ${m[2]} aus der Hand oder der Command Zone wirken (dazu Commander Tax)`],
  [`cast ${NAMEN_VERB}(?: from (.+?))? by paying (${M}) (?:and|plus) commander tax`, (m) => `${np(m[1], 'a')} ${von(m[2])}für ${m[3]} plus Commander Tax wirken`],
  [`cast ${NAMEN_VERB} (?:for its|using its|with|with its) (\\w+)(?: cost)?(?: from (.+?))? by paying (${M})`, (m) => `${np(m[1], 'a')} ${von(m[3])}mit ${gross(m[2])} für ${m[4]} wirken`],
  [`cast ${NAMEN_VERB}(?: from (.+?))? by paying (${M})`, (m) => `${np(m[1], 'a')} ${von(m[2])}für ${m[3]} wirken`],
  [`cast ${NAMEN_VERB}(?: from (.+?))? by (.+)`, (m) => `${np(m[1], 'a')} ${von(m[2])}wirken (${kosten(m[3])})`],
  [`cast ${NAMEN_VERB} with (kicker|buyback|overload|flashback|evoke|bestow|escape|cleave)`, (m) => `${np(m[1], 'a')} mit ${gross(m[2])} wirken`],
  [`cast ${NAMEN_VERB} using (.+)`, (m) => `${np(m[1], 'a')} mit ${np(m[2], 'd')} wirken`],
  [`cast ${NAMEN_VERB}(?: from (.+?))?`, (m) => `${np(m[1], 'a')} ${von(m[2])}wirken`],
  [`play ${NAMEN_VERB}(?: (?:either )?from (?:your hand or (?:from )?your graveyard))`, (m) => `${np(m[1], 'a')} aus der Hand oder dem Friedhof spielen`],
  [`play an additional land`, () => 'ein zusätzliches Land spielen'],
  [`play ${NAMEN_VERB}(?: from (.+?))?`, (m) => `${np(m[1], 'a')} ${von(m[2])}spielen`],
  [`activate ${NAMEN_VERB} by tapping (?:it|them)`, (m) => (/abilit|abilt/.test(m[1]) ? `${np(m[1], 'a')} aktivieren (tappen)` : `${np(m[1], 'a')} tappen`)],
  [`activate ${NAMEN_VERB} by tapping and sacrificing (?:it|them)`, (m) => `${np(m[1], 'a')} tappen und opfern`],
  [`activate ${NAMEN_VERB} (?:using|with|via) (.+?)(?:'s ability|'s granted ability)? by (.+)`, (m) => `${np(m[1], 'a')} mit ${np(m[2], 'd')} aktivieren (${kosten(m[3])})`],
  [`activate ${NAMEN_VERB} by paying (${M})`, (m) => `${np(m[1], 'a')} für ${m[2]} aktivieren`],
  [`activate ${NAMEN_VERB} by paying (${M})(?:,| and|, and) (.+)`, (m) => `${np(m[1], 'a')} für ${m[2]} aktivieren (${kosten(m[3])})`],
  [`activate ${NAMEN_VERB} by (.+)`, (m) => `${np(m[1], 'a')} aktivieren (${kosten(m[2])})`],
  [`activate ${NAMEN_VERB}`, (m) => `${np(m[1], 'a')} aktivieren`],
  [`resolve any additional effects of (${K})'s ETB`, (m) => `weitere ETB-Effekte von ${m[1]} verrechnen`],
  [`resolve ${NAMEN_VERB}`, (m) => `${np(m[1], 'a')} verrechnen`],
  [`equip ${NAMEN_VERB} to (.+?)(?: by paying (${M}))?`, (m) => `${np(m[1], 'a')} ${m[3] ? `für ${m[3]} ` : ''}an ${np(m[2], 'a')} anlegen`],
  [`pay (?:the )?(${M})`, (m) => `${m[1]} bezahlen`],
  [`pay (${Z}) life`, (m) => `${leben(m[1])} bezahlen`],
  [`pay life`, () => 'Lebenspunkte bezahlen'],
  [`pay (${M}) to (.+)`, (m) => `${m[1]} bezahlen, dann ${vp(m[2])}`],
  [`not pay(?: the cost)?`, () => 'nicht bezahlen'],
  // Mana und Tappen
  [`(?:add|get) (${M}|(?:at least|up to|an additional|an amount of) .+|.*\\bmana\\b.*|${Z} ${M})`, (m) => `${mana(m[1])} erzeugen`],
  [`tap ${NAMEN_VERB} for (${M})`, (m) => `${np(m[1], 'a')} für ${m[2]} tappen`],
  [`tap ${NAMEN_VERB}`, (m) => `${np(m[1], 'a')} tappen`],
  [`untap ${NAMEN_VERB}`, (m) => `${np(m[1], 'a')} enttappen`],
  // Zonenwechsel
  [`blink ${NAMEN_VERB}`, (m) => `${np(m[1], 'a')} blinken`],
  [`airbend ${NAMEN_VERB}`, (m) => `${np(m[1], 'a')} mit Airbend ins Exil schicken`],
  [`return ${NAMEN_VERB}(?: from (.+?))? to the battlefield(?: from (.+?))? with (.+?)(?: on (?:it|them))?`, (m) => `${np(m[1], 'a')} ${von(m[2] ?? m[3])}mit ${np(m[4], 'd')} ins Spiel zurückbringen`],
  [`return ${NAMEN_VERB}(?: from (.+?))? to the battlefield(?: from (.+?))? without an? (.+?)(?: on (?:it|them))?`, (m) => `${np(m[1], 'a')} ${von(m[2] ?? m[3])}ohne ${np(m[4], 'a')} ins Spiel zurückbringen`],
  [`return ${NAMEN_VERB} from the battlefield to (?:your|its owner's|their owner's|their owners') hands?`, (m) => `${np(m[1], 'a')} auf die Hand zurücknehmen`],
  [`return ${NAMEN_VERB}(?: from (.+?))? to (?:your|its owner's|their owner's|their owners') hands?(?: from (.+?))?`, (m) => `${np(m[1], 'a')} ${von(m[2] ?? m[3])}auf die Hand zurücknehmen`],
  [`return ${NAMEN_VERB}(?: from (.+?))? (?:to|onto) (the battlefield.*?|the top of your library|the command zone)(?: from (.+?))?`, (m) => `${np(m[1], 'a')} ${von(m[2] ?? m[4])}${nach(m[3])} zurückbringen`],
  [`bounce ${NAMEN_VERB}`, (m) => `${np(m[1], 'a')} auf die Hand zurücknehmen`],
  [`put (.+? counters?) (?:on|onto) (.+)`, (m) => `${np(m[1], 'a')} auf ${np(m[2], 'a')} legen`],
  [`put nothing onto the battlefield`, () => 'nichts ins Spiel bringen'],
  [`put ${NAMEN_VERB}(?: from (.+?))? (?:onto|on|into|in|to) ((?:the )?top of your library|the bottom of your library|the battlefield.*?|your hand|your graveyard|the graveyard|exile|the command zone|your library)(?: from (.+?))?( tapped| tapped and attacking)?`, (m) => {
    const ort = nach(m[3] + (m[5] ?? ''));
    return `${np(m[1], 'a')} ${von(m[2] ?? m[4])}${ort} ${/Spiel$/.test(ort) ? 'bringen' : /Hand$/.test(ort) ? 'nehmen' : 'legen'}`;
  }],
  [`remove (.+? counters?) (?:from|on) (.+)`, (m) => `${np(m[1], 'a')} von ${np(m[2], 'd')} entfernen`],
  [`exile ${NAMEN_VERB} until (.+?) leaves the battlefield`, (m) => `${np(m[1], 'a')} ins Exil schicken, bis ${np(m[2], 'n')} das Spiel verlässt`],
  [`exile the top (?:(${Z}) )?cards? of (your|their|each player's|each opponent's) library`, (m) => `${m[1] ? `die obersten ${zahl(m[1])} Karten` : 'die oberste Karte'} ${{ your: 'deiner Bibliothek', their: 'der Bibliothek', "each player's": 'jeder Bibliothek', "each opponent's": 'der Bibliothek jedes Gegners' }[m[2]]} ins Exil schicken`],
  [`exile your library`, () => 'deine Bibliothek ins Exil schicken'],
  [`exile ${NAMEN_VERB}(?: from (.+?))?(?: with (?:it|.+? counters? on it))?`, (m) => `${np(m[1], 'a')} ${von(m[2])}ins Exil schicken`],
  [`sacrifice ${NAMEN_VERB}`, (m) => `${np(m[1], 'a')} opfern`],
  [`destroy ${NAMEN_VERB}`, (m) => `${np(m[1], 'a')} zerstören`],
  [`counter ${NAMEN_VERB}`, (m) => `${np(m[1], 'a')} neutralisieren`],
  [`regenerate ${NAMEN_VERB}`, (m) => `${np(m[1], 'a')} regenerieren`],
  // Tokens und Kopien
  [`create (.+?) for each (.+)`, (m) => `für ${np(`each ${m[2]}`, 'a')} ${np(m[1], 'a')} erzeugen`],
  [`create ((?:a|an|${Z}|that many|a number of) (?:tapped )?token cop(?:y|ies) of .+?) that(?:'s| is| are) (?:also )?an? (.+)`, (m) => `${np(m[1], 'a')} erzeugen (${m[2].replace(/ in addition to its other types$/, '')})`],
  [`create ${NAMEN_VERB}`, (m) => `${np(m[1], 'a')} erzeugen`],
  [`copy ${NAMEN_VERB} (twice|${Z} times)`, (m) => `${np(m[1], 'a')} ${mal(m[2])} kopieren`],
  [`copy ${NAMEN_VERB}`, (m) => `${np(m[1], 'a')} kopieren`],
  [`populate`, () => 'bevölkern'], [`proliferate`, () => 'wuchern'], [`investigate`, () => 'nachforschen'], [`connive`, () => 'Connive ausführen'],
  // Karten
  [`draw (.+? cards?|a card|cards) and put (.+)`, (m) => `${m[1] === 'cards' ? 'Karten' : karten(m[1])} ziehen und ${vp(`put ${m[2]}`)}`],
  [`draw and (?:then )?discard a card`, () => 'eine Karte ziehen und eine abwerfen'],
  [`draw (.+?) and (.+)`, (m) => `${karten(m[1])} ziehen und ${vp(m[2])}`],
  [`draw (${K}) from your library`, (m) => `${m[1]} aus deiner Bibliothek ziehen`],
  [`draw your (?:entire )?library`, () => 'deine ganze Bibliothek ziehen'],
  [`draw (.+? for each .+)`, (m) => { const x = /^(.+?) for each (.+)$/.exec(m[1]); return `für ${np(`each ${x[2]}`, 'a')} ${karten(x[1])} ziehen`; }],
  [`draw (${K})`, (m) => `${m[1]} ziehen`],
  [`draw (.+)`, (m) => `${m[1] === 'cards' ? 'Karten' : karten(m[1])} ziehen`],
  [`discard your hand`, () => 'deine Hand abwerfen'],
  [`discard ${NAMEN_VERB}(?: from your hand)?`, (m) => `${/cards?$/.test(m[1]) ? versuche(() => karten(m[1])) ?? np(m[1], 'a') : np(m[1], 'a')} abwerfen`],
  [`loot`, () => 'eine Karte ziehen und eine abwerfen'],
  [`mill your library`, () => 'deine ganze Bibliothek millen'],
  [`mill (.+)`, (m) => `${versuche(() => karten(m[1])) ?? karten(`${m[1]} cards`)} millen`],
  [`scry (${Z})`, (m) => `Hellsicht ${m[1]} anwenden`], [`surveil (${Z})`, (m) => `Überwachen ${m[1]} anwenden`],
  [`search your library for (.+)`, (m) => `${np(m[1], 'a')} in deiner Bibliothek suchen`],
  [`shuffle(?: your library)?`, () => 'deine Bibliothek mischen'],
  [`shuffle ${NAMEN_VERB}(?: from (.+?))? into your library`, (m) => `${np(m[1], 'a')} ${von(m[2])}in deine Bibliothek mischen`],
  [`reveal ${NAMEN_VERB}(?: from (.+?))?`, (m) => `${np(m[1], 'a')} ${von(m[2])}vorzeigen`],
  [`look at the top (${Z}) cards of your library`, (m) => `die obersten ${zahl(m[1])} Karten deiner Bibliothek ansehen`],
  [`look at the top card of your library`, () => 'die oberste Karte deiner Bibliothek ansehen'],
  [`fetch ${NAMEN_VERB} using (.+)`, (m) => `${np(m[1], 'a')} mit ${np(m[2], 'd')} suchen`],
  // Leben, Schaden, Kampf
  [`gain (${Z}|that much) life`, (m) => `${leben(m[1])} dazubekommen`], [`gain life`, () => 'Lebenspunkte dazubekommen'],
  [`gain (?:life|an amount of life) equal to (.+)`, (m) => `Lebenspunkte in Höhe ${menge(m[1])} dazubekommen`],
  [`gain (${Z}|that much) life and (.+? (?:to )?lose .+)`, (m) => `${leben(m[1])} dazubekommen, ${folge(m[2])}`],
  [`lose (${Z}|that much) life`, (m) => `${leben(m[1])} verlieren`],
  [`gain control of (.+)`, (m) => `Kontrolle über ${np(m[1], 'a')} übernehmen`],
  [`gain infinite life`, () => 'unendlich viele Lebenspunkte dazubekommen'],
  [`deal (${Z}|that much) damage to (.+)`, (m) => `${np(m[2], 'd')} ${schaden(m[1])} zufügen`],
  [`deal combat damage to (.+?)(?: (?:using|with) (.+))?`, (m) => `${np(m[1], 'd')} ${m[2] ? `mit ${np(m[2], 'd')} ` : ''}Kampfschaden zufügen`],
  [`deal combat damage(?: (?:using|with) (.+))?`, (m) => `${m[1] ? `mit ${np(m[1], 'd')} ` : ''}Kampfschaden zufügen`],
  [`deal (?:infinite )?damage to (.+)`, (m) => `${np(m[1], 'd')} Schaden zufügen`],
  [`attack(?: (.+?))? with (.+)`, (m) => `mit ${np(m[2], 'd')} ${m[1] ? `${np(m[1], 'a')} ` : ''}angreifen`],
  [`declare ${NAMEN_VERB} as (?:an attacker|attackers)`, (m) => `mit ${np(m[1], 'd')} angreifen`],
  [`win the game`, () => 'das Spiel gewinnen'], [`lose the game`, () => 'das Spiel verlieren'],
  [`(?:take|get) (?:an extra turn|an additional turn) after this one`, () => 'nach diesem Zug einen Extrazug machen'],
  [`(?:take|get) (${Z}) extra turns after this one`, (m) => `nach diesem Zug ${zahl(m[1])} Extrazüge machen`],
  [`(?:untap (.+?) and (?:to )?)?(?:get|have|create|take) an (?:additional|extra) combat(?: phase)?( and main phase| phase followed by an additional main phase|, followed by an additional main phase)?(?: (?:after|this) (?:this one|phase|turn|this phase))?`, (m) => `${m[1] ? `${np(m[1], 'a')} enttappen und ` : ''}eine zusätzliche Kampfphase${m[2] ? ' und Hauptphase' : ''} bekommen`],
  [`move to (?:your |the )?(.+)`, (m) => ({ 'next turn': 'in deinen nächsten Zug gehen', 'postcombat main phase': 'in die zweite Hauptphase gehen', 'second main phase': 'in die zweite Hauptphase gehen', 'combat': 'in die Kampfphase gehen', 'combat phase': 'in die Kampfphase gehen', 'end step': 'ins Endsegment gehen', 'next combat phase': 'in die nächste Kampfphase gehen', 'main phase': 'in die Hauptphase gehen', 'additional combat phase': 'in die zusätzliche Kampfphase gehen', 'next combat': 'in die nächste Kampfphase gehen', 'extra turn': 'in deinen Extrazug gehen', 'first extra turn': 'in deinen ersten Extrazug gehen', 'second extra turn': 'in deinen zweiten Extrazug gehen', 'next extra turn': 'in deinen nächsten Extrazug gehen', 'upkeep': 'in dein Versorgungssegment gehen', 'next upkeep': 'in dein nächstes Versorgungssegment gehen', 'draw step': 'in dein Ziehsegment gehen', 'declare attackers step': 'ins Angreifer-deklarieren-Segment gehen' }[m[1]] ?? nein())],
  // Wählen, geben, anlegen
  [`target ${NAMEN_VERB}`, (m) => `${np(m[1], 'a')} als Ziel wählen`],
  [`choose to (.+)`, (m) => vp(m[1])], [`choose not to put anything from your hand onto the battlefield`, () => 'nichts aus der Hand ins Spiel bringen'],
  [`choose not to (.+)`, (m) => `nicht ${vp(m[1])}`.replace(/^nicht nicht /, '')],
  [`have (?:it|the copy|(${K})) enter(?: the battlefield)? as a copy of (.+)`, (m) => `${m[1] ?? 'sie'} als Kopie von ${np(m[2], 'd')} ins Spiel bringen`],
  [`choose ${NAMEN_VERB}`, (m) => `${np(m[1], 'a')} wählen`],
  [`name (${K})`, (m) => `${m[1]} nennen`],
  [`attach (.+?) to (.+)`, (m) => `${np(m[1], 'a')} an ${np(m[2], 'a')} anlegen`],
  [`give (.+?) ([+-](?:\\d+|X)/[+-](?:\\d+|X)|${KW})(?: and (${KW}))?`, (m) => `${np(m[1], 'd')} ${KEYWORDS[m[2]] ?? m[2]}${m[3] ? ` und ${KEYWORDS[m[3]]}` : ''} geben`],
  [`double (?:its|(.+?)'s?) power`, (m) => `Stärke ${m[1] ? `von ${np(m[1], 'd')} ` : ''}verdoppeln`],
  [`trigger ${NAMEN_VERB} (twice|(?:${Z}|that many) times)`, (m) => `${np(m[1], 'a')} ${mal(m[2])} auslösen`],
  [`trigger ${NAMEN_VERB}`, (m) => `${np(m[1], 'a')} auslösen`],
  [`transform ${NAMEN_VERB}`, (m) => `${np(m[1], 'a')} transformieren`],
  [`move (.+? counters?) from (.+?) (?:on)?to (.+)`, (m) => `${np(m[1], 'a')} von ${np(m[2], 'd')} auf ${np(m[3], 'a')} verschieben`],
  [`earthbend (${Z}|${K}|itself|it)`, (m) => (/^\d|^X/.test(m[1]) ? `Earthbend ${m[1]} ausführen` : `Earthbend auf ${np(m[1], 'a')} anwenden`)],
  [`get (.+? counters?)`, (m) => `${np(m[1], 'a')} bekommen`],
  [`(?:put|cause) (.+?) to enter(?: the battlefield)?(?: under your control)?`, (m) => `${np(m[1], 'a')} ins Spiel kommen lassen`],
  // Veranlassen
  [`(?:cause|allow|let|force) (.+)`, (m) => folge(m[1])],
  [`repeat`, () => 'wiederholen'],
  [`(.+?),? (?:and then|then|and) (.+)`, (m) => `${vp(m[1])} und ${vp(m[2].replace(/^to /, ''))}`],
].map(([r, tu]) => [new RegExp(`^${r}$`, 'i'), tu]);

/** Hinter „causing“: wer was tut */
function folge(t) {
  let m;
  if ((m = /^(?:you )(?:to )?(.+)$/.exec(t))) {
    const beide = /^(.+?) and ((?:each|target|an|that|the|all) (?:opponents?|players?) (?:to )?.+)$/.exec(m[1]);
    return (beide && versuche(() => `${vp(beide[1])}, ${folge(beide[2])}`)) ?? vp(m[1]);
  }
  if ((m = /^(.+?) to earthbend (?:itself|it) as it is an? (\w+) due to (.+)$/.exec(t))) return `Earthbend auf sich selbst anwenden (durch ${np(m[3], 'a')} ist sie ein ${m[2]})`;
  if ((m = /^(.+? to .+?),? and you to gain (.+?) life$/.exec(t))) return `${folge(m[1])}, du bekommst ${leben(m[2])}`;
  if ((m = /^(.+?) to lose half (?:their|its) life(?: total)?(?:,? rounded up)?$/.exec(t))) return `${np(m[1], 'n')} verliert die Hälfte der Lebenspunkte`;
  if ((m = /^(.+?) to mill half their library(?:,? rounded (up|down))?$/.exec(t))) return `${np(m[1], 'n')} millt die halbe Bibliothek`;
  if ((m = /^(.+?) to draw a card and you to (.+)$/.exec(t))) return `${np(m[1], 'n')} zieht eine Karte, ${vp(m[2])}`;
  if ((m = /^the Ring to tempt you$/i.exec(t))) return 'der Ring verführt dich';
  if ((m = /^(.+?) to (?:enter|return to)(?: the battlefield)?(?: from exile)?(?: tapped)?$/.exec(t))) return `${np(m[1], 'a')} ins Spiel zurückbringen`;
  if ((m = /^(.+?) (?:to )?(lose|gain) (that much|\w+) life$/.exec(t))) return `${np(m[1], 'n')} ${/^all|s$/.test(m[1]) ? (m[2] === 'lose' ? 'verlieren' : 'bekommen') : m[2] === 'lose' ? 'verliert' : 'bekommt'} ${leben(m[3])}`;
  if ((m = /^(.+?) (?:to )?lose life equal to the life (?:they|that player) lost this turn$/.exec(t))) return `${np(m[1], 'n')} verliert noch einmal so viele Lebenspunkte, wie er in diesem Zug verloren hat`;
  if ((m = /^(.+?) (?:to )?lose life equal to (.+)$/.exec(t))) return `${np(m[1], 'n')} verliert Lebenspunkte in Höhe ${menge(m[2])}`;
  if ((m = /^(.+?) to lose the game$/.exec(t))) return `${np(m[1], 'n')} verliert das Spiel`;
  if ((m = /^(.+?) to trigger( .+)?$/.exec(t))) return `${np(m[1], 'n')} ${mehr(m[1]) ? 'triggern' : 'triggert'}${m[2] ? ` ${mal(m[2].trim())}` : ''}`;
  if ((m = /^(.+?) to die$/.exec(t))) return `${np(m[1], 'n')} ${mehr(m[1]) ? 'sterben' : 'stirbt'}`;
  if ((m = /^(.+?) to become (.+)$/.exec(t))) return `${np(m[1], 'n')} wird zu ${np(m[2], 'd')}`;
  if ((m = /^(.+?) to (?:gain|have) (\S+)$/.exec(t)) && KEYWORDS[m[2]]) return `${np(m[1], 'n')} bekommt ${KEYWORDS[m[2]]}`;
  if ((m = /^(.+?) to get ([+-]\S+)$/.exec(t))) return `${np(m[1], 'n')} bekommt ${m[2]}`;
  if ((m = /^(.+?) to (.+)$/.exec(t))) return `${np(m[1], 'a')} ${vp(m[2])} lassen`;
  return nein();
}

const mal = (t) => {
  let m;
  if (t === 'once') return 'einmal';
  if (t === 'twice') return 'zweimal';
  if (t === 'again') return 'erneut';
  if (/^(?:one|an) additional time$/.test(t)) return 'ein weiteres Mal';
  if (t === 'two additional times') return 'zwei weitere Male';
  if (/^(?:an arbitrarily large number of|an infinite number of|as many|infinite) times(?: as desired)?$/.test(t) || t === 'as desired') return 'beliebig oft';
  if (t === 'that many times') return 'ebenso oft';
  if (t === 'any number of times') return 'beliebig oft';
  if ((m = new RegExp(`^(at least )?(${Z}) times$`, 'i').exec(t))) return `${m[1] ? 'mindestens ' : ''}${/^\d|^X/.test(m[2]) ? `${m[2]}-mal` : `${zahl(m[2])}mal`}`;
  if ((m = /^an additional time$/.exec(t))) return 'ein weiteres Mal';
  if ((m = /^for each (.+)$/.exec(t))) return `für ${np(`each ${m[1]}`, 'a')}`;
  return nein();
};
const mehr = (t) => /\band\b/.test(t) || /^(?:they|both|all|these|those|the two)\b/i.test(t) || (/s$|s\(s\)$|e\(s\)$/.test(t) && !/(?:plains|this|'s)$/i.test(t) && !/\u0001$/.test(t));

/** Zusätze, die vor die ganze Tätigkeit rücken oder in Klammern dahinter */
const ZUSATZ = [
  [/ until end of turn$/, () => ['bis zum Ende des Zuges ', '']], [/ this turn$/, () => ['in diesem Zug ', '']], [/ instead$/, () => ['stattdessen ', '']], [/ again$/, () => ['erneut ', '']], [/ in response$/, () => ['als Antwort ', '']],
  [/ by any (?:method|means)$/, () => ['', ' (auf beliebige Art)']], [/ as a state-based action due to having (?:0|zero) toughness$/, () => ['', ' (Widerstandskraft 0)']], [/ due to having (?:0|zero) toughness$/, () => ['', ' (Widerstandskraft 0)']], [/ if (?:able|possible)$/, () => ['', ' (falls möglich)']], [/ if (?:needed|necessary)$/, () => ['', ' (falls nötig)']], [/ as a state-based action$/, () => ['', ' (zustandsbasierte Aktion)']], [/ each time$/, () => ['jedes Mal ', '']], [/ if applicable$/, () => ['', ' (falls zutreffend)']], [/ if desired$/, () => ['', ' (wenn du willst)']],
  [/ (twice|(?:at least )?\w+ times)$/, (m) => [`${mal(m[1])} `, '']], [/ any number of times$/, () => ['beliebig oft ', '']],
  [/ (?:due to|because of|thanks to|as a result of) (.+)$/, (m) => ['', ` (durch ${np(m[1], 'a')})`]],
  [/ for each (.+)$/, (m) => [`für ${np(`each ${m[1]}`, 'a')} `, '']],
  [/ using (.+)$/, (m) => [`mit ${np(m[1], 'd')} `, '']],
];
function vp(text) {
  const t = text.trim().replace(/^(?:then|also) /, '');
  const grund = /^\w+ing\b/.test(t) ? zumGrund(t) : t;
  // „due to X and Y“ gehört zusammen, sonst würde „and Y“ zur nächsten Tätigkeit.
  const wegen = / (?:due to|because of|thanks to) (.+? and .+)$/.exec(grund);
  const mitGrund = wegen && versuche(() => `${vp(grund.slice(0, wegen.index))} (durch ${np(wegen[1], 'a')})`);
  if (mitGrund) return mitGrund;
  for (const [r, tu] of VERBEN) {
    const m = r.exec(grund);
    const e = m && versuche(() => tu(m));
    if (e) return e;
  }
  for (const [r, tu] of ZUSATZ) {
    const m = r.exec(grund);
    const e = m && versuche(() => {
      const [vor, hinter] = tu(m);
      const e = vp(grund.slice(0, m.index));
      // Ein ganzer Satz („X wird zu …“) verträgt keinen Vorspann.
      return vor && / (?:wird|werden|verliert|verlieren|bekommt|bekommen|kommt|kommen) (?!lassen)/.test(` ${e} `.replace(/ \S+ $/, ' ')) ? `${e} (${vor.trim()})${hinter}` : vor + e + hinter;
    });
    if (e) return e;
  }
  return nein();
}

// ---------- Ganze Sätze mit Subjekt ----------

const EREIGNIS = [
  [/^(.+?) (?:enters?|enters? play|enters? the battlefield)(?: under your control)?( tapped| untapped)?$/, (m, v) => `${np(m[1], 'n')} ${v ? 'kommen' : 'kommt'} ${{ ' tapped': 'getappt ', ' untapped': 'ungetappt ' }[m[2]] ?? ''}ins Spiel`],
  [/^(.+?) enters?(?: the battlefield)? as a copy of (.+)$/, (m, v) => `${np(m[1], 'n')} ${v ? 'kommen' : 'kommt'} als Kopie von ${np(m[2], 'd')} ins Spiel`],
  [/^(.+?) leaves? and enters? the battlefield$/, (m, v) => `${np(m[1], 'n')} ${v ? 'verlassen das Spiel und kommen' : 'verlässt das Spiel und kommt'} zurück`],
  [/^(.+?) (?:re-?enters?|returns?(?: to)?) the battlefield$/, (m, v) => `${np(m[1], 'n')} ${v ? 'kommen' : 'kommt'} wieder ins Spiel`],
  [/^(.+?) leaves? the battlefield$/, (m, v) => `${np(m[1], 'n')} ${v ? 'verlassen' : 'verlässt'} das Spiel`],
  [/^(.+?) dies?$/, (m, v) => `${np(m[1], 'n')} ${v ? 'sterben' : 'stirbt'}`],
  [/^(.+?) (?:is|are) (?:put into your graveyard|sacrificed)$/, (m, v) => `${np(m[1], 'n')} ${v ? 'werden' : 'wird'} geopfert`],
  [/^(.+?) (?:is|are) returned(?: from (exile|your graveyard))? to the battlefield(?: from (exile|your graveyard))?$/, (m, v) => `${np(m[1], 'n')} ${v ? 'kommen' : 'kommt'} ${von(m[2] ?? m[3])}zurück ins Spiel`],
  [/^(.+?) attacks?$/, (m, v) => `${np(m[1], 'n')} ${v ? 'greifen' : 'greift'} an`],
  [/^(.+?) deals? combat damage(?: to (.+))?$/, (m, v) => `${np(m[1], 'n')} ${v ? 'fügen' : 'fügt'} ${m[2] ? `${np(m[2], 'd')} ` : ''}Kampfschaden zu`],
  [/^(.+?) (?:untaps?)$/, (m, v) => `${np(m[1], 'n')} ${v ? 'enttappen' : 'enttappt'}`],
  [/^(.+?) resolves?$/, (m, v) => `${np(m[1], 'n')} ${v ? 'werden' : 'wird'} verrechnet`],
  [/^(.+?) (?:each )?triggers?(?: ((?:twice|again|once|an additional time|for each .+|(?:at least )?\w+ times|that many times)))?$/, (m, v) => `${np(m[1], 'n')} ${v ? 'triggern' : 'triggert'}${m[2] ? ` ${mal(m[2])}` : ''}`],
  [/^you (?:can|may) (.+)$/, (m) => `du kannst ${vp(m[1])}`],
  [/^you (cast|play|draw|activate|sacrifice|create|gain|discard|have|win|lose|control|attack|untap|tap) (.+)$/, (m) => vp(`${m[1]} ${m[2]}`)],
  [/^(each|the|target|that|an) (?:defending )?(?:opponent|player)(?: targeted in step (\d+))? loses? the game(?: as a state-based action)?(?: due to (.+))?$/i, (m) => `${/^each/i.test(m[1]) ? 'jeder Gegner' : /^an$/i.test(m[1]) ? 'ein Gegner' : 'der Gegner'}${m[2] ? ` aus Schritt ${m[2]}` : ''} verliert das Spiel${m[3] ? ` (${warum(m[3])})` : ''}`],
  [/^you (?:will not|won't|don't) lose (?:the|this|that|any|unspent) mana$/i, () => 'das Mana bleibt erhalten'],
  [/^the (.+?) fizzles due to no longer having a legal target$/i, (m) => `${np(`the ${m[1]}`, 'n')} verpufft, weil das Ziel nicht mehr legal ist`],
  [/^(.+?) returns? from (exile|your graveyard) to the battlefield$/, (m, v) => `${np(m[1], 'n')} ${v ? 'kommen' : 'kommt'} ${von(m[2])}zurück ins Spiel`],
  [/^(.+?) (?:is|are) removed(?: from (?:it|them))?$/, (m, v) => `${np(m[1], 'n')} ${v ? 'werden' : 'wird'} entfernt`],
  [/^(.+?) (?:have|has) (\S+)$/, (m, v) => `${np(m[1], 'n')} ${v ? 'haben' : 'hat'} ${KEYWORDS[m[2]] ?? nein()}`],
  [/^(.+?) enters and dies$/, (m, v) => `${np(m[1], 'n')} ${v ? 'kommen' : 'kommt'} ins Spiel und ${v ? 'sterben' : 'stirbt'}`],
  [/^(.+?) gains? (\S+)$/, (m, v) => `${np(m[1], 'n')} ${v ? 'bekommen' : 'bekommt'} ${KEYWORDS[m[2]] ?? nein()}`],
  [/^(.+?) loses? (\w+|that much) life$/, (m, v) => `${np(m[1], 'n')} ${v ? 'verlieren' : 'verliert'} ${leben(m[2])}`],
  [/^this combo nets (.+)$/, (m) => `bringt die Combo ${m[1] === 'infinite mana' ? 'unendlich viel Mana' : ergebnisText(m[1]).replace(/^(?:Fast )?[UF]/, (x) => x.toLowerCase())}`],
  [/^(.+?) exiles? (.+)$/, (m) => `${np(m[1], 'n')} triggert: ${vp(`exile ${m[2]}`)}`],
  [/^(.+?) (?:is|are) (exiled|destroyed|sacrificed|copied|untapped|tapped)$/, (m, v) => `${np(m[1], 'n')} ${v ? 'werden' : 'wird'} ${{ exiled: 'ins Exil geschickt', destroyed: 'zerstört', sacrificed: 'geopfert', copied: 'kopiert', untapped: 'enttappt', tapped: 'getappt' }[m[2]]}`],
];
/** Grund, aus dem ein Gegner das Spiel verliert */
function warum(t) {
  let m;
  if (/^having (?:ten|10) or more poison counters$/.test(t)) return 'zehn oder mehr Giftmarken';
  if ((m = /^having (\w+)(?: or less| or fewer)? life$/.exec(t))) return /^(?:zero|0)$/.test(m[1]) ? 'keine Lebenspunkte mehr' : `${zahl(m[1])} oder weniger Lebenspunkte`;
  if (/^being dealt (?:21|twenty-one) or more (?:commander|combat) damage(?: by your commander)?$/.test(t)) return '21 oder mehr Kommandeurschaden';
  if (/^(?:drawing|attempting to draw|trying to draw) (?:a card )?(?:from|with) an empty library$/.test(t)) return 'zieht aus leerer Bibliothek';
  return nein();
}
/** „until …“ beim Wiederholen */
function bis(t) {
  let m;
  if ((m = /^you have (.+?)(?: or less)? life$/.exec(t))) return `bis du ${/^zero$/.test(m[1]) ? '0 Lebenspunkte' : leben(m[1])} hast`;
  if ((m = /^you have (.*mana.*)$/.exec(t))) return `bis du ${mana(m[1])} hast`;
  if ((m = /^you control no (?:other )?(.+)$/.exec(t))) return `bis du ${np(`no ${/^you control no other/.test(t) ? 'other ' : ''}${m[1]}`, 'a')} mehr kontrollierst`;
  if ((m = /^you control (.+)$/.exec(t))) return `bis du ${np(m[1], 'a')} kontrollierst`;
  if ((m = /^you have drawn (.+)$/.exec(t)) || (m = /^you draw (.+)$/.exec(t))) return `bis du ${np(m[1], 'a')} gezogen hast`;
  return nein();
}
function ereignis(t) {
  let m;
  for (const [r, tu] of EREIGNIS) if ((m = r.exec(t))) {
    const e = versuche(() => tu(m, mehr(m[1] ?? '')));
    if (e) return e;
  }
  for (const [r, tu] of ZUSATZ) if ((m = r.exec(t))) {
    const e = versuche(() => {
      const [vor, hinter] = tu(m);
      return ereignis(t.slice(0, m.index)) + (vor ? ` (${vor.trim()})` : '') + hinter;
    });
    if (e) return e;
  }
  return nein();
}

const FEST = {
  repeat: 'Wiederholen', 'repeat each turn': 'Jeden Zug wiederholen', 'repeat any number of times': 'Beliebig oft wiederholen', 'repeat each combat phase': 'In jeder Kampfphase wiederholen', 'repeat during each of your turns': 'In jedem deiner Züge wiederholen', 'repeat each of your turns': 'In jedem deiner Züge wiederholen', 'repeat on each of your turns': 'In jedem deiner Züge wiederholen', 'repeat as desired': 'So oft wiederholen, wie du willst', 'repeat every turn': 'Jeden Zug wiederholen', 'repeat each upkeep': 'In jedem Versorgungssegment wiederholen',
  'if applicable': 'falls zutreffend', 'if needed': 'falls nötig', 'if necessary': 'falls nötig', 'if possible': 'falls möglich', 'if able': 'falls möglich', 'if desired': 'wenn du willst', 'rounded up': 'aufgerundet', 'rounded down': 'abgerundet', 'rounding up each time': 'jedes Mal aufgerundet', 'as normal': 'wie üblich',
};
const ZEITEN = {
  'your end step': 'Zu Beginn deines Endsegments', 'the end step': 'Zu Beginn des Endsegments', 'the next end step': 'Zu Beginn des nächsten Endsegments', 'your next end step': 'Zu Beginn deines nächsten Endsegments', 'your upkeep': 'Zu Beginn deines Versorgungssegments', 'your next upkeep': 'Zu Beginn deines nächsten Versorgungssegments', 'each upkeep': 'Zu Beginn jedes Versorgungssegments', 'your combat phase': 'Zu Beginn deiner Kampfphase', combat: 'Zu Beginn der Kampfphase', 'your combat': 'Zu Beginn deiner Kampfphase', 'combat on your turn': 'Zu Beginn deiner Kampfphase', "each player's upkeep": 'Zu Beginn jedes Versorgungssegments',
  'your draw step': 'Zu Beginn deines Ziehsegments', 'your next turn': 'Zu Beginn deines nächsten Zuges', "each opponent's upkeep": 'Zu Beginn des Versorgungssegments jedes Gegners', "the next turn's upkeep": 'Zu Beginn des nächsten Versorgungssegments', 'your precombat main phase': 'Zu Beginn deiner ersten Hauptphase', 'each end step': 'Zu Beginn jedes Endsegments', "each opponent's end step": 'Zu Beginn des Endsegments jedes Gegners',
  'your first main phase': 'Zu Beginn deiner ersten Hauptphase', 'your turn': 'Zu Beginn deines Zuges', 'the next combat phase': 'Zu Beginn der nächsten Kampfphase', 'your second main phase': 'Zu Beginn deiner zweiten Hauptphase', 'your next combat phase': 'Zu Beginn deiner nächsten Kampfphase', 'your postcombat main phase': 'Zu Beginn deiner zweiten Hauptphase', 'each combat': 'Zu Beginn jeder Kampfphase', 'the additional combat phase': 'Zu Beginn der zusätzlichen Kampfphase',
};
const WANN = {
  'your upkeep': 'In deinem Versorgungssegment', 'your next upkeep': 'In deinem nächsten Versorgungssegment', 'your turn': 'In deinem Zug', 'your next turn': 'In deinem nächsten Zug', 'the extra turn': 'Im Extrazug', 'your extra turn': 'Im Extrazug', 'your next extra turn': 'Im nächsten Extrazug', 'the draw step of your next extra turn': 'Im Ziehsegment deines nächsten Extrazugs', 'the draw step of your next turn': 'Im Ziehsegment deines nächsten Zuges', 'combat': 'In der Kampfphase', 'your combat phase': 'In deiner Kampfphase', 'your main phase': 'In deiner Hauptphase', 'your untap step': 'In deinem Enttappsegment', 'your next untap step': 'In deinem nächsten Enttappsegment', 'your end step': 'In deinem Endsegment', "an opponent's turn": 'Im Zug eines Gegners', "each opponent's turn": 'Im Zug jedes Gegners', 'your draw step': 'In deinem Ziehsegment', 'your next draw step': 'In deinem nächsten Ziehsegment', 'each of your turns': 'In jedem deiner Züge', 'your postcombat main phase': 'In deiner zweiten Hauptphase', 'your second main phase': 'In deiner zweiten Hauptphase', 'your precombat main phase': 'In deiner ersten Hauptphase', 'your first main phase': 'In deiner ersten Hauptphase', 'the untap step': 'Im Enttappsegment', "that turn's draw step": 'Im Ziehsegment dieses Zuges', 'the additional combat phase': 'In der zusätzlichen Kampfphase', 'the end step': 'Im Endsegment', 'that turn': 'In diesem Zug', 'the next turn': 'Im nächsten Zug', 'each turn': 'In jedem Zug',
};

/** Ein Satzteil zwischen Kommas: { art: 'vorher' | 'haupt' | 'folge', text } */
function teil(t) {
  const k = t.toLowerCase();
  let m;
  if (FEST[k]) return { art: 'haupt', text: FEST[k] };
  if ((m = /^repeat (?:from )?(?:steps? )(\d+)$/i.exec(t))) return { art: 'haupt', text: /from/i.test(t) ? `Ab Schritt ${m[1]} wiederholen` : `Schritt ${m[1]} wiederholen` };
  if ((m = /^repeat (?:steps? )(\d+)(?: through | to |-| and | – )(\d+)(?: (any number of times|each turn|as many times as desired))?$/i.exec(t))) return { art: 'haupt', text: `Schritte ${m[1]}${/ and /.test(t) ? ' und ' : ' bis '}${m[2]} ${{ 'any number of times': 'beliebig oft ', 'each turn': 'jeden Zug ' }[m[3]] ?? (m[3] ? 'beliebig oft ' : '')}wiederholen` };
  if ((m = /^repeat from step (\d+) (each turn|any number of times|as desired)$/i.exec(t))) return { art: 'haupt', text: `Ab Schritt ${m[1]} ${m[2] === 'each turn' ? 'jeden Zug' : 'beliebig oft'} wiederholen` };
  if ((m = /^repeat (?:this process )?(twice|until .+|\w+ (?:more )?times)$/i.exec(t)) && !/until/.test(m[1])) return { art: 'haupt', text: `${gross(mal(m[1].replace(' more', '')))} wiederholen` };
  if ((m = /^repeat(?: (from )?steps? (\d+)(?:(?: through | to |-|–| and )(\d+))?| this process)? (?:until (.+)|(for each .+|as desired|during each of your \w+|each \w+(?: \w+)?|.+ times?))$/i.exec(t))) {
    const was = m[2] ? (m[1] ? `Ab Schritt ${m[2]}` : m[3] ? `Schritte ${m[2]} ${/ and /.test(t) ? 'und' : 'bis'} ${m[3]}` : `Schritt ${m[2]}`) : '';
    const wie = m[4] ? '' : { 'during each of your upkeeps': 'in jedem deiner Versorgungssegmente', 'during each of your turns': 'in jedem deiner Züge', 'each combat phase': 'in jeder Kampfphase', 'each combat': 'in jeder Kampfphase', 'each turn': 'jeden Zug', 'each upkeep': 'in jedem Versorgungssegment' }[m[5]] ?? mal(m[5]);
    return { art: 'haupt', text: `${was ? `${was} ` : ''}${wie}${wie ? ' ' : ''}wiederholen${m[4] ? `, ${bis(m[4])}` : ''}`.replace(/^\w/, (w) => w.toUpperCase()) };
  }
  if ((m = /^if creatures you control can tap (?:to produce|for) (.+)$/i.exec(t))) return { art: 'mit', text: `Falls Kreaturen unter deiner Kontrolle ${mana(m[1])} erzeugen können` };
  if (/^holding priority$/i.test(t)) return { art: 'mit', text: 'Priorität behalten' };
  if (/^in response(?: to (?:this|that|the (?:trigger|ability)))?$/i.test(t)) return { art: 'mit', text: 'Als Antwort darauf' };
  if ((m = /^in response to (.+)$/i.exec(t))) return { art: 'mit', text: `Als Antwort auf ${np(m[1], 'a')}` };
  if ((m = /^with (.+?) (?:trigger |triggers |ability )?on the stack$/i.exec(t))) return { art: 'mit', text: `Während ${np(m[1], 'n')} auf dem Stapel liegt` };
  if ((m = /^with the copy targeting (.+)$/i.exec(t))) return { art: 'folge', text: `die Kopie zielt auf ${np(m[1], 'a')}` };
  if ((m = /^at (?:the )?beginning of (.+)$/i.exec(t)) || (m = /^at the (end step|end of turn)$/i.exec(t))) return { art: 'mit', text: ZEITEN[m[1]] ?? (m[1] === 'end of turn' ? ZEITEN['the end step'] : ZEITEN[`the ${m[1]}`]) ?? nein() };
  if ((m = /^(?:during|on|in) (.+)$/i.exec(t)) && WANN[m[1]]) return { art: 'mit', text: WANN[m[1]] };
  if ((m = /^because of (.+)$/i.exec(t)) || (m = /^due to (.+)$/i.exec(t))) return { art: 'mit', text: `Durch ${np(m[1], 'a')}` };
  if ((m = /^once you have infinite mana$/i.exec(t))) return { art: 'mit', text: 'Sobald du unendlich viel Mana hast' };
  if ((m = /^(as|because|since) (.+?) (?:is|becomes) (?:now )?an? ([A-Z]\w+(?: [A-Z]\w+)?) due to (.+)$/i.exec(t))) return { art: /^as$/i.test(m[1]) ? 'folge' : 'mit', text: `${np(m[2], 'n')} ist durch ${np(m[4], 'a')} ${/^(?:Forest|Island|Swamp|Mountain|Plains)$/.test(m[3]) ? np(`a ${m[3].toLowerCase()}`, 'n') : `ein ${m[3]}`}` };
  if ((m = /^if (.+?) (?:is|are) in your graveyard$/i.exec(t))) return { art: 'mit', text: `Falls ${np(m[1], 'n')} in deinem Friedhof liegt` };
  if ((m = /^if (.+?) had (an? .+? counter) on it$/i.exec(t))) return { art: 'mit', text: `Falls ${np(m[1], 'n')} ${np(m[2], 'a')} hatte` };
  if ((m = /^if you control (.+?) that can tap (?:to produce|for) (.+)$/i.exec(t))) return { art: 'mit', text: `Falls ${np(m[1], 'n')} unter deiner Kontrolle ${mana(m[2])} erzeugen ${/^(?:an? |another )/i.test(m[1]) ? 'kann' : 'können'}` };
  if ((m = /^you to (.+)$/.exec(t))) return { art: 'folge', text: folge(t) };
  if ((m = /^(?:when|whenever|once|after|as|each time) (.+)$/i.exec(t))) return { art: 'vorher', text: ereignis(m[1]) };
  if ((m = /^which is reduced by (.+)$/i.exec(t))) return { art: 'folge', text: `verringert durch ${np(m[1], 'a')}` };
  if (/^(?:then |also )?\w+ing\b/.test(t)) return { art: 'folge', text: vp(t) };
  if ((m = /^put (.+?) into your graveyard due to the legend rule$/i.exec(t))) return { art: 'haupt', text: `${np(m[1], 'a')} wegen der Legendenregel in deinen Friedhof legen` };
  const satz = versuche(() => ereignis(t));
  return satz ? { art: 'haupt', text: satz, satz: true } : { art: 'haupt', text: vp(t.replace(/^(?:and|then) /i, '').replace(/^\w/, (w) => w.toLowerCase())) };
}

/** Zerlegt einen Satz an den Kommas; zusammengehörige Stücke („X, Y, and Z trigger“) bleiben zusammen. */
function satz(t) {
  const stuecke = t.split(/, /);
  const teile = [];
  for (let i = 0; i < stuecke.length;) {
    let e = null;
    for (let j = i + 1; j <= stuecke.length && !e; j++) {
      const s = stuecke.slice(i, j).join(', ').replace(/^(?:and|then|and then|but|but instead|or) (?=\w+ing\b|\u0001|it |its |they |you to )/, '');
      e = versuche(() => teil(s)) ?? zuZweit(s);
      if (e) i = j;
    }
    if (!e) nein();
    teile.push(...[e].flat());
  }
  let aus = '';
  let davor = null;
  for (const x of teile) {
    if (!davor) aus = x.text;
    else if (davor.art === 'vorher') aus += ` → ${x.text}`;
    else if (davor.art === 'mit') aus += `: ${x.text}`;
    else if (x.art === 'folge') aus += `${davor.art === 'haupt' ? ': ' : ', '}${x.text}`;
    else aus += `, ${x.text}`;
    davor = x;
  }
  if (davor.art === 'vorher' && teile.length > 1) nein();
  return gross(aus).replace(/verlässt und /g, 'verlässt, und ');
}
/** „X triggers and Y dies“, „untapping X and adding {C}“ */
function zuZweit(s) {
  for (const m of s.matchAll(/ (?:and then|and) /g)) {
    const e = versuche(() => [teil(s.slice(0, m.index)), teil(s.slice(m.index + m[0].length))]);
    if (e) return e;
  }
  return null;
}

// ---------- Ergebnisse: „Infinite colorless mana“ ----------

const ERGEBNIS = {
  lock: 'Lock (die Gegner werden ausgesperrt)', 'win the game': 'Du gewinnst das Spiel', 'draw the game': 'Unentschieden', 'each opponent loses the game': 'Jeder Gegner verliert das Spiel', 'target opponent loses the game': 'Ein Gegner deiner Wahl verliert das Spiel', 'target player loses the game': 'Ein Spieler deiner Wahl verliert das Spiel',
  'prevent all damage that would be dealt to you': 'Aller Schaden an dir wird verhindert', 'prevent all damage that would be dealt to creatures you control': 'Aller Schaden an deinen Kreaturen wird verhindert', 'tap all creatures opponents control': 'Alle Kreaturen deiner Gegner tappen', 'mass land denial': 'Mass Land Denial (legt die Länder der Gegner lahm)',
  'exile your library': 'Deine Bibliothek ins Exil schicken', "exile target opponent's library": 'Die Bibliothek eines Gegners ins Exil schicken', "exile each opponent's library": 'Die Bibliothek jedes Gegners ins Exil schicken', 'destroy all creatures opponents control': 'Alle Kreaturen deiner Gegner zerstören', 'destroy all permanents opponents control': 'Alle Permanents deiner Gegner zerstören', 'destroy all lands': 'Alle Länder zerstören', 'destroy all lands opponents control': 'Alle Länder deiner Gegner zerstören',
  'win the game at the beginning of your next upkeep': 'Du gewinnst zu Beginn deines nächsten Versorgungssegments', 'target opponent loses the game at the beginning of their next upkeep': 'Ein Gegner deiner Wahl verliert zu Beginn seines nächsten Versorgungssegments', 'skip your draw steps': 'Du überspringst deine Ziehsegmente',
  "destroy each creature that enters the battlefield under an opponent's control": 'Jede Kreatur, die bei einem Gegner ins Spiel kommt, zerstören', 'you have protection from everything': 'Du hast Schutz vor allem', "you have protection from everything during your opponents' turns": 'Du hast in den Zügen deiner Gegner Schutz vor allem',
  'put all lands with a basic land type from your library onto the battlefield tapped': 'Alle Länder mit Standardlandtyp aus deiner Bibliothek getappt ins Spiel bringen', 'return all cards from your graveyard to your hand': 'Alle Karten aus deinem Friedhof auf die Hand nehmen', 'exile all nonland permanents opponents control': 'Alle Nichtland-Permanents deiner Gegner ins Exil schicken', 'exile all permanents opponents control': 'Alle Permanents deiner Gegner ins Exil schicken', 'exile all creatures opponents control': 'Alle Kreaturen deiner Gegner ins Exil schicken',
  'return all instant and sorcery cards from your graveyard to your hand': 'Alle Spontanzauber und Hexereien aus deinem Friedhof auf die Hand nehmen', 'put all land cards from your library and graveyard onto the battlefield': 'Alle Länder aus Bibliothek und Friedhof ins Spiel bringen', 'put all creature cards from your library onto the battlefield': 'Alle Kreaturen aus deiner Bibliothek ins Spiel bringen', 'put all lands from your hand and library onto the battlefield': 'Alle Länder aus Hand und Bibliothek ins Spiel bringen',
  'cast all spells in your library': 'Alle Zaubersprüche deiner Bibliothek wirken', 'cast a subset of spells in your library': 'Einen Teil der Zaubersprüche deiner Bibliothek wirken', 'reduce the toughness of creatures opponents control to 0': 'Widerstandskraft gegnerischer Kreaturen auf 0 senken', 'return some creature cards from your graveyard to the battlefield': 'Einige Kreaturen aus deinem Friedhof ins Spiel bringen', 'return all creature cards from your graveyard to the battlefield': 'Alle Kreaturen aus deinem Friedhof ins Spiel bringen',
  "return all permanents opponents control to their owner's hand": 'Alle Permanents deiner Gegner auf die Hand zurückgeben', "return all nonland permanents opponents control to their owner's hand": 'Alle Nichtland-Permanents deiner Gegner auf die Hand zurückgeben', "players can't draw cards": 'Spieler können keine Karten ziehen', "return any number of creatures to their owners' hands": 'Beliebig viele Kreaturen auf die Hand zurückgeben', 'destroy any number of creatures opponents control': 'Beliebig viele Kreaturen deiner Gegner zerstören', 'destroy any number of creatures': 'Beliebig viele Kreaturen zerstören',
  "opponents can't cast instant spells during their turns": 'Gegner können in ihren Zügen keine Spontanzauber wirken', "opponents can't cast sorcery spells": 'Gegner können keine Hexereien wirken', "opponents can't cast spells": 'Gegner können keine Zaubersprüche wirken', 'counter all spells opponents cast': 'Alle Zaubersprüche deiner Gegner neutralisieren', 'exile your library with the ability to play the exiled cards until end of turn': 'Deine Bibliothek ins Exil schicken und die Karten bis zum Ende des Zuges spielen dürfen',
  'each opponent sacrifices all permanents they control': 'Jeder Gegner opfert alle seine Permanents', 'each opponent sacrifices all creatures they control': 'Jeder Gegner opfert alle seine Kreaturen', "you can't be attacked": 'Du kannst nicht angegriffen werden', "creatures can't attack": 'Kreaturen können nicht angreifen', 'gain control of all creatures': 'Du übernimmst die Kontrolle über alle Kreaturen', 'discard your hand': 'Du wirfst deine Hand ab', "each opponent's life total becomes 1": 'Jeder Gegner hat nur noch 1 Lebenspunkt', "your life total can't change during your opponents' turns": 'Dein Lebenspunktestand ändert sich in gegnerischen Zügen nicht',
  "permanents you control phase out during your opponents' turns": 'Deine Permanents sind in gegnerischen Zügen ausgephast', 'exile all cards in hands and graveyards': 'Alle Karten in Händen und Friedhöfen ins Exil schicken', "destroy all lands, creatures, and artifacts your opponents control": 'Alle Länder, Kreaturen und Artefakte deiner Gegner zerstören', "you can't lose the game due to having 0 or less life": 'Du verlierst nicht, wenn du 0 oder weniger Lebenspunkte hast', "players can only cast one spell per turn": 'Spieler können nur einen Zauberspruch pro Zug wirken', 'arrange your library in any order': 'Deine Bibliothek beliebig ordnen',
  'put all artifact cards and a subset of creature cards from your library onto the battlefield': 'Alle Artefakte und einen Teil der Kreaturen aus deiner Bibliothek ins Spiel bringen', 'infinitely large creature until end of turn': 'Unendlich große Kreatur bis zum Ende des Zuges', 'near-infinitely large creature until end of turn': 'Fast unendlich große Kreatur bis zum Ende des Zuges', 'infinitely large creatures you control until end of turn': 'Deine Kreaturen werden bis zum Ende des Zuges unendlich groß', 'infinitely powerful creature until end of turn': 'Kreatur mit unendlicher Stärke bis zum Ende des Zuges', 'infinitely powerful creatures you control until end of turn': 'Deine Kreaturen haben bis zum Ende des Zuges unendliche Stärke', 'infinitely large creature': 'Unendlich große Kreatur',
};
/** Was es unendlich gibt: [mit „viele/viel/oft“ davor] */
const MENGEN = {
  'storm count': 'er Storm Count', 'card draw': ' viele Karten ziehen', damage: ' viel Schaden', 'combat damage': ' viel Kampfschaden', lifegain: ' viele Lebenspunkte', lifeloss: ' viel Lebenspunktverlust', mill: ' viel Mill', 'self-mill': ' viel Self-Mill', turns: ' viele Züge', 'combat phases': ' viele Kampfphasen', blinking: ' oft blinken', looting: ' oft looten', rummaging: ' oft Karten abwerfen und ziehen', surveil: ' oft Überwachen', scry: ' oft Hellsicht', 'scry 1': ' oft Hellsicht 1', proliferate: ' oft wuchern',
  'death triggers': ' viele Todes-Trigger', 'draw triggers': ' viele Zieh-Trigger', 'landfall triggers': ' viele Landfall-Trigger', 'lifegain triggers': ' viele Lifegain-Trigger', 'magecraft triggers': ' viele Magecraft-Trigger', 'self-discard triggers': ' viele Abwurf-Trigger', 'creature sacrifice triggers': ' viele Opfer-Trigger (Kreaturen)', 'artifact sacrifice triggers': ' viele Opfer-Trigger (Artefakte)', 'commander casts': ' oft den Commander wirken', 'planeswalker activations': ' oft Planeswalker aktivieren', 'enchantment destruction': ' viele Verzauberungen zerstören', 'ventures into the dungeon': ' oft das Verlies erkunden',
  mana: ' viel Mana', 'colored mana': ' viel farbiges Mana', 'colorless mana': ' viel farbloses Mana', 'red mana': ' viel rotes Mana', 'blue mana': ' viel blaues Mana', 'green mana': ' viel grünes Mana', 'black mana': ' viel schwarzes Mana', 'white mana': ' viel weißes Mana', 'energy counters': ' viel Energie',
};
const AUSNAHME = {
  ' for target opponent': ' (ein Gegner deiner Wahl)', ' to one opponent': ' (an einem Gegner)', ' to target player': ' (an einem Spieler deiner Wahl)', ' for all players': ' (alle Spieler)', ' to all players': ' (an allen Spielern)', ' for any number of players': ' (beliebig viele Spieler)', ' for opponents': ' (Gegner)', ' for each opponent': ' (jeder Gegner)', ' for any number of opponents': ' (beliebig viele Gegner)', ' to creatures': ' (an Kreaturen)', ' to all creatures': ' (an allen Kreaturen)',
  ' until end of turn': ' (bis zum Ende des Zuges)', ' at the beginning of the next upkeep': ' (im nächsten Versorgungssegment)', ' at the beginning of your next upkeep': ' (in deinem nächsten Versorgungssegment)', ' that can only be spent to activate abilities': ' (nur für aktivierte Fähigkeiten)', ' that can only be spent to cast creature spells': ' (nur für Kreaturenzauber)', ' that can only be spent to cast instant and sorcery spells': ' (nur für Spontanzauber und Hexereien)', ' that can only be spent to cast your commander': ' (nur für deinen Commander)', ' on the stack': ' (auf dem Stapel)',
  ' of colors among permanents you control': ' (in den Farben deiner Permanents)', ' that enter the battlefield untapped': ' (die ungetappt ins Spiel kommen)',
};
const viele = (t, fall) => np(t.replace(/^(?:a |an )?(?:certain|some) /, 'some ').replace(/^some /, 'several ').replace(/^most /, 'many '), fall);
function ergebnisText(en) {
  const t = en.trim().replace(/\.$/, '');
  const k = t.toLowerCase();
  if (ERGEBNIS[k]) return ERGEBNIS[k];
  let m;
  if ((m = /^(near-)?infinite (.+)$/i.exec(t))) {
    const vor = m[1] ? 'Fast unendlich' : 'Unendlich';
    const wie = (x) => {
      let n;
      if (MENGEN[x]) return MENGEN[x];
      for (const [ende, de] of Object.entries(AUSNAHME)) if (x.endsWith(ende)) {
        const e = versuche(() => wie(x.slice(0, -ende.length)));
        if (e) return e + de;
      }
      if ((n = /^(creature|artifact) (ETB|LTB)$/.exec(x))) return ` viele ${n[1] === 'creature' ? 'Kreaturen' : 'Artefakt'}-${n[2]}s`;
      if ((n = /^mana (.+?) can produce$/.exec(x))) return ` viel Mana, das ${viele(n[1], 'n')} erzeugen ${/^a /.test(n[1]) ? 'kann' : 'können'}`;
      if ((n = /^(untap|blinking) of (.+)$/.exec(x))) return ` oft ${viele(n[2], 'a')} ${n[1] === 'untap' ? 'enttappen' : 'blinken'}`;
      if ((n = /^copies of (?:a specific|one) (\w+)$/.exec(x))) return ` viele Kopien ${{ creature: 'einer bestimmten Kreatur', artifact: 'eines bestimmten Artefakts', enchantment: 'einer bestimmten Verzauberung', planeswalker: 'eines bestimmten Planeswalkers', land: 'eines bestimmten Landes' }[n[1]] ?? nein()}`;
      if ((n = /^copies of instants? (?:or|and) sorcer(?:y|ies)(?: spells)?(?: you cast)?$/.exec(x))) return ' viele Kopien von Spontanzaubern und Hexereien';
      if ((n = /^copies of (.+)$/.exec(x))) return ` viele Kopien von ${viele(n[1], 'd')}`;
      if ((n = /^([+-]1\/[+-]1|\w+) counters(?: on (.+))?$/.exec(x))) return ` viele ${np(`${n[1]} counters`, 'a')}${n[2] ? ` auf ${viele(n[2], 'd')}` : ''}`;
      return ` viele ${np(x, 'a')}`;
    };
    return vor + wie(m[2]);
  }
  return gross(versuche(() => ereignis(t)) ?? vp(t.replace(/^\w/, (w) => w.toLowerCase())));
}

/** Fehlende Kartenart einer Combo, etwa „Persist Creature“ */
const VORLAGEN = {
  'persist creature': 'Kreatur mit Persist', 'creature with persist': 'Kreatur mit Persist', 'undying creature': 'Kreatur mit Undying', 'creature with undying': 'Kreatur mit Undying', 'creature with persist or undying': 'Kreatur mit Persist oder Undying', 'green persist creature': 'grüne Kreatur mit Persist', 'increases +1/+1 counter placement but not -1/-1': 'Karte, die mehr +1/+1-Marken legt, aber nicht mehr -1/-1-Marken', 'card that gives indestructible': 'Karte, die Unzerstörbarkeit gibt', 'card that gives lifelink': 'Karte, die Lebensverknüpfung gibt',
  'card that earthbends': 'Karte mit Earthbend', 'card with "the ring tempts you"': 'Karte mit „Der Ring verführt dich“', 'haste enabler': 'Karte, die Eile gibt', 'creature with mobilize': 'Kreatur mit Mobilize', 'extra turn spell': 'Extrazug-Zauber', 'extra turn spell - gy on resolution': 'Extrazug-Zauber, der danach in den Friedhof geht', 'clone effect': 'Klon-Effekt', 'creature with affinity': 'Kreatur mit Affinity', 'mana dork or mana dork creator': 'Mana Dork oder Karte, die einen erzeugt', 'card that copies a creature': 'Karte, die eine Kreatur kopiert',
  'card that copies or clones an artifact or creature': 'Karte, die ein Artefakt oder eine Kreatur kopiert', 'man-land that enters untapped': 'Man-Land, das ungetappt ins Spiel kommt', 'dragon creature': 'Drachenkreatur', 'zombie creature': 'Zombiekreatur', 'mana ritual': 'Mana-Ritual', 'equipment that gives haste to a creature': 'Ausrüstung, die Eile gibt', 'instant or sorcery that untaps a creature': 'Spontanzauber oder Hexerei, die eine Kreatur enttappt', 'vehicle with a crew ability': 'Fahrzeug mit Crew',
  'instant or sorcery that creates one or more copies of a creature you control': 'Spontanzauber oder Hexerei, die deine Kreatur kopiert', 'soul sister (gain life when a creature enters)': 'Soul Sister (Lebenspunkte, wenn eine Kreatur ins Spiel kommt)', 'spell with buyback (mana payments only)': 'Zauberspruch mit Buyback (nur gegen Mana)', 'cards allowing a creature to tap for free': 'Karte, durch die sich eine Kreatur kostenlos tappen lässt', "effects that alter a creature's power/toughness (anthem effects)": 'Effekt, der Stärke oder Widerstandskraft ändert',
};
function vorlagenText(en) {
  const k = en.trim().toLowerCase();
  if (VORLAGEN[k]) return VORLAGEN[k];
  const m = /^(artifact|creature|permanent|noncreature permanent|noncreature artifact) castable for (?:exactly )?(\{.+\})( that survives)?$/i.exec(en.trim());
  if (!m) return en;
  return `${{ artifact: 'Artefakt', creature: 'Kreatur', permanent: 'Permanent', 'noncreature permanent': 'Nichtkreatur-Permanent', 'noncreature artifact': 'Nichtkreatur-Artefakt' }[m[1].toLowerCase()]} für ${m[2]}${m[3] ? ', das im Spiel bleibt' : ''}`.replace('Kreatur für {0}, das', 'Kreatur für {0}, die');
}

// ---------- Einstieg ----------

/** Ersetzt Kartennamen durch Platzhalter. karten: [{ en, de }] */
function verberge(text, karten) {
  const namen = new Map();
  const nimm = (en, de) => en && en.length > 2 && !namen.has(en) && namen.set(en, de);
  for (const { en, de } of karten) nimm(en, de ?? en);
  for (const { en, de } of karten) {
    const [e, d] = [en, de ?? en].map((x) => x.split(' // '));
    e.forEach((x, i) => nimm(x, d[i] ?? de ?? en));
  }
  for (const { en, de } of karten) if (en.includes(',')) nimm(en.split(',')[0], (de ?? en).split(',')[0]);
  for (const { en, de } of karten) for (const x of en.split(' // ')) {
    const kurz = /^(\S+)(?: |$)/.exec(x)[1].replace(/,$/, '');
    if (kurz.length > 3 && !/^(The|This|When|Soul|Mind|Life|Blood|Mana|Food|Treasure|Activate|Resolve|Repeat|Cast|Play|Exile|Return|Sacrifice)$/.test(kurz)) nimm(kurz, (de ?? en).split(' // ')[0].split(',')[0]);
  }
  const liste = [...namen].sort((a, b) => b[0].length - a[0].length);
  let t = text;
  liste.forEach(([en], i) => (t = t.replace(new RegExp(`(?<![\\w\u0001])${en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w\u0001])`, 'g'), `\u0001${i}\u0001`)));
  const zurueck = (spalte) => (x) => x.replace(/\u0001(\d+)\u0001/g, (_, i) => liste[i][spalte]);
  return [t, zurueck(1), zurueck(0)];
}

const KOMMA = /^((?:When|Whenever|Once) .+? (?:enters the battlefield|enters|dies)) (?=(?:it|its|\u0001|the) ?.*triggers?$)/;
const putze = (t) => t.replace(/\s+/g, ' ').replace(/\} (?=\{)/g, '}').replace(/(\})(?=[a-z])/g, '$1 ').replace(/[’]/g, "'").trim();

/** Liefert den Ablauf auf Deutsch. Sätze ohne passende Regel bleiben auf Englisch; offen zählt sie. */
function uebersetzeAblauf(text, karten) {
  const [t, zeige, imOriginal] = verberge(text, karten);
  let offen = 0;
  let anzahl = 0;
  const zeilen = t.split('\n').map((zeile) => zeile.split(/(?<=\.) (?=[A-Z\u0001])/).map((roh) => {
    const s = putze(roh);
    if (!s) return '';
    anzahl++;
    const kern = s.replace(/[.,;]+$/, '');
    const de = versuche(() => satz(kern)) ?? versuche(() => satz(kern.replace(KOMMA, '$1, ')));
    if (!de) offen++;
    return de ? zeige(`${de}.`) : imOriginal(roh.trim());
  }).join(' '));
  return { text: zeilen.join('\n'), offen, anzahl };
}

module.exports = {
  uebersetzeAblauf, verberge, vorlage: vorlagenText,
  ergebnis: (en) => versuche(() => ergebnisText(en)) ?? en,
  pruefung: { satz, teil, zuZweit, versuche, putze },
};
