// Karten mit dem Handy scannen: verbindet Webserver, Bilderkennung und die Liste der gescannten Karten.

const crypto = require('node:crypto');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { tr, sprache } = require('../kern/sprache.js');
const { liesJson, schreibeJson } = require('../kern/speicher.js');
const { Ablauf } = require('./ablauf.js');
const { qr } = require('./qr.js');
const { starteServer, adressen, seitenstand } = require('./server.js');
const zert = require('./zertifikat.js');

const SPRACHEN = { de: 'Deutsch', en: 'English', fr: 'Français', it: 'Italiano', es: 'Español', pt: 'Português', ja: '日本語', ko: '한국어', ru: 'Русский', zhs: '简体中文', zht: '繁體中文' };

/** Ein Arbeitsfaden mit Frage und Antwort */
class Helfer {
  constructor(workerData) {
    this.offen = new Map();
    this.nr = 0;
    this.w = new Worker(path.join(__dirname, 'arbeiter.js'), { workerData });
    this.w.on('message', ({ nr, wert, fehler }) => {
      const [gut, schlecht] = this.offen.get(nr);
      this.offen.delete(nr);
      if (fehler) schlecht(new Error(fehler));
      else gut(wert);
    });
    this.w.on('error', (f) => this.brichAb(f));
  }

  frage(art, daten) {
    return new Promise((gut, schlecht) => {
      this.offen.set(++this.nr, [gut, schlecht]);
      this.w.postMessage({ nr: this.nr, art, daten });
    });
  }

  brichAb(f) {
    for (const [, schlecht] of this.offen.values()) schlecht(f);
    this.offen.clear();
  }

  beende() {
    this.w.terminate();
    this.brichAb(new Error(tr('Das Scannen wurde beendet.')));
  }
}

/**
 * Zertifikat und Schlüssel für die Adresse. Der Schlüssel bleibt immer gleich: Eine noch offene Seite auf dem Handy findet so
 * nach dem Schließen des Fensters von selbst zurück.
 */
function zugangsdaten(datei, liste) {
  let alt = null;
  try {
    alt = liesJson(datei);
  } catch {
    // beschädigt: wird neu erstellt
  }
  const zugang = /^[\w-]{16}$/.test(alt?.zugang) ? alt.zugang : crypto.randomBytes(12).toString('base64url');
  const zertifikat = zert.gueltig(alt, liste) ? alt : zert.erstelle(liste);
  if (zertifikat !== alt || alt.zugang !== zugang) schreibeJson(datei, { ...zertifikat, zugang });
  return { zertifikat, zugang };
}

class Handyscan {
  /**
   * ordner: Daten der App (für das Zertifikat); katalog: Datei mit den Fingerabdrücken; kartenOrdner: Kartendaten
   * dekodiere(jpeg) → { breite, hoehe, daten, bgr } oder null; holeBild(id, groesse) → { daten, typ }; karteInfo(druck) → Angaben zur Karte
   * deutschVon(druck) → { id, gibtEs, textarm }: der deutsche Druck derselben Ausgabe, id = null ohne brauchbares Bild
   * melde(stand): die Liste oder die Verbindung hat sich geändert; host: nur für Tests
   */
  constructor(wahl) {
    Object.assign(this, wahl);
    this.ablauf = new Ablauf({ sprache: sprache() === 'de' ? 'auto' : 'en', ersatz: sprache() });
    this.info = new Map();
    this.server = null;
    this.verbunden = false;
  }

  async starte() {
    if (this.server) return this.anschluss();
    const liste = this.host ? [this.host] : await adressen();
    if (!liste.length) throw new Error(tr('Dieser PC ist mit keinem Heimnetz verbunden. Handy und PC müssen im selben WLAN oder Netzwerk sein.'));
    const daten = { katalog: this.katalog, kartenOrdner: this.kartenOrdner };
    this.erkenner = new Helfer(daten);
    this.pruefer = new Helfer(daten);
    try {
      await this.erkenner.frage('bereit');
      const { zertifikat, zugang } = zugangsdaten(path.join(this.ordner, 'handyscan.json'), liste);
      this.server = await starteServer({ zertifikat, host: this.host, handler: this, schluessel: zugang });
      this.adressen = liste;
    } catch (f) {
      this.stoppe();
      throw f;
    }
    return this.anschluss();
  }

  anschluss() {
    return this.adressen.map((a) => {
      const adresse = `https://${a}:${this.server.port}/${this.server.schluessel}/`;
      return { adresse, kurz: a, qr: qr(adresse).map((z) => z.map((p) => (p ? '1' : '0')).join('')) };
    });
  }

