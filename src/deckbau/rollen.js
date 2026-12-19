// Welche Aufgabe erfüllt eine Karte im Deck?
// Grundlage sind die von der Scryfall-Community gepflegten „Oracle Tags“, ergänzt um den Kartentext.

const { tr } = require('../kern/sprache.js');

const setAus = (s) => new Set(s.trim().split(/\s+/));

const RAMP = setAus('ramp land-ramp mana-rock mana-dork mana-increaser mana-producer extra-land combat-ramp repeatable-landers');
const KARTEN = setAus(`draw-engine tome repeatable-card-advantage repeatable-pure-draw burst-draw life-for-cards impulsive-draw
  card-advantage curiosity creature-engine consult enchantment-engine wheel repeatable-clues repeatable-impulse`);
const REMOVAL = setAus(`removal-destroy removal-exile removal-bounce removal-tuck removal-sacrifice removal-toughness removal-creature
  removal-nonland removal-planeswalker removal-artifact removal-enchantment removal-noncreature burn-creature burn-any`);
const SCHUTZ = setAus('protects-all protects-creature gives-hexproof gives-indestructible gives-protection gives-shroud gives-ward gives-player-hexproof gives-player-protection');
const REKURSION = setAus(`reanimate-creature reanimate-permanent reanimate-nonland reanimate-cast mass-reanimation repeatable-reanimate reanimate-artifact
  reanimate-enchantment regrowth regrowth-creature regrowth-artifact regrowth-any gives-castable-from-graveyard`);
const KEIN_TUTOR = /^tutor-(land|artifact-land|to-)/; // Landsuche zählt als Ramp, „tutor-to-…“ nennt nur das Ziel

const ROLLEN = {
  land: tr('Länder'),
  ramp: 'Ramp',
  karten: tr('Kartenvorteil'),
  removal: tr('Spot Removal'),
  sweeper: tr('Boardwipes'),
  konter: 'Counterspells',
  schutz: 'Protection',
  tutor: tr('Tutoren'),
  rekursion: 'Recursion',
  sieg: tr('Win Conditions'),
};

const istLand = (k) => /\bLand\b/.test(k.typ.split(' // ')[0]);
const istStandardland = (k) => /\bBasic\b/.test(k.typ) && istLand(k);
/** Karten mit Land auf der Rückseite, die man notfalls als Land ausspielt. */
const istLandRueckseite = (k) => k.layout === 'modal_dfc' && !istLand(k) && /\bLand\b/.test(k.typ.split(' // ')[1] ?? '');

function rollenVon(k) {
  if (istLand(k)) return ['land'];
  const hat = (menge) => k.tags.some((t) => menge.has(t));
  const einmal = /\b(Instant|Sorcery)\b/.test(k.typ);
  const rollen = [];
  const ritual = k.tags.includes('ritual') && einmal && !k.tags.includes('land-ramp');
  if ((hat(RAMP) && !ritual) || (k.mana && !einmal && /\{T\}[^.\n]*: Add/.test(k.text))) rollen.push('ramp');
  if (hat(KARTEN)) rollen.push('karten');
  const sweeper = k.tags.includes('sweeper') || k.tags.includes('sweeper-one-sided');
  if (sweeper) rollen.push('sweeper');
  if (!sweeper && k.tags.includes('spot-removal') && hat(REMOVAL) && !k.tags.includes('removal-land')) rollen.push('removal');
  if (k.tags.some((t) => /^counterspell/.test(t) && t !== 'counterspell-ability')) rollen.push('konter');
  if (hat(SCHUTZ)) rollen.push('schutz');
  if (k.tags.some((t) => (/^tutor(-|s-)/.test(t) || t === 'gamble') && !KEIN_TUTOR.test(t))) rollen.push('tutor');
  if (hat(REKURSION)) rollen.push('rekursion');
  if (k.tags.includes('alternate-win-condition') || /you win the game|infect|extra turn/i.test(k.text) || (k.mw >= 6 && /\b(Creature|Planeswalker)\b/.test(k.typ))) rollen.push('sieg');
  return rollen;
}

module.exports = { ROLLEN, rollenVon, istLand, istStandardland, istLandRueckseite };
