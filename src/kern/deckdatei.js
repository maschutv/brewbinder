// Decklisten als Text: lesen (ManaBox, Arena, Moxfield, MTGGoldfish, MTGO …), schreiben und aus Dateien Decks machen.

const { verdichte, pruefe, maxKopien } = require('./decks.js');
const { darfAnfuehren, passtZusammen } = require('./kommandeur.js');

const UEBERSCHRIFT = {
  deck: 'haupt', main: 'haupt', maindeck: 'haupt', 'main deck': 'haupt', mainboard: 'haupt', hauptdeck: 'haupt',
  commander: 'kommandeur', commanders: 'kommandeur', kommandeur: 'kommandeur', oathbreaker: 'kommandeur', 'signature spell': 'kommandeur',
  sideboard: 'side', side: 'side', companion: 'side', maybeboard: 'vielleicht', maybe: 'vielleicht', considering: 'vielleicht', vielleicht: 'vielleicht',
  token: 'auslassen', tokens: 'auslassen',
};
const FOIL_ZEICHEN = { F: 'foil', E: 'etched' };

const MIT_KOMMANDEUR = ['commander', 'oathbreaker', 'standardbrawl', 'tlr'];
// Vom engsten zum weitesten Format: Das erste, dessen Regeln das Deck erfüllt, passt am besten.
const OHNE_KOMMANDEUR = ['pauper', 'standard', 'pioneer', 'modern', 'premodern', 'legacy', 'vintage', 'frei', 'limited'];

/**
 * Zerlegt eine Zeile wie „1x Sol Ring (C21) 263 *F*“. Alles nach dem Namen ist freiwillig; *F* = Foil, *E* = Etched.
 * Liefert null, wenn keine Karte erkannt wird.
 */
function liesZeile(zeile, bank) {
  const [, sb, menge, rest] = zeile.match(/^(SB:\s*)?(?:(\d+)x?\s+)?(.+)$/i);
  const anzahl = Number(menge ?? 1);
  const [, ohneFoil, zeichen] = rest.match(/^(.*?)(?:\s*\*([A-Z]+)\*)?$/i);
  const [, name, set, nr] = ohneFoil.match(/^(.*?)(?:\s+[([]([A-Za-z0-9]{2,6})[)\]](?:\s+(\S+))?)?\s*$/);
  const genau = set && nr ? bank.findeDruck(set, nr) : null;
  // Fremdsprachige Namen kennt die Kartenbank nicht; Set und Nummer sind dann trotzdem eindeutig.
  const k = bank.findeName(name) ?? (genau && bank.karte(genau.karte));
  if (!k || anzahl < 1 || anzahl > 999) return null;
  const druck = genau?.karte === k.id ? genau.id : set && bank.druckeJeKarte.get(k.id)?.find((d) => d.set === set.toLowerCase())?.id;
  const foil = FOIL_ZEICHEN[zeichen?.toUpperCase()];
  return { karte: k.id, anzahl, side: Boolean(sb), ...(druck && { druck }), ...(foil && { foil }) };
}

