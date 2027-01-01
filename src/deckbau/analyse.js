// Kennzahlen zu einem beliebigen Deck: Kurve, Farben, Aufgabenverteilung, Verlässlichkeit, Bracket.

const { ROLLEN, istLand } = require('./rollen.js');
const { tr } = require('../kern/sprache.js');
const { anzeigename } = require('../kern/deutsch.js');
const { farbbedarf, zaehleQuellen, quellenRichtwert } = require('./manabasis.js');
const { simuliere } = require('./simulation.js');
const { stufe } = require('./optimierer.js');

const ARTEN = ['Land', 'Creature', 'Planeswalker', 'Battle', 'Instant', 'Sorcery', 'Artifact', 'Enchantment'];
const art = (k) => ARTEN.find((a) => k.typ.split(' // ')[0].includes(a)) ?? 'Andere';

/**
 * haupt: [[karte, n]], kommandeure: [karte]
 * kombos: Ergebnis von Quellen.kombos() oder null
 */
function analysiere({ haupt, kommandeure, groesse, kombos = null, mitSimulation = true }) {
  const zauber = haupt.filter(([k]) => !istLand(k));
  const laender = haupt.filter(([k]) => istLand(k));
  const summe = (l) => l.reduce((s, [, n]) => s + n, 0);
  const alleZauber = [...zauber, ...kommandeure.map((k) => [k, 1])];
  const ident = 'WUBRG'.split('').filter((f) => (kommandeure.length ? kommandeure.some((k) => k.ident.includes(f)) : zauber.some(([k]) => k.farben.includes(f)))).join('');

  const kurve = Array(7).fill(0);
  const arten = {};
  const rollen = Object.fromEntries(Object.keys(ROLLEN).map((r) => [r, 0]));
  for (const [k, n] of zauber) kurve[stufe(k) - 1] += n;
  for (const [k, n] of haupt) {
    arten[art(k)] = (arten[art(k)] ?? 0) + n;
    for (const r of k.rollen) rollen[r] += n;
  }
  const quellen = zaehleQuellen(haupt, ident);
  const gameChanger = haupt.filter(([k]) => k.gc).map(([k]) => anzeigename(k)).concat(kommandeure.filter((k) => k.gc).map(anzeigename));
  return {
    karten: summe(haupt) + kommandeure.length,
    laender: summe(laender),
    schnittMw: summe(zauber) ? zauber.reduce((s, [k, n]) => s + k.mw * n, 0) / summe(zauber) : 0,
    ident, kurve, arten, rollen,
    quellen, quellenSoll: quellenRichtwert(alleZauber, ident, groesse), farbbedarf: farbbedarf(alleZauber, ident),
    gameChanger,
    bracket: kommandeure.length ? bracket(haupt, gameChanger, kombos) : null,
    simulation: mitSimulation ? simuliere(haupt, { ident, kommandeur: kommandeure[0] ?? null, freierMulligan: groesse >= 90 }) : null,
  };
}

const FRUEHE_KOMBO = 6; // Bis zu so viel Mana gilt eine Zwei-Karten-Kombo als früh im Spiel möglich.

/** Unterste mögliche Einstufung nach den offiziellen Bracket-Merkmalen. */
function bracket(haupt, gameChanger, kombos) {
  const gruende = [];
  let b = 2;
  const heb = (stufeNeu, grund) => {
    b = Math.max(b, stufeNeu);
    gruende.push(grund);
  };
  if (gameChanger.length > 3) heb(4, tr`${gameChanger.length} Game Changer`);
  else if (gameChanger.length) heb(3, tr`${gameChanger.length} Game Changer`);
  const landvernichtung = haupt.filter(([k]) => k.tags.includes('mass-land-denial')).map(([k]) => anzeigename(k));
  if (landvernichtung.length) heb(4, tr`Mass Land Denial (${landvernichtung.join(', ')})`);
  const extra = haupt.filter(([k]) => k.tags.includes('extra-turn')).length;
  if (extra > 2) heb(4, tr`${extra} Karten mit zusätzlichen Zügen`);
  const zweier = (kombos?.drin ?? []).filter(istZweierKombo);
  if (zweier.length) heb(zweier.some((v) => v.mana <= FRUEHE_KOMBO) ? 4 : 3, `${zweier.length} ${zweier.length === 1 ? tr('Two-Card-Combo') : tr('Two-Card-Combos')}`);
  return { stufe: b, gruende };
}

const istZweierKombo = (v) => v.ids.length === 2 && !v.weitere.length && v.ergebnis.some((e) => /infinite|win the game|exile your library|each opponent loses/i.test(e));

module.exports = { analysiere, istZweierKombo, FRUEHE_KOMBO, art };
