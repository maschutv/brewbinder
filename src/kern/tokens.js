// Tokens und Emblems mit Bild: was es gibt und welche Karten sie erzeugen. Der Grundstock liegt der App bei
// (tools/tokens.js), neuere Sets kommen beim Laden der Kartendaten von Scryfall dazu.

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { hole } = require('./netz.js');
const { liesJson, schreibeJson } = require('./speicher.js');

const GRUNDSTOCK = path.join(__dirname, 'tokens.json.gz');
const RUECKBLICK_MS = 60 * 864e5;
const MAX_SEITEN = 60;
const SUCHE = '(layout:token or layout:emblem or layout:double_faced_token or layout:flip_token) lang:en game:paper';

const KEIN_TOKEN = /^(Token|Stickers|Event|Boss|Elite Creature.*)?$/;
const SPIELHILFE = /Monarch|Initiative|Blessing|The Ring|Speed|Day|Radiation|Engines|Undercity/;

const farben = (liste) => 'WUBRG'.split('').filter((f) => (liste ?? []).includes(f)).join('');
const flaeche = (f) => ({ name: f.name, typ: (f.type_line ?? '').replace(/^Token /, ''), text: f.oracle_text ?? '', sta: f.power ?? null, wid: f.toughness ?? null, farben: farben(f.colors) });
const schluessel = (f) => [f.name, f.typ, f.sta, f.wid, f.farben, f.text.replace(/ ?\([^)]*\)/g, '').replace(/this (artifact|creature|enchantment|land)/g, 'this token')].join('|');

/** Bevorzugt normale, scharfe Bilder aus gewöhnlichen Sets; bei Gleichstand das jüngste. */
function guete(k) {
  return (k.image_status === 'highres_scan' ? 80 : 0) + (k.set_type === 'token' ? 20 : 0) + (k.promo_types?.includes('universesbeyond') ? 0 : 30) + (k.promo || k.border_color === 'borderless' ? 0 : 10) + Number(k.released_at.slice(0, 4)) / 1000;
}

/** Nimmt einen Druck auf. Die Rückseite zählt nur dann zum selben Token, wenn es sich im Spiel umdreht. */
function sammleToken(tokens, k) {
  const seiten = (k.card_faces ?? [k]).map(flaeche);
  const quellen = (k.all_parts ?? []).filter((p) => p.component === 'combo_piece').map((p) => p.name);
  const dreht = seiten.length > 1 && /\btransforms?\b/i.test(seiten[0].text);
  for (const [i, f] of (dreht ? seiten.slice(0, 1) : seiten).entries()) {
    if (KEIN_TOKEN.test(f.typ) || (f.typ === 'Card' && !SPIELHILFE.test(f.name))) continue; // Platzhalter, Sticker, Werbekarten
    const s = schluessel(f);
    const e = tokens.get(s) ?? { ...f, guete: -1, von: new Set(), vielleicht: new Set() };
    tokens.set(s, e);
    // Bei zwei verschiedenen Tokens auf einer Karte steht nicht dabei, welche Karte welches erzeugt.
    for (const q of quellen) (seiten.length > 1 && !dreht ? e.vielleicht : e.von).add(q);
    const g = guete(k) - (i ? 5 : 0);
    if (g <= e.guete) continue;
    Object.assign(e, { guete: g, druck: k.id, rueckseite: i > 0, zweite: dreht ? seiten[1] : null });
  }
}

const verdichteTokens = (tokens) => [...tokens.values()].map(({ guete: _, von, vielleicht, zweite, rueckseite, ...t }) => ({
  ...t, ...(rueckseite && { rueckseite }), ...(zweite && { zweite }), von: [...von], ...(!von.size && vielleicht.size && { vielleicht: [...vielleicht] }),
}));

async function holeTokens(zusatz = '', laden = async (url) => (await hole(url)).json()) {
  const tokens = new Map();
  let url = `https://api.scryfall.com/cards/search?${new URLSearchParams({ q: `${SUCHE} ${zusatz}`.trim(), unique: 'prints', order: 'released', include_extras: 'true' })}`;
  for (let seite = 0; url && seite < MAX_SEITEN; seite++) {
    const d = await laden(url);
    for (const k of d.data) sammleToken(tokens, k);
    url = d.has_more ? d.next_page : null;
  }
  return verdichteTokens(tokens);
}

/** Grundstock samt der später dazugekommenen Tokens. */
function liesTokens(ordner) {
  const { stand, tokens } = fs.existsSync(GRUNDSTOCK) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(GRUNDSTOCK))) : { stand: '', tokens: [] };
  const alle = new Map(tokens.map((t) => [schluessel(t), t]));
  for (const t of liesJson(path.join(ordner, 'tokens.json'), [])) {
    const alt = alle.get(schluessel(t));
    if (alt) alt.von = [...new Set([...alt.von, ...t.von])];
    else alle.set(schluessel(t), t);
  }
  return { stand, tokens: [...alle.values()] };
}

/** Holt die Tokens, die seit dem Grundstock erschienen sind. */
async function ergaenzeTokens(ordner, laden) {
  const { stand } = liesTokens(ordner);
  if (!stand) return 0;
  const neu = await holeTokens(`date>=${new Date(Date.parse(stand) - RUECKBLICK_MS).toISOString().slice(0, 10)}`, laden);
  if (neu.length) schreibeJson(path.join(ordner, 'tokens.json'), neu);
  return neu.length;
}

module.exports = { sammleToken, verdichteTokens, holeTokens, liesTokens, ergaenzeTokens };