  /** Die Liste bleibt stehen, bis sie übernommen oder geleert ist; nur die Verbindung endet. */
  stoppe() {
    this.server?.stoppe();
    this.erkenner?.beende();
    this.pruefer?.beende();
    clearTimeout(this.uhr);
    this.server = this.erkenner = this.pruefer = null;
    this.verbunden = false;
  }

  async angaben(druck) {
    if (!this.info.has(druck)) this.info.set(druck, await this.karteInfo(druck));
    return this.info.get(druck);
  }

  async zeile(e) {
    const i = await this.angaben(e.druck);
    return { nr: e.nr, karte: e.karte, druck: e.druck, anzahl: e.anzahl, foil: e.foil, sprache: e.sprache, zustand: e.zustand, sicher: this.ablauf.sicher(e), spracheSicher: this.ablauf.spracheSicher(e), prueft: Boolean(e.prueft), foilWaehlbar: Boolean(e.vonHand ? i.finish & 1 && i.finish & 6 : e.foils.length && (i.finish & 1 || e.ausgaben.some((id) => !e.foils.includes(id)))), name: i.name, deutsch: i.deutsch, set: i.set, setName: i.setName, nummer: i.nr, preis: e.foil === 'normal' ? i.eur ?? i.eurFoil : i.eurFoil ?? i.eur };
  }

  async stand() {
    return { verbunden: this.verbunden, anzahl: this.ablauf.anzahl, karten: await Promise.all([...this.ablauf.eintraege].reverse().map((e) => this.zeile(e))) };
  }

  async meldeStand() {
    this.melde(await this.stand());
  }

  lebtNoch() {
    clearTimeout(this.uhr);
    this.uhr = setTimeout(() => {
      this.verbunden = false;
      this.meldeStand();
    }, 6000);
    if (this.verbunden) return;
    this.verbunden = true;
    this.meldeStand();
  }

  /** Foil nur, wo es die Ausgabe auch als Foil gibt, und umgekehrt. */
  async richteFoil(e) {
    const { finish } = await this.angaben(e.druck);
    const moeglich = ['normal', 'foil', 'etched'].filter((_, i) => finish & (1 << i));
    if (moeglich.length && !moeglich.includes(e.foil)) e.foil = e.foil === 'normal' ? moeglich[0] : moeglich.at(-1);
  }

  // ---------- Anfragen vom Handy ----------

  seite(html) {
    const texte = {
      stand: `${seitenstand()}-${sprache()}`,
      sprachen: SPRACHEN, start: tr('Kamera starten'), foto: tr('Stattdessen einzeln fotografieren'), halte: tr('Karte in den Rahmen halten'), suche: tr('Karte wird gesucht …'),
      verboten: tr('Die Kamera ist gesperrt. Erlaube sie in den Einstellungen des Browsers für diese Seite, oder fotografiere die Karten einzeln.'), nichts: tr('Auf dem Foto wurde keine Karte erkannt. Die Karte sollte das Bild fast ausfüllen.'),
      weg: tr('Keine Verbindung zum PC. Öffne in Brewbinder das Scan-Fenster, dann geht es hier von selbst weiter.'), pruefen: tr('Edition unklar, prüfe sie am PC'), mehr: tr('Noch eine davon'), loeschen: tr('Löschen'), licht: tr('Licht'),
      anleitung: tr('Leg die Karte am besten flach auf einen einfarbigen Untergrund, ohne Spiegelung. Wird der Rahmen grün, ist die Karte erkannt und die nächste kann kommen.'), titel: tr('Karten scannen'), foil: 'Foil', karte: tr('Karte'), karten: tr('Karten'), kartensprache: tr('Sprache der Karten'), auto: 'Auto', mehrSprachen: tr('Mehr'), weitere: tr('Weitere Sprachen'), spracheUnklar: tr('Sprache unklar, prüfe sie am PC'),
    };
    return html.replace('{{sprache}}', sprache()).replace('{{texte}}', () => JSON.stringify(texte).replaceAll('<', '\\u003c'));
  }

  async antwort(art, eintrag) {
    const e = eintrag ?? this.ablauf.eintraege.at(-1);
    return { art, stand: `${seitenstand()}-${sprache()}`, karten: this.ablauf.anzahl, einstellung: this.ablauf.einstellung, letzte: e ? await this.zeile(e) : null };
  }

  async scan(jpeg, { einzeln = false } = {}) {
    this.lebtNoch();
    const bild = jpeg[0] === 0xff && jpeg[1] === 0xd8 ? this.dekodiere(jpeg) : null;
    if (!bild) throw Object.assign(new Error('no image'), { status: 400 });
    const r = await this.erkenner.frage('erkenne', { bild });
    const { art, eintrag } = this.ablauf.sieh(r, { einzeln });
    // Das beste Bild der letzten Karte bleibt liegen: Wird sie später zum Foil erklärt, ist sie oft schon weggelegt.
    if (eintrag && (this.bestes?.eintrag !== eintrag || r.wert >= this.bestes.r.wert)) this.bestes = { eintrag, bild, r };
    if (art === 'neu') await this.richteFoil(eintrag);
    if (eintrag && !eintrag.prueft && (this.ablauf.editionOffen(eintrag) || this.ablauf.spracheOffen(eintrag))) this.pruefe(eintrag, bild, r);
    if (art === 'neu') this.meldeStand();
    return this.antwort(art, eintrag);
  }

