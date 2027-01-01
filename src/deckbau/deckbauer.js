// Der Deckbauer: verbindet Sammlung, Statistik, Optimierer und Manabasis zu fertigen Decks samt Kaufvorschlägen.

const { format, legalitaet } = require('../kern/formate.js');
const { tr, sprache } = require('../kern/sprache.js');
const kombotext = require('../kern/kombotext.js');
const { maxKopien, zonenliste } = require('../kern/decks.js');
const { besitzt } = require('../kern/sammlung.js');
const { anzeigename } = require('../kern/deutsch.js');
const { istPlaneswalker, passtZusammen, darfAnfuehren } = require('../kern/kommandeur.js');
const { planCommander, stufeVon, sinnvollerTausch, istStaple, STUFEN } = require('./commander.js');
const { archetypen, planTurnier, deckung, zusammenfassen, deckFarben } = require('./turnier.js');
const { stelleZusammen, verbesserungen, Auswahl } = require('./optimierer.js');
const { waehleLaender, landzahl, landWert, landFarben, farbbedarf, bezahlbar, zaehleQuellen, farbabzug, STANDARDLAND } = require('./manabasis.js');
const { simuliere } = require('./simulation.js');
const { istLand, istStandardland } = require('./rollen.js');
const { analysiere, istZweierKombo, FRUEHE_KOMBO } = require('./analyse.js');

class Deckbauer {
  constructor({ bank, sammlung, decks, quellen }) {
    Object.assign(this, { bank, sammlung, decks, quellen });
    this.archetypSpeicher = new Map();
  }

  /** Freie Exemplare je Karte; auf Wunsch ohne die, die schon in gespeicherten Decks stecken. */
  verfuegbarkeit(nurFreie, ausserDeck = null) {
    const bestand = this.sammlung.bestand();
    const belegt = nurFreie ? this.decks.belegt(ausserDeck) : new Map();
    return (k) => Math.max(0, besitzt(bestand, k) - (istStandardland(k) ? 0 : belegt.get(k.id) ?? 0));
  }

  besessen(verfuegbar, passt) {
    const liste = [];
    for (const id of this.sammlung.bestand().keys()) {
      const k = this.bank.karte(id);
      if (k && !istStandardland(k) && verfuegbar(k) > 0 && passt(k)) liste.push(k);
    }
    return liste;
  }

  // ---------- Formate mit Kommandeur ----------

  async statistik(kommandeure, thema) {
    const hinweise = [];
    let allgemein = null;
    let speziell = null;
    const eid = kommandeure.filter((k) => !/\b(Instant|Sorcery)\b/.test(k.typ));
    try {
      allgemein = await this.quellen.edhrec(eid);
      if (!allgemein && eid.length === 2) allgemein = await this.quellen.edhrec([eid[0]]);
      if (thema) speziell = await this.quellen.edhrec(eid, thema);
      if (!allgemein) hinweise.push(tr('Zu diesem Commander gibt es noch keine Deckstatistik. Das Deck stützt sich auf seinen Kartentext.'));
    } catch (f) {
      hinweise.push(tr`Deckstatistik nicht verfügbar (${f.message}) Das Deck stützt sich auf den Kartentext des Commanders.`);
    }
    return { allgemein, speziell, hinweise };
  }

  async baueCommander({ format: formatId, kommandeure: ids, thema = null, stufe = 3, nurFreie = false, kombos = false, dabei = [], maxPreis = null, zukauf = 0, zukaufBudget = null }, melde = () => {}) {
    const f = format(formatId);
    if (!STUFEN[stufe]) throw new Error(tr('Unbekannte Stärke-Stufe.'));
    const kommandeure = ids.map((id) => this.bank.karte(id));
    this.pruefeAnfuehrer(kommandeure, formatId);

    melde(tr('Deckstatistik wird geladen …'));
    const { allgemein, speziell, hinweise } = await this.statistik(kommandeure, thema);
    const kontext = planCommander({ bank: this.bank, formatId, kommandeure, statistik: allgemein, themenStatistik: speziell, stufe });
    const verfuegbar = this.verfuegbarkeit(nurFreie);
    const pool = this.besessen(verfuegbar, kontext.erlaubt);
    const plaetze = f.groesse - kommandeure.length;

    // dabei: Karten, um die herum gebaut wird
    let fest = dabei.map((id) => this.bank.karte(id)).filter((k) => k && !kommandeure.includes(k));
    for (const k of fest) if (!pool.includes(k)) hinweise.push(tr`${anzeigename(k)} passt nicht in dieses Deck: Farben, Format oder Spielstärke lassen die Karte nicht zu.`);
    fest = fest.filter((k) => pool.includes(k));
    if (kombos) {
      melde(tr('Mögliche Combos in deiner Sammlung werden gesucht …'));
      fest = [...new Set([...fest, ...await this.komboKern(kommandeure, pool, kontext, hinweise)])];
    }

    melde(tr('Deck wird zusammengestellt …'));
    const { bau, gefunden, ausgeschlossen } = await this.baueGeprueft({ kontext, pool, verfuegbar, plaetze, formatId, fest, kommandeure, stufe, kombos, hinweise });
    return this.schliesseAb({ formatId, kommandeure, kontext, bau, gefunden, ausgeschlossen, verfuegbar, fest, maxPreis, zukauf, zukaufBudget, allgemein, hinweise, pool: pool.length }, melde);
  }

