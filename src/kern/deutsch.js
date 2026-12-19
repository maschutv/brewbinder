// Gedruckte deutsche Namen, Typen und Regeltexte für die Suche. Der Grundstock liegt der App bei
// (tools/deutsch.js), neuere Sets kommen beim Laden der Kartendaten von Scryfall dazu.

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { hole } = require('./netz.js');
const { liesJson, schreibeJson } = require('./speicher.js');

const GRUNDSTOCK = path.join(__dirname, 'deutsch.json.gz');
const RUECKBLICK_MS = 90 * 864e5; // Deutsche Drucke trägt Scryfall oft erst einige Wochen nach Erscheinen ein.
const MAX_SEITEN = 60;

/** Nimmt einen deutschen Druck auf. Die jüngste Fassung gewinnt, ältere abweichende Namen bleiben auffindbar. */
function sammleDeutsch(karten, k) {
  const id = k.oracle_id ?? k.card_faces?.[0]?.oracle_id;
  const flaechen = k.layout === 'reversible_card' ? k.card_faces.slice(0, 1) : k.card_faces ?? [];
  // Bei geteilten Karten steht auf beiden Hälften manchmal schon der ganze Name.
  const feld = (f, trenner) => (k.layout !== 'reversible_card' && k[f]) || flaechen.find((x) => x[f]?.includes(' // '))?.[f] || (flaechen.some((x) => x[f]) ? flaechen.map((x) => x[f] ?? '').join(trenner) : '');
  const name = feld('printed_name', ' // ');
  if (!id || !name) return;
  const e = karten.get(id) ?? { namen: new Map(), typ: ['', ''], text: ['', ''] };
  const tag = k.released_at ?? '';
  if (name !== k.name && tag >= (e.namen.get(name) ?? '')) e.namen.set(name, tag);
  for (const [ziel, wert] of [['typ', feld('printed_type_line', ' // ')], ['text', feld('printed_text', '\n//\n')]]) if (wert && tag >= e[ziel][0]) e[ziel] = [tag, wert];
  karten.set(id, e);
}

/** { id: [[Name, ältere Namen …], Typ, Text] }; ohne Namen, wenn die Karte auf Deutsch genauso heißt */
const verdichteDeutsch = (karten) => Object.fromEntries([...karten].map(([id, e]) => [id, [[...e.namen].sort((a, b) => b[1].localeCompare(a[1])).map(([n]) => n), e.typ[1], e.text[1]]]));

function liesDeutsch(ordner) {
  const grund = fs.existsSync(GRUNDSTOCK) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(GRUNDSTOCK))) : { stand: '', karten: {} };
  const neu = liesJson(path.join(ordner, 'deutsch.json'), {});
  for (const [id, [namen, typ, text]] of Object.entries(neu)) {
    const alt = grund.karten[id] ?? [[], '', ''];
    grund.karten[id] = [[...new Set([...namen, ...alt[0]])], typ || alt[1], text || alt[2]];
  }
  return grund;
}

/** Holt die deutschen Karten, die seit dem Grundstock erschienen sind. */
async function ergaenzeDeutsch(ordner, laden = async (url) => (await hole(url)).json()) {
  const { stand } = liesDeutsch(ordner);
  if (!stand) return 0;
  const seit = new Date(Date.parse(stand) - RUECKBLICK_MS).toISOString().slice(0, 10);
  const karten = new Map();
  let url = `https://api.scryfall.com/cards/search?${new URLSearchParams({ q: `lang:de date>=${seit}`, unique: 'prints', order: 'released' })}`;
  for (let seite = 0; url && seite < MAX_SEITEN; seite++) {
    const d = await laden(url);
    for (const k of d.data) sammleDeutsch(karten, k);
    url = d.has_more ? d.next_page : null;
  }
  if (karten.size) schreibeJson(path.join(ordner, 'deutsch.json'), verdichteDeutsch(karten));
  return karten.size;
}

module.exports = { sammleDeutsch, verdichteDeutsch, liesDeutsch, ergaenzeDeutsch };
