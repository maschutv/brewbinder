// Decks für den Spielkern (Forge-Format) und die fertigen Decks, die er mitbringt.

const fs = require('node:fs');
const path = require('node:path');

/** Welche Karten kennt der Spielkern, und unter welchem Kürzel führt er die Editionen? ordner: der Ordner mit res/ */
function liesEditionen(ordner) {
  const namen = new Set();
  const sets = new Map(); // Scryfall-Kürzel (klein) → { code, namen }
  const verzeichnis = path.join(ordner, 'res', 'editions');
  for (const datei of fs.readdirSync(verzeichnis)) {
    if (!datei.endsWith('.txt')) continue;
    const text = fs.readFileSync(path.join(verzeichnis, datei), 'utf8');
    const feld = (n) => text.match(new RegExp(`^${n}=(.*)$`, 'm'))?.[1].trim();
    const code = feld('Code');
    if (!code) continue;
    const karten = new Set();
    const start = text.search(/^\[cards\]/m);
    if (start >= 0) {
      for (const zeile of text.slice(start).split(/\r?\n/)) {
        const m = zeile.match(/^\S+ (?:[A-Z] )?([^@[\]]+?)\s*(?:@.*)?$/);
        if (m && !/^\[/.test(zeile)) karten.add(m[1].toLowerCase());
      }
    }
    for (const n of karten) namen.add(n);
    sets.set((feld('ScryfallCode') ?? code).toLowerCase(), { code, namen: karten });
  }
  return { namen, sets };
}

/** Name, unter dem der Spielkern eine Karte führt: geteilte Karten ganz, Karten mit zwei Seiten nur mit der Vorderseite. */
const kernName = (k) => (['split', 'aftermath'].includes(k.layout) ? k.name : k.name.split(' // ')[0]);

/** Name, den ein Deck im Spielkern bekommt; er wird dort auch zum Dateinamen. */
const deckName = (n) => n.replace(/[\\/:*?"<>|\r\n]/g, ' ').trim() || 'Deck';

/**
 * deck: { name, karten: [{ name, layout, anzahl, zone, set }] }
 * Liefert { name, text, unbekannt: Kartennamen, die der Spielkern nicht kennt }. Die lässt er beim Spielen weg.
 */
function deckText(deck, editionen) {
  const unbekannt = new Set();
  const name = deckName(deck.name);
  const zeile = (e) => {
    const karte = kernName(e);
    if (!editionen.namen.has(karte.toLowerCase())) unbekannt.add(karte);
    const set = e.set && editionen.sets.get(e.set.toLowerCase());
    return `${e.anzahl} ${karte}${set?.namen.has(karte.toLowerCase()) ? `|${set.code}` : ''}`;
  };
  const block = (titel, zone) => [`[${titel}]`, ...deck.karten.filter((e) => e.zone === zone).map(zeile)];
  return { name, text: ['[metadata]', `Name=${name}`, ...block('Commander', 'kommandeur'), ...block('Main', 'haupt'), ...block('Sideboard', 'side'), ''].join('\n'), unbekannt: [...unbekannt] };
}

/** Ein fertiges Deck: { name, kurz, jahr, chef: [Namen], karten: [{ name, anzahl }] } */
function liesFertigdeck(text) {
  const name = text.match(/^name=(.*)$/im)?.[1].trim();
  const abschnitt = (titel) => (text.match(new RegExp(`^\\[${titel}\\]\\s*\\r?\\n((?:(?!\\[).*(?:\\r?\\n|$))*)`, 'im'))?.[1] ?? '').split(/\r?\n/).map((z) => z.match(/^(\d+) ([^|]+?)\+?(?:\|.*)?$/)).filter(Boolean).map((m) => ({ name: m[2].trim(), anzahl: Number(m[1]) }));
  const chef = abschnitt('Commander');
  const m = name?.match(/^(.*?) \[.*?\] \[(\d{4})\]$/);
  return name ? { name, kurz: m?.[1] ?? name, jahr: m?.[2] ?? '', chef: chef.map((k) => k.name), karten: [...chef, ...abschnitt('Main')] } : null;
}

/** Alle fertigen Decks: { commander: […], klassisch: […] } */
function liesFertigdecks(ordner) {
  const aus = (unter) => fs.readdirSync(path.join(ordner, 'res', 'quest', unter)).filter((n) => n.endsWith('.dck'))
    .map((n) => liesFertigdeck(fs.readFileSync(path.join(ordner, 'res', 'quest', unter, n), 'utf8'))).filter((d) => d?.karten.length);
  return { commander: aus('commanderprecons').filter((d) => d.chef.length), klassisch: aus('precons').filter((d) => !d.chef.length) };
}

module.exports = { liesEditionen, kernName, deckName, deckText, liesFertigdeck, liesFertigdecks };