  /** Aus dem fertigen Bau wird das Ergebnis: Kaufvorschläge, auf Wunsch gleich eingebaut, und die Auswertung. */
  async schliesseAb({ formatId, kommandeure, kontext, bau, gefunden, ausgeschlossen, verfuegbar, fest = [], maxPreis = null, zukauf = 0, zukaufBudget = null, allgemein, hinweise, pool }, melde) {
    melde(tr('Kaufvorschläge werden berechnet …'));
    const erlaubt = (k) => kontext.erlaubt(k) && !ausgeschlossen.has(k);
    const vorschlaege = this.vorschlaegeCommander({ kontext: { ...bau.kontext, erlaubt }, bau, verfuegbar, maxPreis, gefunden, kommandeure, fest });
    const eingebaut = this.kaufeZu(bau, vorschlaege, zukauf, zukaufBudget);
    if (eingebaut.length && kontext.ident.length > 1) this.verteileStandard(bau);
    return this.ergebnis({ formatId, kommandeure, kontext, bau, vorschlaege, eingebaut, verfuegbar, gefunden: eingebaut.length ? await this.sucheKombos(kommandeure, bau, hinweise) : gefunden, hinweise, themen: allgemein?.themen ?? [], titel: kommandeure.map((k) => k.name.split(' // ')[0].split(',')[0]).join(' & '), statistikDecks: allgemein?.decks ?? 0, pool });
  }

  /** Baut das Deck und hält dabei die Regeln der Spielstärke für Combos ein. ausgeschlossen: Karten, die dafür weichen mussten */
  async baueGeprueft({ kontext, pool, verfuegbar, plaetze, formatId, fest = [], kommandeure, stufe, kombos = false, hinweise }) {
    const ausgeschlossen = new Set();
    let bau = this.baue(kontext, pool, verfuegbar, plaetze, formatId, fest, kommandeure);
    let gefunden = await this.sucheKombos(kommandeure, bau, hinweise);
    // Zwei-Karten-Kombos sind auf Stufe 2 nicht erwünscht und auf Stufe 3 nur, wenn sie erst spät im Spiel gelingen:
    // jeweils das schwächere Teil ersetzen und neu bauen.
    const zuStark = (v) => istZweierKombo(v) && stufe < 4 && (!STUFEN[stufe].zweierKombos || v.mana <= FRUEHE_KOMBO);
    for (let i = 0; i < 4 && !kombos && gefunden; i++) {
      const zweier = gefunden.drin.filter(zuStark);
      if (!zweier.length) break;
      for (const v of zweier) {
        const teile = v.ids.map((id) => this.bank.karte(id)).filter((k) => !kommandeure.includes(k) && !fest.includes(k));
        if (teile.length) ausgeschlossen.add(teile.sort((a, b) => kontext.plan.wert(a) - kontext.plan.wert(b))[0]);
      }
      bau = this.baue(kontext, pool.filter((k) => !ausgeschlossen.has(k)), verfuegbar, plaetze, formatId, fest, kommandeure);
      gefunden = await this.sucheKombos(kommandeure, bau, hinweise);
    }
    return { bau, gefunden, ausgeschlossen };
  }

  pruefeAnfuehrer(kommandeure, formatId) {
    const f = format(formatId);
    if (!f.kommandeur) throw new Error(tr`${f.name} hat keinen Commander.`);
    if (!kommandeure.length || kommandeure.some((k) => !k)) throw new Error(tr('Bitte zuerst einen Commander auswählen.'));
    if (f.kommandeur === 'oathbreaker') {
      const [eid, zauber] = kommandeure;
      if (kommandeure.length !== 2 || !istPlaneswalker(eid) || !/\b(Instant|Sorcery)\b/.test(zauber.typ) || [...zauber.ident].some((c) => !eid.ident.includes(c))) {
        throw new Error(tr('Oathbreaker braucht einen Planeswalker und einen Signature Spell in dessen Farben.'));
      }
      return;
    }
    for (const k of kommandeure) if (!darfAnfuehren(k, formatId)) throw new Error(tr`${anzeigename(k)} darf in ${f.name} kein Deck anführen.`);
    if (kommandeure.length === 2 && !passtZusammen(...kommandeure)) throw new Error(tr`${anzeigename(kommandeure[0])} und ${anzeigename(kommandeure[1])} dürfen nicht gemeinsam anführen.`);
    if (kommandeure.length > 2) throw new Error(tr('Höchstens zwei Commander sind erlaubt.'));
  }

