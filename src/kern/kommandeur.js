// Regeln dafür, welche Karte (oder welches Kartenpaar) ein Deck anführen darf.

const { format, legalitaet } = require('./formate.js');

const vorderTyp = (k) => k.typ.split(' // ')[0];
const vorderText = (k) => k.text.split('\n//\n')[0];
const istPlaneswalker = (k) => /\bPlaneswalker\b/.test(vorderTyp(k));

function istKommandeur(k) {
  const t = vorderTyp(k);
  if (/can be your commander/i.test(k.text)) return true;
  if (!/\bLegendary\b/.test(t)) return false;
  if (/\bCreature\b/.test(t)) return true;
  // Seit 2025 dürfen auch legendäre Fahrzeuge und Raumschiffe mit Stärke/Widerstandskraft anführen.
  return /\b(Vehicle|Spacecraft)\b/.test(t) && k.sta !== null;
}

const istHintergrund = (k) => /\bBackground\b/.test(k.typ) && /\bLegendary\b/.test(k.typ);

/** Darf die Karte in diesem Format (allein oder als zweite Hälfte) anführen? */
function darfAnfuehren(k, formatId) {
  const f = format(formatId);
  if (!f.kommandeur) return false;
  const stand = legalitaet(k, formatId);
  switch (f.kommandeur) {
    case 'pauper':
      // Scryfall kennzeichnet ungewöhnliche Kreaturen, die nur als Kommandeur erlaubt sind, mit „restricted“.
      return stand !== 'nein' && /\bCreature\b/.test(vorderTyp(k));
    case 'brawl':
      return stand === 'ja' && (istKommandeur(k) || (istPlaneswalker(k) && /Legendary/.test(vorderTyp(k))));
    case 'oathbreaker':
      return stand === 'ja' && istPlaneswalker(k);
    case 'tiny':
      return stand === 'ja' && k.mw <= 3 && (istKommandeur(k) || istHintergrund(k));
    default:
      // Im Duel Commander bedeutet „restricted“: im Deck erlaubt, aber nicht als Kommandeur.
      return stand === 'ja' && (istKommandeur(k) || istHintergrund(k));
  }
}

/** Passen zwei Karten als gemeinsames Anführerpaar zusammen? */
function passtZusammen(a, b) {
  if (!a || !b || a.id === b.id) return false;
  const ta = vorderText(a);
  const tb = vorderText(b);
  const mitNamen = (t) => t.match(/Partner with ([^\n(]+)/)?.[1].trim();
  if (mitNamen(ta) || mitNamen(tb)) return mitNamen(ta) === b.name && mitNamen(tb) === a.name;
  // „Partner—Survivors“, „Partner—Friends forever“ usw. passen nur zur gleichen Gruppe.
  const gruppe = (t) => {
    const m = t.match(/^Partner(?:—([^\n(]+))?/m);
    if (m) return m[1] ? m[1].trim().toLowerCase() : 'partner';
    return /^Friends forever/m.test(t) ? 'friends forever' : null;
  };
  if (gruppe(ta) && gruppe(ta) === gruppe(tb)) return true;
  const hintergrund = (x, tx, y) => /Choose a Background/.test(tx) && istHintergrund(y);
  if (hintergrund(a, ta, b) || hintergrund(b, tb, a)) return true;
  const doktor = (tx, y) => /Doctor's companion/.test(tx) && /Time Lord Doctor$/.test(vorderTyp(y));
  return doktor(ta, b) || doktor(tb, a);
}

const kannPartner = (k) => /^Partner|Friends forever|Choose a Background|Doctor's companion/m.test(vorderText(k)) || istHintergrund(k) || /Time Lord Doctor$/.test(vorderTyp(k));

module.exports = { istKommandeur, istHintergrund, istPlaneswalker, darfAnfuehren, passtZusammen, kannPartner, vorderTyp, vorderText };
