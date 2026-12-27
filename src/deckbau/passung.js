// Beantwortet für eine einzelne Karte: In welche der eigenen, gespeicherten Commander-Decks passt sie?
//
// Je Deck gilt derselbe Maßstab wie bei den Tauschvorschlägen: Verbessert die Karte das ganze Deck, und welche andere weicht dafür?
// Die Vorbereitung eines Decks (Statistik, Combos, Bauplan) ist teuer und wird behalten, bis sich das Deck ändert.

const { tr } = require('../kern/sprache.js');
const { format, legalitaet } = require('../kern/formate.js');
const { zonenliste } = require('../kern/decks.js');
const { sinnvollerTausch } = require('./commander.js');
const { istLand, istStandardland } = require('./rollen.js');

const MIN_GEWINN = 5; // wie bei den Tauschvorschlägen
const NOCHMAL = 5 * 60 * 1000; // Fehlte das Internet, wird erst nach dieser Zeit erneut gefragt.

/** Wie sehr wird die Karte in Decks dieses Commanders gebraucht? 0, wenn sie dort kaum vorkommt. */
const bedarf = (e) => (e && (e.anteil >= 0.1 || e.synergie >= 0.1) ? 0.6 * e.anteil + Math.max(0, e.synergie) : 0);

class Passung {
  constructor({ bank, decks, bauer }) {
    Object.assign(this, { bank, decks, bauer, speicher: new Map(), bahnen: Array(3).fill(Promise.resolve()), naechste: 0 });
  }

  /** Decks, die sich vergleichen lassen: mit Commander und schon angefangen */
  vergleichbar() {
    return this.decks.liste.filter((d) => format(d.format).kommandeur && zonenliste(d, 'kommandeur', this.bank).length && zonenliste(d, 'haupt', this.bank).length);
  }

  /** Liefert zu jedem vergleichbaren Deck seinen Stand; nur neue und geänderte Decks werden ausgewertet. */
  async bereite() {
    const decks = this.vergleichbar();
    for (const id of this.speicher.keys()) if (!decks.some((d) => d.id === id)) this.speicher.delete(id);
    for (const d of decks) {
      const alt = this.speicher.get(d.id);
      if (alt && alt.geaendert === d.geaendert && alt.bank === this.bank.stand && Date.now() < alt.bis) continue;
      const eintrag = { geaendert: d.geaendert, bank: this.bank.stand, bis: Infinity };
      // Höchstens drei Decks zugleich, und dazwischen kommen andere Anfragen dran, etwa die Kartensuche.
      const bahn = this.naechste++ % this.bahnen.length;
      this.bahnen[bahn] = eintrag.stand = this.bahnen[bahn].then(() => new Promise(setImmediate)).then(() => this.bauer.bereiteDeck(d)).then((stand) => {
        if (stand.hinweise.length) eintrag.bis = Date.now() + NOCHMAL;
        return stand;
      }).catch(() => null); // Ein regelwidriges Deck fehlt nur in der Liste.
      this.speicher.set(d.id, eintrag);
    }
    const fertig = await Promise.all(decks.map(async (deck) => ({ deck, stand: await this.speicher.get(deck.id)?.stand })));
    return fertig.filter((e) => e.stand);
  }

  /**
   * Die Decks, zu denen die Karte etwas beiträgt, die besten zuerst: [{ deck, kommandeur, art, raus, anteil, synergie, grund }]
   * art: 'gut' (verbessert das Deck; raus: Karte, die weichen kann, oder null bei freiem Platz),
   *      'auch' (wird dort oft gespielt, das Deck ist aber schon stärker besetzt), 'drin' (steckt schon im Deck)
   */
  async fuer(id) {
    const k = this.bank.karte(id);
    if (!k) throw new Error(tr('Karte nicht gefunden.'));
    if (istStandardland(k)) return [];
    const rang = { gut: 0, auch: 1, drin: 2 };
    return (await this.bereite()).map(({ deck, stand }) => ({ deck, kommandeur: stand.kommandeure[0], ...this.pruefe(k, stand) }))
      .filter((e) => e.art).sort((a, b) => rang[a.art] - rang[b.art] || b.wert - a.wert);
  }

  pruefe(k, stand) {
    const { kontext, kommandeure, haupt, format: f } = stand;
    const angaben = { wert: 0, raus: null, anteil: kontext.beliebt(k), synergie: kontext.synergie(k), grund: kontext.grund(k) };
    if (kommandeure.includes(k) || haupt.some(([x]) => x === k)) return { ...angaben, art: 'drin' };
    if (legalitaet(k, f.id) === 'nein' || !kontext.erlaubt(k)) return { art: null };
    // Allgemein beliebt reicht nicht: Die Karte muss mit diesem Commander gespielt werden oder, ohne Statistik, zu seinem Text passen.
    const gebraucht = kontext.statistik ? bedarf(angaben) : 0.3 * Number(kontext.profil.gruende(k, 1).length > 0);
    if (!gebraucht) return { art: null };
    const voll = haupt.reduce((s, [, n]) => s + n, 0) + kommandeure.length >= f.groesse;
    const tausch = voll ? (istLand(k) ? this.landtausch(k, stand) : this.tausch(k, stand)) : { raus: null, gewinn: 0 };
    if (!tausch) return { ...angaben, art: 'auch', wert: gebraucht };
    return { ...angaben, art: 'gut', wert: gebraucht + tausch.gewinn / 100, raus: tausch.raus };
  }

  tausch(k, { kontext, bau, fest }) {
    const a = bau.auswahl;
    const sinnvoll = sinnvollerTausch(kontext);
    let bester = null;
    for (const raus of [...a.karten.keys()]) {
      if (fest.has(raus) || !sinnvoll(raus, k)) continue;
      a.aendere(raus, -1);
      const gewinn = a.nutzen(k) - a.beitrag(raus);
      a.aendere(raus, 1);
      if (gewinn > (bester?.gewinn ?? MIN_GEWINN)) bester = { raus, gewinn };
    }
    return bester;
  }

  landtausch(k, { kontext, bau, fest }) {
    if (!kontext.ident.length) return null;
    const { wert, weichen } = this.bauer.landWerte(kontext, bau);
    const schwach = weichen.find(([l]) => !fest.has(l));
    if (!schwach) return null;
    const gewinn = wert(k) - schwach[1];
    return gewinn > MIN_GEWINN ? { raus: schwach[0], gewinn } : null;
  }
}

module.exports = { Passung, bedarf };