  /** Wählt bis zu zwei zuverlässige Kombos, die komplett in der Sammlung liegen. */
  async komboKern(kommandeure, pool, kontext, hinweise) {
    // Die Kombo-Datenbank nimmt höchstens 600 Karten je Anfrage an: die bekanntesten zuerst.
    const auswahl = pool.filter((k) => !istLand(k)).sort((a, b) => (a.rang ?? 9e9) - (b.rang ?? 9e9)).slice(0, 600);
    let alle;
    try {
      alle = (await this.quellen.kombos(kommandeure, auswahl)).drin;
    } catch {
      hinweise.push(tr('Die Combo-Datenbank ist gerade nicht erreichbar. Das Deck wurde ohne gezielte Combo gebaut.'));
      return [];
    }
    const imPool = new Set(pool);
    const grenze = kontext.plan.begrenzt[0].max;
    const bewertet = alle
      .filter((v) => v.ids.length <= 3 && v.weitere.length === 0 && v.ergebnis.some((e) => /infinite|win the game/i.test(e)))
      .map((v) => {
        const teile = v.ids.map((id) => this.bank.karte(id)).filter((k) => !kommandeure.includes(k));
        const wert = teile.reduce((s, k) => s + kontext.plan.wert(k), 0) / (teile.length || 1);
        return { teile, punkte: wert + 14 * Math.log10(1 + v.beliebt) - 22 * teile.length + (teile.length < v.ids.length ? 18 : 0) };
      })
      .filter((v) => v.teile.length && v.teile.every((k) => imPool.has(k)) && v.teile.filter((k) => k.gc).length <= grenze)
      .sort((a, b) => b.punkte - a.punkte);
    if (!bewertet.length) {
      hinweise.push(tr('In deiner Sammlung steckt keine vollständige Combo für diesen Commander.'));
      return [];
    }
    const kern = new Set(bewertet[0].teile);
    const zweite = bewertet.slice(1).find((v) => new Set([...kern, ...v.teile]).size <= kern.size + 2 && v.teile.some((k) => !kern.has(k)) && [...new Set([...kern, ...v.teile])].filter((k) => k.gc).length <= grenze);
    zweite?.teile.forEach((k) => kern.add(k));
    return [...kern];
  }

  async sucheKombos(kommandeure, bau, hinweise) {
    const karten = [...bau.auswahl.karten.keys(), ...bau.laender.map(([l]) => l)];
    try {
      return await this.quellen.kombos(kommandeure, karten);
    } catch {
      const text = tr('Die Combo-Prüfung war nicht möglich (Combo-Datenbank nicht erreichbar).');
      if (!hinweise.includes(text)) hinweise.push(text);
      return null;
    }
  }

  // ---------- gemeinsamer Bau ----------

  baue(kontext, pool, verfuegbar, plaetze, formatId, fest = [], kommandeure = []) {
    let bau = this.baueEinmal(kontext, pool, verfuegbar, plaetze, formatId, fest, kommandeure);
    if (kontext.ident.length > 1) {
      // Was die Manabasis nicht hergibt, gehört nicht ins Deck: überfordernde Karten abwerten und neu bauen.
      // Turnierlisten geben ihre Farbverteilung selbst vor, dort bleibt die Auswahl unverändert.
      if (kontext.art === 'commander') {
        const quellen = zaehleQuellen(this.kartenliste(bau), kontext.ident);
        const { wert } = kontext.plan;
        const angepasst = { ...kontext, plan: { ...kontext.plan, wert: (k) => wert(k) - farbabzug(k, quellen, bau.groesse) } };
        bau = this.baueEinmal(angepasst, pool, verfuegbar, plaetze, formatId, fest, kommandeure);
      }
      this.verteileStandard(bau);
    }
    return bau;
  }

  baueEinmal(kontext, pool, verfuegbar, plaetze, formatId, fest, kommandeure) {
    const f = format(formatId);
    const kopien = (k) => Math.min(maxKopien(k, formatId), 60);
    const zauber = pool.filter((k) => !istLand(k)).map((k) => [k, Math.min(verfuegbar(k), kopien(k), kontext.art === 'turnier' ? 4 : 1)]);
    const laenderPool = pool.filter(istLand).map((k) => [k, verfuegbar(k)]);

    // Die Landzahl hängt von der Kurve ab und umgekehrt: zweimal rechnen genügt.
    const basis = kontext.landBasis;
    let anzahlLaender = Math.round(basis?.zahl ?? f.groesse * 0.37);
    let auswahl;
    for (let i = 0; i < 2; i++) {
      auswahl = stelleZusammen(kontext.plan, zauber, plaetze - anzahlLaender, fest);
      const formel = landzahl([...auswahl.karten, ...kommandeure.map((k) => [k, 1])], f.groesse);
      const neu = basis ? Math.round(basis.anteil * basis.zahl + (1 - basis.anteil) * formel) : formel;
      if (neu === anzahlLaender) break;
      anzahlLaender = neu;
      if (i === 1) auswahl = stelleZusammen(kontext.plan, zauber, plaetze - anzahlLaender, fest);
    }
    // Reicht die Sammlung nicht, füllen Standardländer auf; das Ergebnis weist die Lücke aus.
    const luecke = plaetze - anzahlLaender - auswahl.anzahl;
    const bau = { auswahl, fest: new Set(fest), luecke, anzahlLaender: anzahlLaender + luecke, laenderPool, groesse: f.groesse, formatId, kommandeure, kontext };
    this.setzeLaender(bau);
    return bau;
  }

  setzeLaender(bau) {
    const { kontext, kommandeure, formatId } = bau;
    const ergebnis = waehleLaender({
      anzahl: bau.anzahlLaender, ident: kontext.ident, zauber: [...bau.auswahl.karten, ...kommandeure.map((k) => [k, 1])],
      kandidaten: bau.laenderPool, beliebt: kontext.beliebt, groesse: bau.groesse, maxKopien: (l) => maxKopien(l, formatId),
    });
    bau.laender = ergebnis.laender;
    bau.standard = ergebnis.standard;
  }

  /** Alle Karten des Hauptdecks als [[karte, n]]. */
  kartenliste(bau, standard = bau.standard) {
    const basis = Object.entries(standard).filter(([, n]) => n > 0).map(([f, n]) => [this.bank.findeName(STANDARDLAND[f]), n]);
    return [...bau.auswahl.karten, ...bau.laender.map(([l, n]) => [l, n]), ...basis];
  }

