// Findet eine Magic-Karte in einem Kamerabild. Liefert mehrere mögliche Vierecke, denn oft ist nicht klar,
// ob eine Linie der Kartenrand, die Hülle oder der innere Rahmen ist. Welches stimmt, zeigt erst der Bildvergleich.

const SEITE = 63 / 88; // Breite zu Höhe
const ARBEIT = 200; // Breite des verkleinerten Bildes, auf dem gesucht wird
const WINKEL = Array.from({ length: 21 }, (_, i) => ((i - 10) * 1.3 * Math.PI) / 180);

/** Verkleinert ein RGBA-Bild durch Mitteln auf die Breite b; liefert drei Farbebenen als Fließkommazahlen. */
function verkleinere(bild, b = ARBEIT) {
  const { breite, hoehe, daten, bgr = false } = bild;
  const f = breite / b;
  const hh = Math.round(hoehe / f);
  const ebenen = [0, 1, 2].map(() => new Float32Array(b * hh));
  const kanal = bgr ? [2, 1, 0] : [0, 1, 2];
  for (let y = 0; y < hh; y++) {
    const y0 = Math.floor(y * f);
    const y1 = Math.min(hoehe, Math.max(y0 + 1, Math.floor((y + 1) * f)));
    for (let x = 0; x < b; x++) {
      const x0 = Math.floor(x * f);
      const x1 = Math.min(breite, Math.max(x0 + 1, Math.floor((x + 1) * f)));
      let r = 0;
      let g = 0;
      let bl = 0;
      for (let yy = y0; yy < y1; yy++) for (let i = (yy * breite + x0) * 4, e = (yy * breite + x1) * 4; i < e; i += 4) {
        r += daten[i + kanal[0]];
        g += daten[i + kanal[1]];
        bl += daten[i + kanal[2]];
      }
      const n = (y1 - y0) * (x1 - x0);
      const p = y * b + x;
      ebenen[0][p] = r / n;
      ebenen[1][p] = g / n;
      ebenen[2][p] = bl / n;
    }
  }
  return { b, h: hh, ebenen, faktor: f };
}

/** Kantenstärke waagerecht und senkrecht, gedeckelt: Viele mittlere Kanten zählen mehr als wenige starke. */
function kanten({ b, h, ebenen }) {
  const gx = new Float32Array(b * h);
  const gy = new Float32Array(b * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < b - 1; x++) {
    const p = y * b + x;
    let mx = 0;
    let my = 0;
    for (const e of ebenen) {
      const dx = Math.abs(e[p + 1] - e[p - 1] + 0.5 * (e[p + 1 - b] - e[p - 1 - b] + e[p + 1 + b] - e[p - 1 + b]));
      const dy = Math.abs(e[p + b] - e[p - b] + 0.5 * (e[p + b - 1] - e[p - b - 1] + e[p + b + 1] - e[p - b + 1]));
      if (dx > mx) mx = dx;
      if (dy > my) my = dy;
    }
    // Nur was klar in eine Richtung zeigt, gehört zu einer geraden Kartenkante.
    gx[p] = Math.min(60, Math.max(0, mx - 0.6 * my - 5));
    gy[p] = Math.min(60, Math.max(0, my - 0.6 * mx - 5));
  }
  return { gx, gy };
}

/** Die stärksten fast senkrechten (oder mit quer = true fast waagerechten) Linien als { lage in der Bildmitte, steigung }. */
function linien(g, b, h, quer, anzahl) {
  const laenge = quer ? b : h;
  const weite = quer ? h : b;
  const summe = WINKEL.map(() => new Float32Array(weite));
  WINKEL.forEach((w, wi) => {
    const t = Math.tan(w);
    const s = summe[wi];
    for (let l = 1; l < laenge - 1; l++) {
      const versatz = Math.round(t * (l - laenge / 2));
      for (let q = Math.max(0, -versatz); q < Math.min(weite, weite - versatz); q++) s[q] += quer ? g[(q + versatz) * b + l] : g[l * b + q + versatz];
    }
  });
  const punkte = [];
  for (let wi = 0; wi < WINKEL.length; wi++) for (let q = 2; q < weite - 2; q++) punkte.push([summe[wi][q] + 0.5 * (summe[wi][q - 1] + summe[wi][q + 1]), wi, q]);
  punkte.sort((x, y) => y[0] - x[0]);
  const gewaehlt = [];
  for (const [staerke, wi, q] of punkte) {
    if (gewaehlt.some((x) => Math.abs(x.q - q) < 4 && Math.abs(x.wi - wi) < 5)) continue;
    gewaehlt.push({ staerke, wi, q, t: Math.tan(WINKEL[wi]) });
    if (gewaehlt.length === anzahl) break;
  }
  return gewaehlt;
}

const schnitt = (s, w, b, h) => {
  // senkrecht: x = q + t·(y − h/2); waagerecht: y = q + t·(x − b/2)
  const x = (s.q + s.t * (w.q - (w.t * b) / 2 - h / 2)) / (1 - s.t * w.t);
  return [x, w.q + w.t * (x - b / 2)];
};

function stuetze(g, b, h, [x0, y0], [x1, y1], quer) {
  const n = 40;
  let summe = 0;
  for (let i = 1; i < n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n);
    const y = Math.round(y0 + ((y1 - y0) * i) / n);
    if (x < 1 || y < 1 || x >= b - 1 || y >= h - 1) continue;
    const p = y * b + x;
    summe += quer ? Math.max(g[p], g[p - b], g[p + b]) : Math.max(g[p], g[p - 1], g[p + 1]);
  }
  return summe / n;
}

