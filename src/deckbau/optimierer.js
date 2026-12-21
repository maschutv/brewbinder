// Stellt aus Kandidaten das beste Gesamtpaket zusammen.
//
// Bewertet wird nicht jede Karte für sich, sondern das ganze Deck: Einzelwert der Karten,
// Abdeckung der Aufgaben (Rollen), Manakurve und Verhältnis der Kartenarten.
// Vorgehen: gierig füllen, danach so lange Karten tauschen, bis kein Tausch mehr etwas verbessert.

const stufe = (k) => Math.min(7, Math.max(1, Math.round(k.mw)));
const istKreatur = (k) => /\bCreature\b/.test(k.typ.split(' // ')[0]);

/**
 * plan: {
 *   wert(k)        Einzelwert 0 … 100
 *   wunsch(k)      sinnvolle Kopien (1 in Singleton-Formaten)
 *   ziele          { rolle: [zielanzahl, gewicht] }
 *   kurve          { 1..7: zielanzahl }
 *   kreaturen      Zielanzahl Kreaturen
 *   begrenzt       [{ passt(k), max }] harte Obergrenzen (z. B. Game Changer)
 * }
 */
class Auswahl {
  constructor(plan) {
    this.plan = plan;
    this.karten = new Map();
    this.anzahl = 0;
    this.rollen = {};
    this.kurve = {};
    this.kreaturen = 0;
    this.grenzen = plan.begrenzt.map(() => 0);
    this.werte = new Map();
  }

  wert(k) {
    let w = this.werte.get(k);
    if (w === undefined) this.werte.set(k, (w = this.plan.wert(k)));
    return w;
  }

  /** Nutzen des nächsten Exemplars beim aktuellen Stand; -Infinity, wenn eine harte Grenze es verbietet. */
  nutzen(k) {
    if (this.verboten(k)) return -Infinity;
    return this.beitrag(k);
  }

  verboten(k) {
    const { plan } = this;
    for (let i = 0; i < plan.begrenzt.length; i++) if (this.grenzen[i] >= plan.begrenzt[i].max && plan.begrenzt[i].passt(k)) return true;
    return false;
  }

  /** Nutzen ohne harte Grenzen. Nur so darf eine Karte bewertet werden, die schon im Deck steckt. */
  beitrag(k) {
    const { plan } = this;
    const schon = this.karten.get(k) ?? 0;
    const zuviel = schon + 1 - plan.wunsch(k);
    let n = this.wert(k) * (zuviel > 0 ? 0.8 ** zuviel : 1);
    for (const r of k.rollen) {
      const ziel = plan.ziele[r];
      if (!ziel) continue;
      const da = this.rollen[r] ?? 0;
      n += da < ziel[0] ? ziel[1] * (1 - da / ziel[0]) : -ziel[1] * 0.16 * (da - ziel[0] + 1);
    }
    const s = stufe(k);
    const platz = plan.kurve[s];
    const dort = this.kurve[s] ?? 0;
    n += dort + 0.5 < platz ? 6 * (1 - dort / platz) : (-22 * (dort - platz + 1)) / Math.max(3, platz);
    if (istKreatur(k)) n += this.kreaturen < plan.kreaturen ? 9 * (1 - this.kreaturen / plan.kreaturen) : (-20 * (this.kreaturen - plan.kreaturen + 1)) / Math.max(6, plan.kreaturen);
    return n;
  }

  aendere(k, d) {
    const neu = (this.karten.get(k) ?? 0) + d;
    if (neu > 0) this.karten.set(k, neu);
    else this.karten.delete(k);
    this.anzahl += d;
    for (const r of k.rollen) this.rollen[r] = (this.rollen[r] ?? 0) + d;
    this.kurve[stufe(k)] = (this.kurve[stufe(k)] ?? 0) + d;
    if (istKreatur(k)) this.kreaturen += d;
    this.plan.begrenzt.forEach((g, i) => {
      if (g.passt(k)) this.grenzen[i] += d;
    });
  }

  /** Was ginge verloren, wenn ein Exemplar dieser Karte fehlte? */
  verlust(k) {
    this.aendere(k, -1);
    const v = this.beitrag(k);
    this.aendere(k, 1);
    return v;
  }
}

/**
 * kandidaten: [[karte, verfuegbar]]
 * fest: Karten, die auf jeden Fall ins Deck kommen (z. B. Teile einer gewählten Kombo)
 */
function stelleZusammen(plan, kandidaten, anzahl, fest = []) {
  const a = new Auswahl(plan);
  const frei = new Map(kandidaten);
  const nimm = (k, d) => {
    a.aendere(k, d);
    frei.set(k, frei.get(k) - d);
  };
  for (const k of fest) if ((frei.get(k) ?? 0) > 0 && a.anzahl < anzahl) nimm(k, 1);
  const unantastbar = new Set(fest);

  const bester = () => {
    let k = null;
    let n = -Infinity;
    for (const [x, rest] of frei) {
      if (rest <= 0) continue;
      const w = a.nutzen(x);
      if (w > n) [k, n] = [x, w];
    }
    return [k, n];
  };
  while (a.anzahl < anzahl) {
    const [k] = bester();
    if (!k) break;
    nimm(k, 1);
  }

  for (let runde = 0; runde < 200; runde++) {
    let tausch = null;
    let gewinn = 0.5; // Kleinsttausche bringen nichts und könnten endlos pendeln.
    // Kopie der Schlüssel: nimm() entfernt Karten und fügt sie wieder an, das würde die laufende Schleife endlos verlängern.
    for (const raus of [...a.karten.keys()]) {
      if (unantastbar.has(raus)) continue;
      nimm(raus, -1);
      const alt = a.nutzen(raus);
      const [rein, neu] = bester();
      if (rein !== raus && neu - alt > gewinn) {
        gewinn = neu - alt;
        tausch = [raus, rein];
      }
      nimm(raus, 1);
    }
    if (!tausch) break;
    nimm(tausch[0], -1);
    nimm(tausch[1], 1);
  }
  return a;
}

/**
 * Sucht Karten außerhalb der Auswahl, die das Deck am meisten verbessern, und nennt jeweils die Karte, die weichen sollte.
 * Jeder Vorschlag baut auf den vorherigen auf, damit sich die Vorschläge nicht gegenseitig überflüssig machen.
 * sinnvoll(raus, rein): zusätzliche Bedingung für einen Tausch
 */
function verbesserungen(a, kandidaten, anzahl, { unantastbar = new Set(), sinnvoll = () => true, mindestens = 2 } = {}) {
  const vorschlaege = [];
  const neu = new Set();
  let feld = kandidaten.map((k) => [k, a.beitrag(k)]).sort((x, y) => y[1] - x[1]).slice(0, 400).map(([k]) => k);
  while (vorschlaege.length < anzahl) {
    let best = null;
    const austauschbar = [...a.karten.keys()].filter((k) => !neu.has(k) && !unantastbar.has(k));
    for (const raus of austauschbar) {
      a.aendere(raus, -1);
      const alt = a.beitrag(raus);
      for (const rein of feld) {
        const g = a.nutzen(rein) - alt;
        if (g > (best?.gewinn ?? mindestens) && sinnvoll(raus, rein)) best = { rein, raus, gewinn: g };
      }
      a.aendere(raus, 1);
    }
    if (!best) break;
    a.aendere(best.raus, -1);
    a.aendere(best.rein, 1);
    neu.add(best.rein);
    feld = feld.filter((k) => k !== best.rein);
    vorschlaege.push(best);
  }
  return vorschlaege;
}

module.exports = { Auswahl, stelleZusammen, verbesserungen, istKreatur, stufe };