  /** Verschiebt Standardländer zwischen den Farben, solange das Deck in der Simulation dadurch besser läuft. */
  verteileStandard(bau) {
    const { ident } = bau.kontext;
    const messe = (standard) => {
      const m = simuliere(this.kartenliste(bau, standard), { ident, kommandeur: bau.kommandeure[0] ?? null, spiele: ident.length > 3 ? 300 : 600, freierMulligan: bau.groesse >= 90 });
      return m ? m.manaGenutzt - 8 * m.farbprobleme + 3 * (m.kommandeurQuote ?? 0) : 0;
    };
    let beste = messe(bau.standard);
    for (let schritt = 0; schritt < 8; schritt++) {
      let neu = null;
      for (const von of ident) {
        if (!((bau.standard[von] ?? 0) > 1)) continue;
        for (const nach of ident) {
          if (nach === von) continue;
          const versuch = { ...bau.standard, [von]: bau.standard[von] - 1, [nach]: (bau.standard[nach] ?? 0) + 1 };
          const w = messe(versuch);
          if (w > beste + 0.03) [neu, beste] = [versuch, w];
        }
      }
      if (!neu) break;
      bau.standard = neu;
    }
  }

  // ---------- Vorschläge ----------

  vorschlaegeCommander({ kontext, bau, verfuegbar, maxPreis, gefunden, kommandeure, fest }) {
    const bezahlt = (k) => k.eur !== null && (maxPreis === null || k.eur <= maxPreis);
    const imDeck = new Set(bau.auswahl.karten.keys());
    const fremd = this.bank.karten.filter((k) => k.papier && !imDeck.has(k) && verfuegbar(k) === 0 && bezahlt(k) && kontext.erlaubt(k));
    const unantastbar = new Set(fest);
    const sinnvoll = sinnvollerTausch(kontext);
    const kopie = new Auswahl(kontext.plan);
    for (const [k, n] of bau.auswahl.karten) for (let i = 0; i < n; i++) kopie.aendere(k, 1);

    const liste = verbesserungen(kopie, fremd.filter((k) => !istLand(k) && (k.rang !== null || kontext.beliebt(k) > 0)), 24, { unantastbar, sinnvoll, mindestens: 5 })
      .map((v) => ({ karte: v.rein, ersetzt: v.raus, anzahl: 1, gewinn: v.gewinn, grund: kontext.grund(v.rein) }));

    // Kombos, denen genau eine Karte fehlt
    const bekannt = new Map(liste.map((v) => [v.karte, v]));
    for (const v of gefunden?.fast ?? []) {
      if (bau.formatId === 'commander' && kontext.plan.begrenzt[0].max === 0 && v.ids.length === 2) continue;
      const fehlt = v.ids.map((id) => this.bank.karte(id)).filter((k) => !imDeck.has(k) && !kommandeure.includes(k) && !bau.laender.some(([l]) => l === k));
      if (fehlt.length !== 1 || v.weitere.length || !fremd.includes(fehlt[0]) || v.beliebt < 200) continue;
      const [k] = fehlt;
      const partner = v.ids.filter((id) => id !== k.id).map((id) => anzeigename(this.bank.karte(id)));
      const text = tr`schließt Combo mit ${partner.join(' + ')} (${v.ergebnis.slice(0, 2).map((e) => (sprache() === 'de' ? kombotext.ergebnis(e) : e)).join(' · ')})`;
      if (bekannt.has(k)) bekannt.get(k).kombo ??= text;
      else if (liste.filter((x) => x.nurKombo).length < 6) {
        // Jede Combo-Karte bekommt einen eigenen Platz, und starke Karten müssen dafür nicht weichen.
        const raus = [...kopie.karten.keys()].filter((x) => imDeck.has(x) && !unantastbar.has(x) && !v.ids.includes(x.id) && (!x.gc || k.gc) && !istStaple(x))
          .sort((a, b) => kopie.verlust(a) - kopie.verlust(b))[0];
        if (!raus) continue;
        kopie.aendere(raus, -1);
        if (kopie.verboten(k)) {
          kopie.aendere(raus, 1);
          continue;
        }
        kopie.aendere(k, 1);
        const e = { karte: k, ersetzt: raus, anzahl: 1, gewinn: 10, grund: kontext.grund(k), kombo: text, nurKombo: true };
        bekannt.set(k, e);
        liste.push(e);
      }
    }
    return [...liste, ...this.landVorschlaege(kontext, bau, fremd)];
  }

  /** wert(land) für dieses Deck, dazu die Länder des Decks als [[land, wert]], das schwächste zuerst */
  landWerte(kontext, bau) {
    const { ident } = kontext;
    const bedarf = farbbedarf([...bau.auswahl.karten], ident);
    const summe = Object.values(bedarf).reduce((a, b) => a + b, 0) || 1;
    const wert = (l) => {
      const farben = [...landFarben(l, ident)];
      return landWert(l, ident, kontext.beliebt(l)) + (ident.length > 1 && farben.length ? 8 * (farben.reduce((s, f) => s + bedarf[f] / summe, 0) - farben.length / ident.length) : 0);
    };
    // Zuerst die schwächsten Sonderländer ersetzen, dann überzählige Standardländer.
    const weichen = bau.laender.map(([l]) => [l, wert(l)]);
    for (const [f, n] of Object.entries(bau.standard)) for (let i = 2; i < n; i++) weichen.push([this.bank.findeName(STANDARDLAND[f]), 2 + (n - i < 3 ? 14 : 0)]);
    return { wert, weichen: weichen.sort((a, b) => a[1] - b[1]) };
  }