const abstand = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const weite = (a, b) => Math.max(...a.map((p, i) => abstand(p, b[i])));

/** Vergrößert ein Viereck um einen Anteil seiner Breite nach jeder Seite. */
function dehne(e, anteil) {
  const [ol, or, ur, ul] = e;
  const dx = anteil;
  const dy = anteil * SEITE;
  const punkt = (u, v) => [0, 1].map((k) => (1 - u) * (1 - v) * ol[k] + u * (1 - v) * or[k] + u * v * ur[k] + (1 - u) * v * ul[k]);
  return [punkt(-dx, -dy), punkt(1 + dx, -dy), punkt(1 + dx, 1 + dy), punkt(-dx, 1 + dy)];
}

/** Mögliche Karten im verkleinerten Bild, die wahrscheinlichsten zuerst: Ecken oben links, oben rechts, unten rechts, unten links. */
function findeVierecke(klein, { anzahl = 14 } = {}) {
  const { b, h } = klein;
  const { gx, gy } = kanten(klein);
  const senkrecht = linien(gx, b, h, false, 14).sort((x, y) => x.q - y.q);
  const waagerecht = linien(gy, b, h, true, 14).sort((x, y) => x.q - y.q);
  const alle = [];
  for (let i = 0; i < senkrecht.length; i++) for (let j = i + 1; j < senkrecht.length; j++) {
    const breite = senkrecht[j].q - senkrecht[i].q;
    if (breite < b * 0.4 || Math.abs(senkrecht[i].wi - senkrecht[j].wi) > 5) continue;
    for (let k = 0; k < waagerecht.length; k++) for (let l = k + 1; l < waagerecht.length; l++) {
      const v = breite / (waagerecht[l].q - waagerecht[k].q);
      if (v < SEITE * 0.88 || v > SEITE * 1.12 || Math.abs(waagerecht[k].wi - waagerecht[l].wi) > 5) continue;
      if (Math.abs(senkrecht[i].t + senkrecht[j].t + waagerecht[k].t + waagerecht[l].t) > 0.24) continue; // Ecken nahe 90 Grad
      const e = [schnitt(senkrecht[i], waagerecht[k], b, h), schnitt(senkrecht[j], waagerecht[k], b, h), schnitt(senkrecht[j], waagerecht[l], b, h), schnitt(senkrecht[i], waagerecht[l], b, h)];
      const s = [stuetze(gy, b, h, e[0], e[1], true), stuetze(gx, b, h, e[1], e[2], false), stuetze(gy, b, h, e[2], e[3], true), stuetze(gx, b, h, e[3], e[0], false)];
      // Die schwächste Seite zählt mit, sonst gewinnen Vierecke mit einer erfundenen Kante. Größere sind eher der Außenrand.
      alle.push({ e, wert: s[0] + s[1] + s[2] + s[3] + 2 * Math.min(...s) + (breite / b) * 12 });
    }
  }
  alle.sort((x, y) => y.wert - x.wert);
  const gewaehlt = [];
  for (const x of alle) {
    if (gewaehlt.some((g) => weite(g.e, x.e) < 5)) continue;
    gewaehlt.push(x);
    if (gewaehlt.length === anzahl) break;
  }
  return gewaehlt.map((x) => x.e);
}

/** Abbildung vom Einheitsquadrat auf ein Viereck (Perspektive): (u, v) → Bildpunkt */
function perspektive([p0, p1, p2, p3]) {
  const sx = p0[0] - p1[0] + p2[0] - p3[0];
  const sy = p0[1] - p1[1] + p2[1] - p3[1];
  const dx1 = p1[0] - p2[0];
  const dx2 = p3[0] - p2[0];
  const dy1 = p1[1] - p2[1];
  const dy2 = p3[1] - p2[1];
  const n = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / n;
  const hh = (dx1 * sy - sx * dy1) / n;
  return [p1[0] - p0[0] + g * p1[0], p3[0] - p0[0] + hh * p3[0], p0[0], p1[1] - p0[1] + g * p1[1], p3[1] - p0[1] + hh * p3[1], p0[1], g, hh];
}

/** Zieht ein Viereck gerade: liefert zb×zh Zellen je Farbebene, je Zelle fein×fein Abtastpunkte gemittelt. */
function entzerre({ b, h, ebenen }, ecken, zb, zh, fein = 3) {
  const m = perspektive(ecken);
  const aus = ebenen.map(() => new Float32Array(zb * zh));
  for (let y = 0; y < zh * fein; y++) for (let x = 0; x < zb * fein; x++) {
    const u = (x + 0.5) / (zb * fein);
    const v = (y + 0.5) / (zh * fein);
    const w = m[6] * u + m[7] * v + 1;
    const px = Math.min(b - 1.001, Math.max(0, (m[0] * u + m[1] * v + m[2]) / w));
    const py = Math.min(h - 1.001, Math.max(0, (m[3] * u + m[4] * v + m[5]) / w));
    const x0 = px | 0;
    const y0 = py | 0;
    const ax = px - x0;
    const ay = py - y0;
    const p = y0 * b + x0;
    const ziel = ((y / fein) | 0) * zb + ((x / fein) | 0);
    for (let k = 0; k < ebenen.length; k++) {
      const e = ebenen[k];
      aus[k][ziel] += ((e[p] * (1 - ax) + e[p + 1] * ax) * (1 - ay) + (e[p + b] * (1 - ax) + e[p + b + 1] * ax) * ay) / (fein * fein);
    }
  }
  return aus;
}

module.exports = { verkleinere, findeVierecke, entzerre, perspektive, dehne, SEITE };