  /** Erst die Edition, dann die Sprache: Der Text wird mit den Bildern genau dieser Ausgabe verglichen. */
  async pruefe(e, bild, r) {
    e.prueft = true;
    if (this.ablauf.editionOffen(e)) await this.pruefeEdition(e, bild, r);
    if (this.ablauf.spracheOffen(e)) await this.pruefeSprache(e, bild, r);
    e.prueft = false;
    if (e.nochmal) {
      e.nochmal = false;
      if (this.ablauf.editionOffen(e)) return this.pruefe(e, bild, r);
    }
    if (this.server) this.meldeStand();
  }

  async setzeFoil(e, foil) {
    this.ablauf.setzeFoil(e, foil);
    await this.richteFoil(e);
    if (!this.ablauf.editionOffen(e)) return;
    if (e.prueft) e.nochmal = true;
    else if (this.bestes?.eintrag === e) this.pruefe(e, this.bestes.bild, this.bestes.r);
  }

  async vergleichsbild(id) {
    const b = id && (await this.holeBild(id, 'normal').catch(() => null));
    return b && this.dekodiere(b.daten);
  }

  async pruefeSprache(e, bild, r) {
    let wahl = null;
    try {
      const { id, gibtEs, textarm } = await this.deutschVon(e.druck);
      const [en, de] = await Promise.all([this.vergleichsbild(e.druck), this.vergleichsbild(id)]);
      if (en) wahl = await this.pruefer.frage('sprache', { bild, ecken: r.ecken, en, de, gibtEs, textarm });
    } catch {
      // Ohne Netz bleibt die Sprache offen.
    }
    this.ablauf.spracheErkannt(e, wahl);
  }

  async pruefeEdition(e, bild, r) {
    const normal = e.foil === 'normal';
    try {
      const liste = normal || !r.foils.length ? r.ausgaben : r.foils;
      const ausgaben = (await Promise.all(liste.map(async (id) => ({ id, bild: await this.vergleichsbild(id) })))).filter((a) => a.bild);
      const wahl = ausgaben.length > 1 ? await this.pruefer.frage('edition', { bild, ecken: r.ecken, ausgaben }) : null;
      if (normal !== (e.foil === 'normal')) return; // Inzwischen kommen andere Drucke infrage.
      if (this.ablauf.edition(e, wahl)) await this.richteFoil(e);
    } catch {
      e.edition.versuche++; // Ohne Netz bleibt die Edition offen, die Karte selbst steht trotzdem in der Liste.
    }
  }

  async aktion({ art, wert, nr }) {
    this.lebtNoch();
    const { einstellung } = this.ablauf;
    if (art === 'sprache' && (wert === 'auto' || Object.hasOwn(SPRACHEN, wert))) einstellung.sprache = wert;
    const e = this.ablauf.finde(nr);
    if (art === 'foil' && e) await this.setzeFoil(e, Boolean(wert));
    if (art === 'mehr' && e) e.anzahl = Math.min(99, e.anzahl + 1);
    if (art === 'weg' && e) {
      if (e.anzahl > 1) e.anzahl--;
      else this.ablauf.entferne(nr);
    }
    if (nr) this.meldeStand();
    return this.antwort('stand', e && this.ablauf.finde(nr));
  }

  async bild(id) {
    return this.ablauf.eintraege.some((e) => e.druck === id) ? this.holeBild(id, 'grid').catch(() => null) : null;
  }

  // ---------- Anfragen aus Brewbinder ----------

  aendere(nr, { druck, anzahl, foil, sprache: s, zustand }) {
    const neu = Object.fromEntries(Object.entries({ druck, anzahl, foil, sprache: s, zustand }).filter(([, w]) => w !== undefined));
    if (neu.anzahl === 0) this.ablauf.entferne(nr);
    else this.ablauf.aendere(nr, neu);
    return this.stand();
  }

  leere() {
    this.bestes = null;
    this.ablauf.eintraege = [];
    return this.stand();
  }

  fuerSammlung() {
    return this.ablauf.eintraege.map(({ druck, anzahl, foil, sprache: s, zustand }) => ({ druck, anzahl, foil, sprache: s, zustand }));
  }
}

module.exports = { Handyscan, zugangsdaten };