  landVorschlaege(kontext, bau, fremd) {
    const { ident } = kontext;
    const anzahl = 6 + 4 * ident.length; // Je mehr Farben, desto wichtiger die Länder.
    if (!ident.length) return [];
    const { wert, weichen } = this.landWerte(kontext, bau);
    return fremd
      .filter((k) => istLand(k) && !istStandardland(k) && k.rang !== null)
      .map((l) => [l, wert(l)])
      .sort((a, b) => b[1] - a[1])
      .slice(0, anzahl)
      .map(([l, w], i) => weichen[i] && { karte: l, ersetzt: weichen[i][0], anzahl: 1, gewinn: w - weichen[i][1], grund: kontext.grund(l) || tr('bessere Manabasis'), land: true })
      .filter((v) => v && v.gewinn > 4);
  }

  /** Übernimmt die besten Vorschläge direkt ins Deck (innerhalb von Anzahl und Budget). */
  kaufeZu(bau, vorschlaege, anzahl, budget) {
    const eingebaut = [];
    let rest = budget ?? Infinity;
    for (const v of [...vorschlaege].sort((a, b) => b.gewinn - a.gewinn)) {
      if (eingebaut.length >= anzahl) break;
      const preis = (v.karte.eur ?? Infinity) * v.anzahl;
      if (v.nurKombo || preis > rest) continue;
      if (v.land) {
        const weg = bau.laender.find(([l]) => l === v.ersetzt);
        const farbe = Object.keys(STANDARDLAND).find((f) => STANDARDLAND[f] === v.ersetzt.name);
        if (weg) weg[1]--;
        else if (bau.standard[farbe] > 0) bau.standard[farbe]--;
        else continue;
        bau.laender = [...bau.laender.filter(([, n]) => n > 0), [v.karte, 1]];
      } else {
        if ((bau.auswahl.karten.get(v.ersetzt) ?? 0) < 1) continue;
        bau.auswahl.aendere(v.ersetzt, -1);
        bau.auswahl.aendere(v.karte, 1);
      }
      rest -= preis;
      v.eingebaut = true;
      eingebaut.push(v);
    }
    return eingebaut;
  }

  // ---------- 60-Karten-Formate ----------

  async ladeArchetypen(formatId, melde) {
    const f = format(formatId);
    if (!f.turnier) throw new Error(tr`Für ${f.name} gibt es keinen automatischen Deckbauer.`);
    // Übersicht und Bau müssen denselben Stand sehen, deshalb gilt er einige Stunden unverändert.
    let s = this.archetypSpeicher.get(f.turnier);
    if (!s || s.stand !== this.bank.stand || Date.now() - s.zeit > 6 * 3600 * 1000) {
      const listen = await this.quellen.turnierlisten(f.turnier, melde);
      melde?.(tr('Archetypen werden erkannt …'));
      const typen = archetypen(listen, this.bank);
      const voll = listen.map((d) => ({ karten: [...d.haupt].map(([id, n]) => [this.bank.karte(id), n]), sideKarten: [...d.side].map(([id, n]) => [this.bank.karte(id), n]) }));
      s = {
        stand: this.bank.stand, zeit: Date.now(), typen, listen: listen.length,
        gesamt: new Map([...zusammenfassen(voll, 'haupt', (d) => d.karten)].map(([k, e]) => [k, e.anteil])),
        side: zusammenfassen(voll, 'side', (d) => d.sideKarten),
        von: listen.map((d) => d.datum).sort()[0], bis: listen.map((d) => d.datum).sort().at(-1),
      };
      this.archetypSpeicher.set(f.turnier, s);
    }
    return s;
  }

  /** Übersicht: welche Turnierdecks sind mit der Sammlung am ehesten spielbar? */
  async archetypUebersicht({ format: formatId, nurFreie = false }, melde = () => {}) {
    const f = format(formatId);
    const s = await this.ladeArchetypen(formatId, melde);
    const verfuegbar = this.verfuegbarkeit(nurFreie);
    const erlaubt = (k) => legalitaet(k, formatId) !== 'nein';
    const typen = [];
    for (const a of s.typen) {
      const d = deckung(a, verfuegbar, erlaubt);
      const anzahlErlaubt = a.vorlage.karten.reduce((x, [k, n]) => x + (erlaubt(k) ? n : 0), 0);
      if (f.fremd && anzahlErlaubt / d.summe < 0.5) continue;
      typen.push({
        id: a.id, name: a.name, farben: a.farben, anteil: a.anteil, decks: a.decks, besterPlatz: a.besterPlatz === 999 ? null : a.besterPlatz,
        deckung: d.anteil, da: d.da, summe: d.summe, fehlKosten: d.kosten, kern: a.kern.slice(0, 4).map((k) => ({ name: anzeigename(k), druck: k.muster ?? k.druck, da: verfuegbar(k) > 0 })),
      });
    }
    if (!typen.length) throw new Error(tr`Für ${f.name} passt keine der vorhandenen Turnierlisten.`);
    return { typen: typen.sort((a, b) => b.deckung - a.deckung), listen: s.listen, von: s.von, bis: s.bis, quelle: f.fremd ? format(f.turnier).name : null };
  }

