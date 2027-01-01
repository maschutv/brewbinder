// Vergleicht ein Kamerabild mit den Fingerabdrücken aller Karten.

const { verkleinere, findeVierecke, entzerre, dehne } = require('./kartenrand.js');
const { ZB, ZH, LAENGE, rohmerkmale, gleicheAn } = require('./merkmale.js');
const { FEIN } = require('./katalog.js');

const WORTE = Math.floor(LAENGE / 32); // Vorauswahl über die Vorzeichen, 32 je Zahl
const VORAUSWAHL = 60;
const AUSWEITEN = [0, 0.05]; // 0.05: Das Viereck war nur der innere Rahmen, der schwarze Rand fehlt noch.

const bits = (v) => {
  v -= (v >>> 1) & 0x55555555;
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};

class Erkennung {
  /** karteVon(druckId): Kennung der Karte; Drucke derselben Karte machen einander keine Konkurrenz. */
  constructor(katalog, karteVon) {
    this.k = katalog;
    const nummern = new Map();
    this.karte = Int32Array.from(katalog.ids, (id) => {
      const k = karteVon(id) ?? id;
      if (!nummern.has(k)) nummern.set(k, nummern.size);
      return nummern.get(k);
    });
    this.zeichen = new Int32Array(katalog.anzahl * WORTE);
    for (let i = 0; i < katalog.anzahl; i++) for (let w = 0; w < WORTE; w++) {
      let z = 0;
      for (let j = 0; j < 32; j++) if (katalog.werte[i * LAENGE + w * 32 + j] > 0) z |= 1 << j;
      this.zeichen[i * WORTE + w] = z;
    }
    this.entfernung = new Uint8Array(katalog.anzahl);
  }

  merkmale(klein, ecken) {
    return gleicheAn(rohmerkmale(entzerre(klein, ecken, ZB, ZH)), this.k.mittel, this.k.streuung);
  }

  aehnlich(m, i) {
    const { werte } = this.k;
    let s = 0;
    for (let j = 0, p = i * LAENGE; j < LAENGE; j++, p++) s += m[j] * werte[p];
    return s / FEIN;
  }

  /** Die ähnlichsten Drucke zu einem Fingerabdruck */
  suche(m) {
    const { zeichen, entfernung } = this;
    const { anzahl } = this.k;
    const frage = new Int32Array(WORTE);
    for (let w = 0; w < WORTE; w++) for (let j = 0; j < 32; j++) if (m[w * 32 + j] > 0) frage[w] |= 1 << j;
    const haeufig = new Uint32Array(WORTE * 32 + 1);
    for (let i = 0, p = 0; i < anzahl; i++) {
      let d = 0;
      for (let w = 0; w < WORTE; w++, p++) d += bits(zeichen[p] ^ frage[w]);
      entfernung[i] = d;
      haeufig[d]++;
    }
    let grenze = 0;
    for (let n = haeufig[0]; n < VORAUSWAHL && grenze < haeufig.length - 1; n += haeufig[++grenze]);
    const treffer = [];
    for (let i = 0; i < anzahl; i++) if (entfernung[i] <= grenze) treffer.push({ i, wert: this.aehnlich(m, i) });
    return treffer.sort((a, b) => b.wert - a.wert);
  }

  /** bild: { breite, hoehe, daten (RGBA oder BGRA), bgr } → { id, wert, vorsprung, ecken, merkmale } oder null, wenn keine Karte zu sehen ist */
  erkenne(bild) {
    const klein = verkleinere(bild);
    const vierecke = findeVierecke(klein);
    const kandidaten = [];
    for (const v of vierecke) for (const a of AUSWEITEN) {
      const ecken = a ? dehne(v, a) : v;
      const m = this.merkmale(klein, ecken);
      kandidaten.push(...this.suche(m).slice(0, 5).map((t) => ({ ...t, ecken })));
    }
    if (!kandidaten.length) return null;
    kandidaten.sort((a, b) => b.wert - a.wert);
    // Nachjustieren: Ecken leicht verschieben, solange die Ähnlichkeit steigt. Eine falsche Karte gewinnt dabei kaum.
    const gesehen = new Set();
    const besten = [];
    for (const c of kandidaten) {
      if (gesehen.has(this.karte[c.i])) continue;
      gesehen.add(this.karte[c.i]);
      besten.push(this.justiere(klein, c));
      if (besten.length === 4) break;
    }
    besten.sort((a, b) => b.wert - a.wert);
    const [erster, zweiter] = besten;
    return { id: this.k.ids[erster.i], wert: erster.wert, vorsprung: erster.wert - (zweiter?.wert ?? 0), ecken: erster.ecken.map((p) => p.map((x) => x * klein.faktor)), merkmale: this.merkmale(klein, erster.ecken), vierecke };
  }

  justiere(klein, start) {
    let { ecken, wert } = start;
    for (const schritt of [2.5, 1.2]) {
      for (let runde = 0; runde < 2; runde++) for (let e = 0; e < 4; e++) for (const [dx, dy] of [[schritt, 0], [-schritt, 0], [0, schritt], [0, -schritt]]) {
        const neu = ecken.map((p, i) => (i === e ? [p[0] + dx, p[1] + dy] : p));
        const w = this.aehnlich(this.merkmale(klein, neu), start.i);
        if (w > wert) [ecken, wert] = [neu, w];
      }
    }
    return { i: start.i, ecken, wert };
  }

  /** Ausgaben derselben Karte, die dem Kamerabild fast so ähnlich sind wie die beste: meist dasselbe Artwork in anderen Editionen. */
  ausgaben(merkmale, id, { abstand = 0.14, anzahl = 24 } = {}) {
    const karte = this.karte[this.stelle(id)];
    const alle = [];
    for (let i = 0; i < this.k.anzahl; i++) if (this.karte[i] === karte) alle.push({ id: this.k.ids[i], wert: this.aehnlich(merkmale, i) });
    alle.sort((a, b) => b.wert - a.wert);
    return alle.filter((a) => a.wert >= alle[0].wert - abstand).slice(0, anzahl);
  }

  stelle(id) {
    this.stellen ??= new Map(this.k.ids.map((x, i) => [x, i]));
    return this.stellen.get(id);
  }
}

module.exports = { Erkennung };
