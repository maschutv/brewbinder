// Echte Spieldaten für den Deckbauer:
//  - EDHREC: welche Karten werden mit einem Kommandeur gespielt?
//  - MTGO: Turnierlisten der 60-Karten-Formate
//  - Commander Spellbook: Kombos

const { hole } = require('./netz.js');
const { tr } = require('./sprache.js');
const { normal } = require('./text.js');

const TAG = 86400000;

const slug = (name) => normal(name.split(' // ')[0]).replace(/[',.!?"():&]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

class Quellen {
  constructor(bank, speicher) {
    this.bank = bank;
    this.speicher = speicher;
  }

  /**
   * Statistik zu einem Kommandeur (oder Paar), optional für ein Thema.
   * Liefert null, wenn EDHREC zu dieser Kombination nichts hat.
   */
  async edhrec(kommandeure, thema = null) {
    const s = kommandeure.map((k) => slug(k.name)).sort().join('-');
    const pfad = thema ? `${s}/${slug(thema)}` : s;
    const roh = await this.speicher.hole(`edhrec:2:${pfad}`, 7 * TAG, async () => {
      let d;
      try {
        d = await (await hole(`https://json.edhrec.com/pages/commanders/${pfad}.json`)).json();
      } catch (f) {
        // Der Server meldet unbekannte Seiten mit 403/404. Das ist ein gültiges „gibt es nicht“.
        if (f.status === 403 || f.status === 404) return { leer: true };
        throw f;
      }
      const listen = d.container?.json_dict?.cardlists;
      if (!listen) return { leer: true };
      const karten = {};
      for (const c of listen.flatMap((l) => l.cardviews)) {
        if (c.potential_decks) karten[c.name] = [c.num_decks / c.potential_decks, c.synergy ?? 0];
      }
      return {
        decks: d.container.json_dict.card?.num_decks ?? 0,
        karten,
        typen: Object.fromEntries(['creature', 'instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker', 'land'].map((t) => [t, d[t] ?? 0])),
        themen: (d.panels?.taglinks ?? []).slice(0, 14).map((t) => ({ slug: t.slug, name: t.value, decks: t.count })),
      };
    });
    return this.statistikAus(roh);
  }

  /** Die Statistik, falls sie schon einmal geladen wurde; undefined, wenn nicht oder vor über zwei Monaten. */
  edhrecGemerkt(kommandeure) {
    const roh = this.speicher.gemerkt(`edhrec:2:${kommandeure.map((k) => slug(k.name)).sort().join('-')}`, 60 * TAG);
    return roh === undefined ? undefined : this.statistikAus(roh);
  }

  statistikAus(roh) {
    if (roh.leer) return null;
    const karten = new Map();
    for (const [name, [anteil, synergie]] of Object.entries(roh.karten)) {
      const k = this.bank.findeName(name);
      if (k) karten.set(k.id, { anteil, synergie });
    }
    return { decks: roh.decks, typen: roh.typen, themen: roh.themen, karten };
  }

  /** Aktuelle Turnierlisten eines Formats: [{ datum, event, liga, platz, haupt: Map, side: Map }] */
  async turnierlisten(mtgoFormat, melde = () => {}, anzahl = 22) {
    const jetzt = new Date();
    const pfade = [];
    for (const zurueck of [0, 1]) {
      const m = new Date(Date.UTC(jetzt.getUTCFullYear(), jetzt.getUTCMonth() - zurueck, 1));
      const mm = `${m.getUTCFullYear()}/${String(m.getUTCMonth() + 1).padStart(2, '0')}`;
      const alle = await this.speicher.hole(`mtgo:monat:${mm}`, TAG / 2, async () => {
        const html = await (await hole(`https://www.mtgo.com/decklists/${mm}`)).text();
        return [...new Set([...html.matchAll(/href="(\/decklist\/[a-z0-9-]+)"/g)].map((t) => t[1]))];
      });
      pfade.push(...alle.filter((p) => p.startsWith(`/decklist/${mtgoFormat}-`)));
      if (pfade.length >= anzahl * 1.5) break;
    }
    const datum = (p) => p.match(/(\d{4}-\d{2}-\d{2})/)?.[1] ?? '';
    // Turniere sagen mehr aus als Ligen (dort werden nur ausgewählte Listen veröffentlicht).
    const istLiga = (p) => /-league-/.test(p);
    const neueste = pfade.sort((a, b) => datum(b).localeCompare(datum(a)));
    const auswahl = [...neueste.filter((p) => !istLiga(p)).slice(0, anzahl - 6), ...neueste.filter(istLiga)].slice(0, anzahl);
    const events = new Map();
    const offen = [...auswahl];
    // Die MTGO-Seite ist zeitweise sehr langsam: nach einer Weile genügt, was schon da ist. Der Rest kommt beim nächsten Mal dazu.
    let schluss = false;
    const geduld = new Promise((fertig) => {
      const beginn = Date.now();
      const uhr = setInterval(() => {
        const dauer = Date.now() - beginn;
        if (!schluss && !(dauer > 12000 && events.size >= 12) && !(dauer > 40000 && events.size >= 6)) return;
        schluss = true;
        clearInterval(uhr);
        fertig();
      }, 500);
    });
    const arbeite = async () => {
      for (let p = offen.shift(); p && !schluss; p = offen.shift()) {
        try {
          // Manche Seiten sind (noch) leer; die werden nur einen Tag lang nicht erneut abgefragt.
          const event = await this.speicher.hole(`mtgo:event:1:${p}`, (w) => (w.leer ? TAG : 3650 * TAG), () => this.ladeEvent(p));
          if (!event.leer) events.set(p, event);
        } catch {
          // Ein fehlendes Einzelturnier ist unkritisch.
        }
        melde(tr`Turnierdecks werden geladen … ${auswahl.length - offen.length} von ${auswahl.length}`);
      }
    };
    await Promise.race([Promise.all(Array.from({ length: 4 }, arbeite)), geduld]);
    schluss = true;
    const decks = [];
    for (const p of auswahl) {
      const event = events.get(p);
      if (!event) continue;
      for (const d of event.decks) decks.push({ datum: event.datum, event: event.name, liga: istLiga(p), platz: d.platz, haupt: this.namenZuKarten(d.haupt), side: this.namenZuKarten(d.side) });
    }
    if (!decks.length) throw new Error(tr('Es konnten keine Turnierlisten geladen werden.'));
    return decks;
  }

  async ladeEvent(pfad) {
    const html = await (await hole(`https://www.mtgo.com${pfad}`, { zeitlimit: 15000 })).text();
    const roh = html.match(/MTGO\.decklists\.data = (\{.*\});/)?.[1];
    const j = roh ? JSON.parse(roh) : null;
    if (!j?.decklists?.length) return { leer: true };
    const platz = new Map((j.final_rank ?? j.standings ?? []).map((r) => [r.loginid, Number(r.rank)]));
    const liste = (karten) => {
      const m = {};
      for (const c of karten ?? []) m[c.card_attributes.card_name] = (m[c.card_attributes.card_name] ?? 0) + Number(c.qty);
      return m;
    };
    return {
      name: j.description ?? j.name, datum: (j.starttime ?? j.publish_date ?? '').slice(0, 10),
      decks: j.decklists.map((d) => ({ platz: platz.get(d.loginid) ?? null, haupt: liste(d.main_deck), side: liste(d.sideboard_deck) })),
    };
  }

  namenZuKarten(liste) {
    const m = new Map();
    for (const [name, n] of Object.entries(liste)) {
      const k = this.bank.findeName(name);
      if (k) m.set(k.id, (m.get(k.id) ?? 0) + n);
    }
    return m;
  }

  /** Kombos, die sich aus den Karten ergeben, und solche, denen genau eine Karte fehlt. */
  async kombos(kommandeure, karten) {
    const eintrag = (k) => ({ card: k.name, quantity: 1 });
    const anfrage = { commanders: kommandeure.map(eintrag), main: karten.map(eintrag) };
    const schluessel = `kombo:1:${[kommandeure, karten].map((l) => l.map((k) => k.id).sort().join(',')).join(';')}`;
    const roh = await this.speicher.hole(schluessel, 14 * TAG, async () => {
      const { results: r } = await (await hole('https://backend.commanderspellbook.com/find-my-combos?limit=300', { methode: 'POST', json: anfrage, zeitlimit: 60000 })).json();
      const kurz = (v) => ({
        id: v.id, karten: v.uses.map((u) => u.card.name), weitere: (v.requires ?? []).map((x) => x.template?.name ?? '').filter(Boolean),
        ergebnis: v.produces.map((p) => p.feature.name), beliebt: v.popularity ?? 0, stufe: v.bracketTag, text: v.description, mana: v.manaValueNeeded ?? 0,
      });
      return { drin: (r.included ?? []).map(kurz), fast: (r.almostIncluded ?? []).map(kurz) };
    });
    const mitIds = (l) => l.map((v) => ({ ...v, ids: v.karten.map((n) => this.bank.findeName(n)?.id ?? null) })).filter((v) => v.ids.every(Boolean)).sort((a, b) => b.beliebt - a.beliebt);
    return { drin: mitIds(roh.drin), fast: mitIds(roh.fast) };
  }
}

module.exports = { Quellen, slug };