  async baueTurnier({ format: formatId, archetyp: archetypId, nurFreie = false, maxPreis = null, zukauf = 0, zukaufBudget = null }, melde = () => {}) {
    const f = format(formatId);
    const s = await this.ladeArchetypen(formatId, melde);
    const a = s.typen.find((t) => t.id === archetypId);
    if (!a) throw new Error(tr('Dieser Archetyp ist nicht mehr aktuell. Bitte die Übersicht neu laden.'));
    melde(tr('Deck wird zusammengestellt …'));
    const kontext = planTurnier({ bank: this.bank, formatId, archetyp: a, gesamt: s.gesamt });
    const verfuegbar = this.verfuegbarkeit(nurFreie);
    const pool = this.besessen(verfuegbar, kontext.erlaubt);
    const bau = this.baue(kontext, pool, verfuegbar, f.groesse, formatId);
    const vorschlaege = this.vorschlaegeTurnier(a, kontext, bau, verfuegbar, maxPreis);
    const eingebaut = this.kaufeTurnierZu(bau, vorschlaege, zukauf, zukaufBudget);
    const d = deckung(a, verfuegbar, kontext.erlaubt);
    const side = f.side ? this.sideboard({ a, s, bau, pool, verfuegbar, formatId, farben: a.farben }) : [];
    vorschlaege.push(...this.sideVorschlaege(a, kontext, bau, side, verfuegbar, maxPreis));
    const hinweise = [];
    if (f.fremd) hinweise.push(tr`Für ${f.name} gibt es keine eigenen Turnierdaten. Vorlage sind ${format(f.turnier).name}-Decks, nicht legale Karten wurden ersetzt.`);
    if (d.anteil < 0.5 && bau.luecke <= 4) hinweise.push(tr`Du besitzt ${d.da} von ${d.summe} Karten der Turnierliste. Mit so vielen Ersatzkarten ist das Deck spielbar, aber deutlich schwächer als das Original. Die Einkaufsliste zeigt, was am meisten bringt.`);
    return {
      ...this.ergebnis({ formatId, kommandeure: [], kontext, bau, vorschlaege, eingebaut, verfuegbar, gefunden: null, hinweise, themen: [], titel: a.name, statistikDecks: a.decks, pool: pool.length, side }),
      turnier: { event: a.vorlage.event, datum: a.vorlage.datum, platz: a.vorlage.platz, deckung: d.anteil, da: d.da, summe: d.summe, kosten: d.kosten },
    };
  }

  /** Fehlende Karten der Turnierliste, wichtigste zuerst, jeweils mit der Ersatzkarte, die dafür weicht. */
  vorschlaegeTurnier(a, kontext, bau, verfuegbar, maxPreis) {
    const soll = new Map(a.vorlage.karten);
    const weichen = [];
    for (const [k, n] of bau.auswahl.karten) {
      const zuviel = n - (soll.get(k) ?? 0);
      for (let i = 0; i < zuviel; i++) weichen.push([k, bau.auswahl.wert(k)]);
    }
    weichen.sort((x, y) => x[1] - y[1]);
    const landWeichen = [];
    for (const [l, n] of bau.laender) for (let i = soll.get(l) ?? 0; i < n; i++) landWeichen.push(l);
    for (const [f, n] of Object.entries(bau.standard)) {
      const k = this.bank.findeName(STANDARDLAND[f]);
      for (let i = soll.get(k) ?? 0; i < n; i++) landWeichen.push(k);
    }
    return deckung(a, verfuegbar, kontext.erlaubt).fehlt
      .filter((x) => x.erlaubt && (maxPreis === null || (x.karte.eur ?? Infinity) <= maxPreis))
      .sort((x, y) => kontext.plan.wert(y.karte) - kontext.plan.wert(x.karte))
      .map((x) => {
        const land = istLand(x.karte);
        const raus = (land ? landWeichen : weichen).splice(0, x.anzahl).map((w) => (land ? w : w[0]));
        return { karte: x.karte, anzahl: x.anzahl, ersetzt: raus[0] ?? null, ersetztAlle: raus, gewinn: kontext.plan.wert(x.karte), grund: kontext.grund(x.karte), land };
      });
  }

  kaufeTurnierZu(bau, vorschlaege, anzahl, budget) {
    const eingebaut = [];
    let rest = budget ?? Infinity;
    let karten = 0;
    for (const v of vorschlaege) {
      const preis = (v.karte.eur ?? Infinity) * v.anzahl;
      if (karten + v.anzahl > anzahl || preis > rest || v.ersetztAlle.length < v.anzahl) continue;
      for (const raus of v.ersetztAlle) {
        if (!v.land) bau.auswahl.aendere(raus, -1);
        else if (istStandardland(raus)) bau.standard[Object.keys(STANDARDLAND).find((f) => STANDARDLAND[f] === raus.name)]--;
        else bau.laender.find(([l]) => l === raus)[1]--;
      }
      if (v.land) {
        const schon = bau.laender.find(([l]) => l === v.karte);
        if (schon) schon[1] += v.anzahl;
        else bau.laender.push([v.karte, v.anzahl]);
        bau.laender = bau.laender.filter(([, n]) => n > 0);
      } else for (let i = 0; i < v.anzahl; i++) bau.auswahl.aendere(v.karte, 1);
      karten += v.anzahl;
      rest -= preis;
      v.eingebaut = true;
      eingebaut.push(v);
    }
    return eingebaut;
  }

