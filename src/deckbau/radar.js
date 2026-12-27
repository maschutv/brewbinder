// Der Radar: Welche Commander-Decks stecken in der Sammlung?
//
// Für jeden eigenen Commander zählt, wie viel von den Decks, die andere wirklich mit ihm spielen (EDHREC), schon da ist.
// Weil EDHREC je Commander eine Abfrage kostet, sortiert eine schnelle Vorauswahl nach dem Kartentext, bei wem sie sich lohnt.

const { tr } = require('../kern/sprache.js');
const { darfAnfuehren, istHintergrund } = require('../kern/kommandeur.js');
const { legalitaet } = require('../kern/formate.js');
const { profilAusText } = require('./profil.js');
const { guete } = require('./commander.js');
const { istLand } = require('./rollen.js');
const { bedarf } = require('./passung.js');

const SCHUB = 40; // So viele Commander fragt ein Durchgang höchstens ab.
const MIN_DECKS = 100; // Darunter sagt die Statistik wenig aus.

/**
 * Wie viel eines typischen Decks ist vorhanden?
 * uebliche: Anteil der üblichen Karten, gewichtet damit, wie oft sie gespielt werden
 * kern: dasselbe für die Karten, die gerade diesen Commander ausmachen (hohe Synergie)
 */
function bewerte(statistik, karte, da) {
  const zauber = [...statistik.karten].map(([id, e]) => ({ k: karte(id), ...e })).filter((e) => e.k && !istLand(e.k));
  const summe = (l, gewicht) => l.reduce((s, e) => s + gewicht(e), 0);
  const anteil = (l, gewicht) => (l.length ? summe(l.filter((e) => da(e.k)), gewicht) / summe(l, gewicht) : 0);
  const kern = zauber.filter((e) => e.synergie >= 0.15).sort((a, b) => b.synergie - a.synergie).slice(0, 25);
  const uebliche = anteil(zauber, (e) => e.anteil);
  const kernAnteil = anteil(kern, (e) => e.synergie);
  return {
    punkte: 0.55 * uebliche + 0.45 * kernAnteil,
    kern: { da: kern.filter((e) => da(e.k)).length, alle: kern.length },
    // Was am meisten bringt: oft gespielt und typisch für diesen Commander
    fehlt: zauber.filter((e) => !da(e.k)).sort((a, b) => b.anteil + b.synergie - a.anteil - a.synergie).slice(0, 3).map((e) => e.k),
  };
}

const passtInFarben = (k, kommandeur) => [...k.ident].every((f) => kommandeur.ident.includes(f));

class Radar {
  constructor({ bank, sammlung, quellen, bauer }) {
    Object.assign(this, { bank, sammlung, quellen, bauer });
  }

  /** Alle eigenen Karten, die allein ein Commander-Deck anführen dürfen. */
  kommandeure(verfuegbar) {
    return [...this.sammlung.bestand().keys()].map((id) => this.bank.karte(id)).filter((k) => k && darfAnfuehren(k, 'commander') && !istHintergrund(k) && verfuegbar(k) > 0);
  }

  /** Sortiert Commander danach, wie gut die eigenen Karten zu ihrem Text passen. Geht ohne Internet. */
  vorauswahl(kommandeure, verfuegbar) {
    const eigene = this.bauer.besessen(verfuegbar, (k) => !istLand(k) && legalitaet(k, 'commander') !== 'nein');
    const jeFarben = new Map();
    const punkte = (c) => {
      if (!jeFarben.has(c.ident)) jeFarben.set(c.ident, eigene.filter((k) => [...k.ident].every((f) => c.ident.includes(f))));
      const pool = jeFarben.get(c.ident);
      const profil = profilAusText([c], pool);
      const passend = pool.filter((k) => k !== c).map((k) => Math.min(2.4, profil.roh(k)) + guete(k)).sort((a, b) => b - a).slice(0, 62);
      return passend.reduce((s, x) => s + x, 0) + 45 * guete(c);
    };
    return kommandeure.map((k) => [k, punkte(k)]).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  }

