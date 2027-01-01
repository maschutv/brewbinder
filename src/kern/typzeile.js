// Übersetzt Typzeilen wie „Legendary Artifact Creature — Elf Warrior“, denn auf alten deutschen Karten stehen oft überholte Typen („Beschwörung eines Drachen“).
// typen-de.json: die Wörter, abgeleitet aus den gedruckten deutschen Karten

const WORT = require('./typen-de.json');
const BEIWORT = new Set(['Legendary', 'Snow', 'Ongoing']);
const ENDUNG = { Artefakt: 'es', Land: 'es', Planeswalker: 'er', Spontanzauber: 'er' };
const FUGE = { Verzauberung: 's', Stamm: 'es' };
const gross = (s) => s[0].toUpperCase() + s.slice(1);

function seite(zeile) {
  const [vorn, hinten] = zeile.split(' — ');
  const beiwoerter = [];
  let nomen = '';
  let letztes = '';
  for (const w of vorn.trim().split(' ')) {
    if (BEIWORT.has(w)) {
      beiwoerter.push(WORT[w]);
      continue;
    }
    const d = WORT[w] ?? w;
    nomen += nomen ? (FUGE[letztes] ?? '') + d.toLowerCase() : d; // Artefaktkreatur, Verzauberungskreatur
    letztes = d;
  }
  const kopf = gross([...beiwoerter.map((b) => b + (ENDUNG[letztes] ?? 'e')), nomen].join(' ').trim() || zeile);
  return hinten ? `${kopf} — ${hinten.trim().split(' ').map((w) => WORT[w] ?? w).join(', ')}` : kopf;
}

const typzeileDeutsch = (typ) => typ.split(' // ').map(seite).join(' // ');

module.exports = { typzeileDeutsch };