  sideboard({ a, s, bau, pool, verfuegbar, formatId, farben }) {
    const eigen = zusammenfassen(a.listen.map((d) => ({ side: [...d.side].map(([id, n]) => [this.bank.karte(id), n]) })), 'side', (d) => d.side);
    const punkte = (k) => (eigen.get(k)?.anteil ?? 0) + 0.5 * (s.side.get(k)?.anteil ?? 0);
    const side = [];
    let rest = format(formatId).side;
    for (const k of pool.filter((x) => !istLand(x) && bezahlbar(x, farben) && punkte(x) >= 0.02).sort((x, y) => punkte(y) - punkte(x))) {
      const imHaupt = bau.auswahl.karten.get(k) ?? 0;
      const wunsch = Math.round((eigen.get(k) ?? s.side.get(k)).kopien);
      const n = Math.min(rest, wunsch, verfuegbar(k) - imHaupt, maxKopien(k, formatId) - imHaupt);
      if (n <= 0) continue;
      side.push([k, n]);
      rest -= n;
      if (!rest) break;
    }
    return side;
  }

  /** Was dem Sideboard der Vorlage noch fehlt. */
  sideVorschlaege(a, kontext, bau, side, verfuegbar, maxPreis) {
    const hat = new Map(side);
    return [...a.vorlage.side]
      .map(([id, n]) => [this.bank.karte(id), n])
      .map(([k, n]) => ({ karte: k, anzahl: n - Math.max(hat.get(k) ?? 0, Math.min(n, verfuegbar(k) - (bau.auswahl.karten.get(k) ?? 0))), ersetzt: null, gewinn: 0, grund: tr('Sideboard der Turnierliste'), side: true }))
      .filter((v) => v.anzahl > 0 && kontext.erlaubt(v.karte) && (maxPreis === null || (v.karte.eur ?? Infinity) <= maxPreis));
  }

  // ---------- Vorschläge für ein bestehendes Deck ----------

  /** Bauplan, nach dem ein vorhandenes Commander-Deck beurteilt wird */
  async commanderKontext(formatId, kommandeure, haupt, hinweise, melde = () => {}) {
    this.pruefeAnfuehrer(kommandeure, formatId);
    melde(tr('Deckstatistik wird geladen …'));
    const st = await this.statistik(kommandeure, null);
    hinweise.push(...st.hinweise);
    return planCommander({ bank: this.bank, formatId, kommandeure, statistik: st.allgemein, themenStatistik: null, stufe: stufeVon([...kommandeure, ...haupt.map(([k]) => k)]) });
  }

  /** Ein vorhandenes Hauptdeck in der Form, mit der Optimierer und Manabasis rechnen */
  bauAus(formatId, kontext, haupt) {
    const auswahl = new Auswahl(kontext.plan);
    for (const [k, n] of haupt) if (!istLand(k)) for (let i = 0; i < n; i++) auswahl.aendere(k, 1);
    const laender = haupt.filter(([k]) => istLand(k) && !istStandardland(k));
    const standard = Object.fromEntries(Object.entries(STANDARDLAND).map(([c, name]) => [c, haupt.filter(([k]) => k.name === name).reduce((s, [, n]) => s + n, 0)]).filter(([, n]) => n));
    return { auswahl, laender, standard, formatId, kontext };
  }

  /** Game Changer und fertige Combos hat der Spieler bewusst im Deck; sie weichen für keinen Vorschlag. */
  gewollte(haupt, gefunden) {
    return haupt.map(([k]) => k).filter((k) => k.gc || gefunden?.drin.some((v) => v.ids.includes(k.id)));
  }

  /** Alles, was nötig ist, um einzelne Karten für ein gespeichertes Commander-Deck zu beurteilen */
  async bereiteDeck(deck) {
    const hinweise = [];
    const haupt = zonenliste(deck, 'haupt', this.bank);
    const kommandeure = zonenliste(deck, 'kommandeur', this.bank).map(([k]) => k);
    const kontext = await this.commanderKontext(deck.format, kommandeure, haupt, hinweise);
    const bau = this.bauAus(deck.format, kontext, haupt);
    const gefunden = await this.sucheKombos(kommandeure, bau, hinweise);
    return { format: format(deck.format), kommandeure, haupt, kontext, bau, fest: new Set(this.gewollte(haupt, gefunden)), hinweise };
  }