function leseText(text, bank) {
  const karten = [];
  const unbekannt = [];
  let zone = 'haupt';
  let hatUeberschrift = false;
  for (const roh of text.split(/\r?\n/)) {
    const zeile = roh.trim();
    if (!zeile) {
      // Nach dem Kommandeur-Block folgt auch ohne eigene Überschrift das Hauptdeck.
      if (zone === 'kommandeur' && karten.some((e) => e.zone === 'kommandeur')) zone = 'haupt';
      // MTGO-Listen trennen das Sideboard nur durch eine Leerzeile.
      if (!hatUeberschrift && zone === 'haupt' && karten.reduce((s, e) => s + e.anzahl, 0) >= 60) zone = 'side';
      continue;
    }
    const kopf = zeile.replace(/^(\/\/|#+)\s*/, '').replace(/[:\s]*(\(\d+\))?[:\s]*$/, '').toLowerCase();
    if (Object.hasOwn(UEBERSCHRIFT, kopf)) {
      zone = UEBERSCHRIFT[kopf];
      hatUeberschrift = true;
      continue;
    }
    if (zeile.startsWith('//') || zeile.startsWith('#') || zone === 'auslassen') continue;
    const treffer = liesZeile(zeile, bank);
    if (!treffer) unbekannt.push(zeile);
    else {
      const { side, ...eintrag } = treffer;
      karten.push({ ...eintrag, zone: side ? 'side' : zone });
    }
  }
  return { karten: verdichte(karten), unbekannt, hatUeberschrift };
}

/** mitDruck: Set, Nummer und Foil-Zeichen anhängen, soweit am Eintrag bekannt (ManaBox, Moxfield). */
function alsText(deck, bank, { mitDruck = false } = {}) {
  const zeile = (e) => {
    const d = mitDruck && bank.drucke.get(e.druck);
    const foil = mitDruck && { foil: ' *F*', etched: ' *E*' }[e.foil];
    return `${e.anzahl} ${bank.karte(e.karte)?.name ?? '?'}${d ? ` (${d.set.toUpperCase()}) ${d.nr}` : ''}${foil || ''}`;
  };
  const block = (titel, zone) => {
    const z = deck.karten.filter((e) => e.zone === zone);
    return z.length ? [titel, ...z.map(zeile)].join('\n') : null;
  };
  return [block('Commander', 'kommandeur'), block('Deck', 'haupt'), block('Sideboard', 'side'), block('Maybeboard', 'vielleicht')].filter(Boolean).join('\n\n') + '\n';
}

/** Dateien aus verschiedenen Programmen: UTF-8, UTF-16 oder alte Windows-Kodierung. */
function dekodiere(puffer) {
  if (puffer[0] === 0xff && puffer[1] === 0xfe) return puffer.toString('utf16le').slice(1);
  const text = puffer.toString('utf8').replace(/^\ufeff/, '');
  return text.includes('\ufffd') ? puffer.toString('latin1') : text;
}

/** Sucht den Anführer in einer Liste ohne entsprechende Überschrift; liefert 0, 1 oder 2 Karten. */
function findeKommandeur(karten) {
  const ident = new Set(karten.flatMap((k) => [...k.ident]));
  const deckt = (...fuehrer) => [...ident].every((c) => fuehrer.some((k) => k.ident.includes(c)));
  const moeglich = (k) => k && darfAnfuehren(k, 'commander');
  const [a, b] = karten;
  if (moeglich(a) && moeglich(b) && passtZusammen(a, b) && deckt(a, b)) return [a, b];
  if (moeglich(a) && deckt(a)) return [a];
  const alle = karten.filter((k) => moeglich(k) && deckt(k));
  return alle.length === 1 ? alle : [];
}

/** Macht aus dem Inhalt einer Textdatei ein Deck; Format und Kommandeur werden erkannt, wenn die Datei sie nicht nennt. */
function deckAusDatei(dateiname, text, bank) {
  const gelesen = leseText(text, bank);
  let { karten } = gelesen;
  const k = (e) => bank.karte(e.karte);
  const aktiv = karten.filter((e) => e.zone !== 'vielleicht');
  const summe = aktiv.reduce((s, e) => s + e.anzahl, 0);
  const einzeln = aktiv.every((e) => maxKopien(k(e), 'commander') >= e.anzahl);
  const angefuehrt = karten.filter((e) => e.zone === 'kommandeur');
  const wieCommander = angefuehrt.length > 0 || (einzeln && summe >= 90 && summe <= 101);

  if (angefuehrt.length > 2) {
    // Überschrift „Commander“, aber keine Trennung zum Rest: nur die erste Karte führt an.
    karten = karten.map((e) => (e.zone === 'kommandeur' && e !== angefuehrt[0] ? { ...e, zone: 'haupt' } : e));
  } else if (wieCommander && !angefuehrt.length) {
    if (!gelesen.hatUeberschrift) karten = karten.map((e) => (e.zone === 'side' ? { ...e, zone: 'haupt' } : e));
    const fuehrer = findeKommandeur(aktiv.map(k));
    karten = karten.map((e) => (e.zone === 'haupt' && fuehrer.includes(k(e)) ? { ...e, zone: 'kommandeur' } : e));
  }

  const format = (wieCommander ? MIT_KOMMANDEUR : OHNE_KOMMANDEUR)
    .map((id) => ({ id, fehler: pruefe({ format: id, karten }, bank).length }))
    .reduce((bestes, f) => (f.fehler < bestes.fehler ? f : bestes)).id;
  return { name: dateiname.replace(/\.[a-z0-9]{1,4}$/i, '').trim().slice(0, 120), format, karten: verdichte(karten), unbekannt: gelesen.unbekannt, anzahl: summe };
}

/** Gültiger Windows-Dateiname aus einem Decknamen. */
const dateiname = (name) => name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').replace(/^(con|prn|aux|nul|com\d|lpt\d)$/i, '$1_').slice(0, 100) || 'Deck';

module.exports = { leseText, alsText, deckAusDatei, dekodiere, dateiname };
