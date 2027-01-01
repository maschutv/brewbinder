// Macht aus einer Folge erkannter Kamerabilder eine Liste gescannter Karten: Jede Karte zählt einmal, solange sie im Bild liegt.

const SOFORT = 0.16; // So weit muss die beste Karte vor der zweitbesten liegen, damit ein einziges Bild reicht.
const ZWEIMAL = 0.09; // Darunter zählt sie erst, wenn zwei Bilder nacheinander dasselbe sagen.
const MINDESTENS = 0.5;
const WEG_BILDER = 3; // Erst wenn eine Karte so oft und so lange fehlt, kann dieselbe noch einmal kommen.
const WEG_MS = 900;
const EDITION_SICHER = 0.1;
const EDITION_VERSUCHE = 4;
const SPRACHE_SICHER = 0.07;
const SPRACHE_VERSUCHE = 4;

class Ablauf {
  /** sprache: 'auto' (Deutsch oder Englisch erkennen) oder fest; ersatz: gilt bei 'auto', bis die Sprache erkannt ist */
  constructor({ sprache = 'en', ersatz = 'en', jetzt = Date.now } = {}) {
    Object.assign(this, { jetzt, ersatz, eintraege: [], laufnummer: 0, aktuell: null, vermutung: null, einstellung: { sprache } });
  }

  /** r: Ergebnis der Erkennung oder null; einzeln: ein bewusst aufgenommenes Foto statt des laufenden Kamerabilds. Liefert { art, eintrag }. */
  sieh(r, { einzeln = false } = {}) {
    const zeit = this.jetzt();
    if (einzeln) this.aktuell = this.vermutung = null;
    const da = this.aktuell;
    if (da && r?.karte === da.karte) {
      da.gesehen = zeit;
      da.fehlt = 0;
      this.vermutung = null;
      return { art: 'gleich', eintrag: da.eintrag };
    }
    const gut = r?.karte && r.wert >= MINDESTENS && r.vorsprung >= ZWEIMAL;
    if (gut && (r.vorsprung >= SOFORT || this.vermutung === r.karte || einzeln)) {
      const auto = this.einstellung.sprache === 'auto';
      const eintrag = { nr: ++this.laufnummer, karte: r.karte, druck: r.ausgaben[0], ausgaben: r.ausgaben, foils: r.foils ?? [], anzahl: 1, foil: 'normal', sprache: auto ? this.ersatz : this.einstellung.sprache, zustand: 'near_mint', text: { abstand: auto ? -1 : 1, versuche: 0 }, edition: { abstand: r.ausgaben.length > 1 ? -1 : 1, versuche: 0 } };
      this.eintraege.push(eintrag);
      this.aktuell = { karte: r.karte, eintrag, gesehen: zeit, fehlt: 0 };
      this.vermutung = null;
      return { art: 'neu', eintrag };
    }
    this.vermutung = gut ? r.karte : null;
    if (da && ++da.fehlt >= WEG_BILDER && zeit - da.gesehen >= WEG_MS) this.aktuell = null;
    return { art: 'nichts', eintrag: null };
  }

  /** Soll für diesen Eintrag noch ein Bild auf die Edition geprüft werden? */
  editionOffen(e) {
    return this.eintraege.includes(e) && !e.vonHand && e.edition.abstand < EDITION_SICHER && e.edition.versuche < EDITION_VERSUCHE;
  }

  /** Ergebnis eines Editionsvergleichs; es zählt das Bild mit dem klarsten Ergebnis. Liefert true, wenn sich etwas geändert hat. */
  edition(e, r) {
    e.edition.versuche++;
    if (e.vonHand || !r || r.abstand <= e.edition.abstand) return false;
    e.edition.abstand = r.abstand;
    e.druck = r.id;
    return true;
  }

  /** Der Nutzer sagt nach dem Scannen, ob die Karte ein Foil ist. Kommen dadurch andere Drucke infrage, ist die Edition wieder offen. */
  setzeFoil(e, foil) {
    e.foil = foil ? 'foil' : 'normal';
    const [vorher, liste] = foil ? [e.ausgaben, e.foils] : [e.foils, e.ausgaben];
    if (e.vonHand || !liste.length || (liste.length === vorher.length && liste.every((id) => vorher.includes(id)))) return;
    if (!liste.includes(e.druck)) [e.druck] = liste;
    e.edition = { abstand: liste.length > 1 ? -1 : 1, versuche: 0 };
  }

  sicher(e) {
    return Boolean(e.vonHand) || e.edition.abstand >= EDITION_SICHER;
  }

  spracheOffen(e) {
    return this.eintraege.includes(e) && e.text.abstand < SPRACHE_SICHER && e.text.versuche < SPRACHE_VERSUCHE;
  }

  /** Ergebnis eines Sprachvergleichs { sprache, abstand } oder null; auch hier zählt das klarste Bild. */
  spracheErkannt(e, r) {
    e.text.versuche++;
    if (!r || r.abstand <= e.text.abstand) return;
    e.text.abstand = r.abstand;
    e.sprache = r.sprache ?? this.ersatz;
  }

  spracheSicher(e) {
    return e.text.abstand >= SPRACHE_SICHER;
  }

  finde(nr) {
    return this.eintraege.find((e) => e.nr === nr) ?? null;
  }

  aendere(nr, neu) {
    const e = this.finde(nr);
    if (!e) return null;
    if (neu.druck !== undefined) e.vonHand = true;
    if (neu.sprache !== undefined) e.text.abstand = 1;
    return Object.assign(e, neu);
  }

  entferne(nr) {
    this.eintraege = this.eintraege.filter((e) => e.nr !== nr);
  }

  get anzahl() {
    return this.eintraege.reduce((s, e) => s + e.anzahl, 0);
  }
}

module.exports = { Ablauf };