  async vorschlaegeFuerDeck({ deck, maxPreis = null }, melde = () => {}) {
    const f = format(deck.format);
    const zone = (z) => zonenliste(deck, z, this.bank);
    const haupt = zone('haupt');
    if (haupt.reduce((s, [, n]) => s + n, 0) < 20) throw new Error(tr('Für Vorschläge braucht das Deck mindestens 20 Karten.'));
    const verfuegbar = this.verfuegbarkeit(false);
    const hinweise = [];
    let kontext;
    let kommandeure = [];
    let archetyp = null;
    if (f.kommandeur) {
      kommandeure = zone('kommandeur').map(([k]) => k);
      kontext = await this.commanderKontext(deck.format, kommandeure, haupt, hinweise, melde);
    } else {
      const s = await this.ladeArchetypen(deck.format, melde);
      const eigene = new Map(haupt);
      const naehe = (a) => [...a.karten].reduce((x, [k, e]) => x + (istLand(k) ? 0 : Math.min(eigene.get(k) ?? 0, e.anteil * e.kopien)), 0);
      archetyp = s.typen.reduce((b, a) => (naehe(a) > naehe(b) ? a : b));
      const farben = deckFarben(haupt);
      kontext = planTurnier({ bank: this.bank, formatId: deck.format, archetyp: { ...archetyp, farben: farben || archetyp.farben }, gesamt: s.gesamt });
      hinweise.push(tr`Verglichen mit dem ähnlichsten Turnierdeck: ${archetyp.name}.`);
    }
    melde(tr('Verbesserungen werden gesucht …'));
    const bau = this.bauAus(deck.format, kontext, haupt);
    const { auswahl } = bau;
    const imDeck = new Set(haupt.map(([k]) => k));
    const frei = (k) => verfuegbar(k) - (haupt.find(([x]) => x === k)?.[1] ?? 0);

    // Erst das, was schon in der Sammlung liegt, dann mögliche Käufe.
    const kopie = new Auswahl(kontext.plan);
    for (const [k, n] of auswahl.karten) for (let i = 0; i < n; i++) kopie.aendere(k, 1);
    const eigene = this.besessen(verfuegbar, (k) => !istLand(k) && kontext.erlaubt(k) && !imDeck.has(k) && frei(k) > 0 && (!f.kommandeur || kontext.bewaehrt(k)));
    const gefunden = kommandeure.length ? await this.sucheKombos(kommandeure, bau, hinweise) : null;
    const fest = kommandeure.length ? this.gewollte(haupt, gefunden) : [];
    const ausSammlung = verbesserungen(kopie, eigene, 15, f.kommandeur ? { unantastbar: new Set(fest), sinnvoll: sinnvollerTausch(kontext), mindestens: 5 } : {}).map((v) => ({ karte: v.rein, ersetzt: v.raus, anzahl: 1, gewinn: v.gewinn, grund: kontext.grund(v.rein) }));
    const kaufen = f.kommandeur
      ? this.vorschlaegeCommander({ kontext, bau, verfuegbar, maxPreis, gefunden, kommandeure, fest })
      : this.vorschlaegeTurnier({ ...archetyp, vorlage: { ...archetyp.vorlage, karten: archetyp.vorlage.karten.map(([k, n]) => [k, n - (imDeck.has(k) ? Math.min(n, haupt.find(([x]) => x === k)[1]) : 0)]).filter(([, n]) => n > 0) } }, kontext, bau, verfuegbar, maxPreis);
    return { ausSammlung: ausSammlung.map((v) => this.vorschlagAnsicht(v)), kaufen: kaufen.map((v) => this.vorschlagAnsicht(v)), hinweise };
  }

  // ---------- Ausgabe ----------

  /** ersetzt: alle Karten, die für den Vorschlag weichen, als [{ karte, name, druck, anzahl }] */
  vorschlagAnsicht(v) {
    const weichen = Map.groupBy(v.ersetztAlle ?? (v.ersetzt ? [v.ersetzt] : []), (k) => k);
    return {
      karte: v.karte.id, name: anzeigename(v.karte), druck: v.karte.muster ?? v.karte.druck, typ: v.karte.typ, kosten: v.karte.kosten, mw: v.karte.mw, preis: v.karte.eur, anzahl: v.anzahl,
      ersetzt: [...weichen].map(([k, l]) => ({ karte: k.id, name: anzeigename(k), druck: k.muster ?? k.druck, anzahl: l.length })), grund: v.grund, kombo: v.kombo ?? null, rollen: v.karte.rollen, land: Boolean(v.land), side: Boolean(v.side), gc: v.karte.gc, eingebaut: Boolean(v.eingebaut),
    };
  }

  ergebnis({ formatId, kommandeure, kontext, bau, vorschlaege, eingebaut, verfuegbar, gefunden, hinweise, themen, titel, statistikDecks, pool, side = [] }) {
    const haupt = this.kartenliste(bau);
    const eintrag = (zone) => ([k, n]) => ({
      karte: k.id, anzahl: n, zone, grund: zone === 'haupt' && !istStandardland(k) ? kontext.grund(k) : '', fehlt: Math.max(0, n - verfuegbar(k)), kombo: bau.fest.has(k),
    });
    if (bau.luecke > 0) hinweise.push(tr`Für dieses Deck fehlen deiner Sammlung ${bau.luecke} passende Karten. Die Lücke ist mit Standardländern gefüllt.${bau.luecke > 4 ? tr(' So ist das Deck noch nicht spielbar; das wird es erst') : tr(' Besser wird es')} mit den Kaufvorschlägen.`);
    const analyse = analysiere({ haupt, kommandeure, groesse: format(formatId).groesse, kombos: gefunden });
    const sonder = bau.laender.reduce((s, [, n]) => s + n, 0);
    if (kontext.ident.length > 1 && analyse.simulation?.farbprobleme > 0.2) {
      hinweise.push(tr`Schwachstelle Manabasis: Nur ${sonder} von ${analyse.laender} Ländern sind Nichtstandardländer. In Zug 4 fehlt für ${Math.round(analyse.simulation.farbprobleme * 100)} % der Handkarten, die du sonst bezahlen könntest, die passende Manafarbe. Bessere Länder sind hier der wirksamste Kauf.`);
    }
    return {
      titel, format: formatId, hinweise, themen, statistikDecks, pool,
      profil: [...new Set(kontext.profil.themen(8))].slice(0, 6),
      karten: [...kommandeure.map((k) => [k, 1]).map(eintrag('kommandeur')), ...haupt.map(eintrag('haupt')), ...side.map(eintrag('side'))],
      analyse,
      kombos: (gefunden?.drin ?? []).slice(0, 12).map((v) => ({ ids: v.ids, weitere: v.weitere, ergebnis: v.ergebnis, text: v.text })),
      vorschlaege: vorschlaege.map((v) => this.vorschlagAnsicht(v)),
      eingebaut: eingebaut.length,
    };
  }
}

module.exports = { Deckbauer };