  /**
   * laden: false = nur auswerten, was schon einmal abgefragt wurde; true = bis zu 40 weitere Commander abfragen
   * Liefert { liste: [{ karte, statistik, punkte, kern, fehlt }], alle, offen }, die besten zuerst.
   */
  async rangliste({ nurFreie = false, laden = false } = {}, melde = () => {}) {
    const verfuegbar = this.bauer.verfuegbarkeit(nurFreie);
    const da = (k) => verfuegbar(k) > 0;
    const alle = this.kommandeure(verfuegbar);
    const bekannt = new Map(); // Commander → Statistik oder null, wenn EDHREC ihn nicht kennt
    for (const k of alle) {
      const s = this.quellen.edhrecGemerkt([k]);
      if (s !== undefined) bekannt.set(k, s);
    }
    if (laden) {
      const neu = this.vorauswahl(alle.filter((k) => !bekannt.has(k)), verfuegbar).slice(0, SCHUB);
      const schlange = [...neu];
      let fehler = null;
      // Nur drei Anfragen zugleich: So warten andere Abfragen, etwa die Strategien eines gewählten Commanders, nicht auf alle vierzig.
      await Promise.all(Array.from({ length: 3 }, async () => {
        while (schlange.length && !fehler) {
          const k = schlange.shift();
          melde(tr`Commander werden verglichen … ${neu.length - schlange.length} von ${neu.length}`);
          try {
            bekannt.set(k, await this.quellen.edhrec([k]));
          } catch (f) {
            fehler ??= f; // Ohne Netz muss nicht jeder einzelne Commander scheitern.
          }
        }
      }));
      if (fehler && !bekannt.size) throw fehler;
    }
    const liste = [...bekannt].filter(([, s]) => s && s.decks >= MIN_DECKS)
      .map(([k, statistik]) => ({ karte: k, statistik, ...bewerte(statistik, (id) => this.bank.karte(id), da) }))
      .sort((a, b) => b.punkte - a.punkte);
    return { liste, alle: alle.length, offen: alle.length - bekannt.size };
  }

  /** Vor und nach einem Import: Punkte je Commander, soweit schon einmal verglichen, und alle eigenen Commander */
  async stichprobe() {
    const { liste } = await this.rangliste({});
    return { punkte: new Map(liste.map((e) => [e.karte, e.punkte])), alle: new Set(this.kommandeure(this.bauer.verfuegbarkeit(false))) };
  }

  /** Eigene Commander, zu denen eine Karte am besten passt: [{ karte, anteil, synergie, punkte }] */
  async kommandeureFuer(id, melde = () => {}) {
    const k = this.bank.karte(id);
    const verfuegbar = this.bauer.verfuegbarkeit(false);
    const moeglich = this.kommandeure(verfuegbar).filter((c) => c !== k && passtInFarben(k, c));
    // Wer noch nicht mit EDHREC verglichen wurde, zeigt über seinen Kartentext, ob sich die Abfrage lohnt.
    const vergleich = this.bauer.besessen(verfuegbar, (x) => !istLand(x) && legalitaet(x, 'commander') !== 'nein');
    const neu = moeglich.filter((c) => this.quellen.edhrecGemerkt([c]) === undefined)
      .map((c) => [c, profilAusText([c], vergleich).roh(k)]).sort((a, b) => b[1] - a[1] || (a[0].rang ?? 9e9) - (b[0].rang ?? 9e9)).slice(0, 8);
    melde(tr('Commander werden mit EDHREC verglichen …'));
    await Promise.allSettled(neu.map(([c]) => this.quellen.edhrec([c]))); // Was nicht lädt, fehlt nur in der Liste.
    const { liste } = await this.rangliste({});
    const treffer = liste.filter((e) => e.karte !== k && passtInFarben(k, e.karte)).map((e) => ({ ...e, eintrag: e.statistik.karten.get(k.id) }));
    const sicher = treffer.filter((e) => bedarf(e.eintrag) > 0).sort((a, b) => bedarf(b.eintrag) * (0.5 + b.punkte) - bedarf(a.eintrag) * (0.5 + a.punkte));
    return (sicher.length ? sicher : treffer.sort((a, b) => b.punkte - a.punkte)).slice(0, 6).map((e) => ({ karte: e.karte, anteil: e.eintrag?.anteil ?? 0, synergie: e.eintrag?.synergie ?? 0, punkte: e.punkte }));
  }
}

module.exports = { Radar, bewerte };
