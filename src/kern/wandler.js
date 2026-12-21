// Macht aus den großen Scryfall-Paketen (alle Drucke, Community-Rollen) die kompakten Dateien der Kartenbank.
// Läuft als eigener Arbeitsfaden, damit die App währenddessen bedienbar bleibt.

const fs = require('node:fs');
const { tr, gebietsschema } = require('./sprache.js');
const path = require('node:path');
const zlib = require('node:zlib');
const readline = require('node:readline');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { parentPort, workerData, isMainThread } = require('node:worker_threads');
const { hole } = require('./netz.js');
const { ergaenzeDeutsch } = require('./deutsch.js');
const { ergaenzeTokens } = require('./tokens.js');
const { schreibeJson } = require('./speicher.js');
const { LEGAL_BIT } = require('./formate.js');
const { istKommandeur } = require('./kommandeur.js');

const VERSION = 1;
const KEINE_KARTEN = new Set(['art_series', 'token', 'double_faced_token', 'emblem', 'planar', 'scheme', 'vanguard', 'front_card']);
const ZWEI_BILDER = new Set(['transform', 'modal_dfc', 'reversible_card', 'meld']);
const FINISH = { nonfoil: 1, foil: 2, etched: 4 };
// Tags ohne Aussage zur Spielwirkung (Namenswitze, Zyklen, Gestaltung ...)
const TAG_RAUSCHEN = /^(cycle-|vertical-cycle|alliteration|single-english|punny|namesake|unique-|potentially-|type-errata|type-addition|fun-ruling|bear-with|burn-with|wind-drake|unnoted|untracked|draft-|face-commander|alt-commander|card-names|front-card|virtual-|french-vanilla|digital-only|staple-with|pair-commander|art-|artist-|flavor-|watermark-|clothing-|set-matters|format-|other-games|rules-text|ability$|triggered-ability|activated-ability|single-target|intervening|delayed-trigger|reflexive|multiple-targets|modal$|symmetrical|self-replacement|more-expensive|cheaper-than|drawback|name-matters|counterspell-with-set|ramp-with-set|hate-set-mechanic|typal-coupling|noncreature-typal|exile-self|per-player)/;

const zeilenAus = (strom) => readline.createInterface({ input: strom, crlfDelay: Infinity });
const zahl = (s) => (s === null || s === undefined ? null : Number(s));
const teil = (karte, feld) => karte[feld] ?? (karte.card_faces ?? []).map((f) => f[feld]).find((w) => w !== undefined);
const farbcode = (liste) => 'WUBRG'.split('').filter((f) => (liste ?? []).includes(f)).join('');

/** Wie gut eignet sich ein Druck als Standardbild einer Karte? */
function druckGuete(k) {
  let p = 0;
  if (k.lang === 'en') p += 50;
  if (!k.digital) p += 40;
  if (['expansion', 'core', 'commander', 'draft_innovation', 'masters'].includes(k.set_type)) p += 20;
  if (!k.promo && !k.full_art && k.border_color === 'black') p += 10;
  if (k.highres_image) p += 8;
  if (!(k.frame_effects ?? []).some((e) => ['showcase', 'extendedart', 'inverted'].includes(e))) p += 6;
  return p + Number(k.released_at.slice(0, 4)) / 1000;
}

/** Günstigster Druck; ein einzelner, unglaubwürdig niedriger Ausreißer (Fehlpreis) wird übergangen. */
function marktpreis(preise) {
  const [erster = null, zweiter = null] = preise.sort((a, b) => a - b);
  return zweiter !== null && erster * 3 < zweiter ? zweiter : erster;
}

function baueKarte(k, oracle) {
  const flaechen = k.card_faces ?? [];
  const typ = k.type_line ?? flaechen.map((f) => f.type_line).join(' // ');
  let legal = 0;
  let beschr = 0;
  for (const [schluessel, stand] of Object.entries(k.legalities)) {
    const bit = LEGAL_BIT[schluessel];
    if (!bit) continue;
    if (stand === 'legal') legal |= bit;
    if (stand === 'restricted') beschr |= bit;
  }
  const karte = {
    id: oracle,
    name: k.layout === 'reversible_card' ? flaechen[0].name : k.name,
    kosten: k.mana_cost || flaechen.map((f) => f.mana_cost).filter(Boolean).join(' // '),
    mw: k.cmc ?? flaechen[0]?.cmc ?? 0,
    typ: k.layout === 'reversible_card' ? flaechen[0].type_line : typ,
    text: k.oracle_text ?? flaechen.map((f) => f.oracle_text ?? '').join('\n//\n'),
    sta: teil(k, 'power') ?? null,
    wid: teil(k, 'toughness') ?? null,
    loy: teil(k, 'loyalty') ?? null,
    farben: farbcode(k.colors ?? flaechen.flatMap((f) => f.colors ?? [])),
    ident: farbcode(k.color_identity),
    stich: k.keywords ?? [],
    mana: (k.produced_mana ?? []).filter((m) => 'WUBRGC'.includes(m)).join(''),
    legal,
    beschr,
    rang: k.edhrec_rank ?? null,
    gc: Boolean(k.game_changer),
    layout: k.layout,
  };
  karte.kommandeur = istKommandeur(karte);
  return karte;
}

/** quelle: Zeitpunkt, zu dem Scryfall die geladenen Daten erstellt hat; so lässt sich später sehen, ob es neuere gibt. */
async function wandle(defaultStrom, tagStrom, ordner, melde = () => {}, quelle = null) {
  const karten = new Map();
  const drucke = [];
  const sets = {};
  let gelesen = 0;
  for await (const zeile of zeilenAus(defaultStrom)) {
    if (!zeile.startsWith('{')) continue;
    const k = JSON.parse(zeile);
    if (++gelesen % 10000 === 0) melde(tr`Karten werden eingelesen … ${gelesen.toLocaleString(gebietsschema())}`);
    if (KEINE_KARTEN.has(k.layout)) continue;
    const oracle = k.oracle_id ?? k.card_faces?.[0]?.oracle_id;
    if (!oracle) continue;
    const guete = druckGuete(k);
    let eintrag = karten.get(oracle);
    if (!eintrag) karten.set(oracle, (eintrag = { karte: baueKarte(k, oracle), guete: -1, preise: [], seit: k.released_at, papier: false }));
    const zweiBilder = ZWEI_BILDER.has(k.layout) && Boolean(k.card_faces?.[1]?.image_uris);
    if (guete > eintrag.guete) {
      eintrag.guete = guete;
      eintrag.karte.druck = k.id;
      eintrag.karte.rueck = zweiBilder;
    }
    if (k.released_at < eintrag.seit) eintrag.seit = k.released_at;
    const papier = k.games.includes('paper');
    if (papier) eintrag.papier = true;
    const eur = zahl(k.prices.eur);
    const eurFoil = zahl(k.prices.eur_foil ?? k.prices.eur_etched);
    const guenstig = eur ?? eurFoil;
    if (papier && guenstig !== null && k.set_type !== 'memorabilia') eintrag.preise.push(guenstig);
    sets[k.set] ??= [k.set_name, k.released_at];
    drucke.push([
      k.id, oracle, k.set, k.collector_number, k.rarity,
      k.finishes.reduce((s, f) => s | (FINISH[f] ?? 0), 0),
      eur, eurFoil, k.released_at, zweiBilder ? 1 : 0, papier ? 1 : 0,
    ]);
  }

  melde(tr('Kartenrollen werden zugeordnet …'));
  const tagListe = [];
  const tagsJeKarte = new Map();
  for await (const zeile of zeilenAus(tagStrom)) {
    if (!zeile.startsWith('{')) continue;
    const t = JSON.parse(zeile);
    if (!t.taggings.length || TAG_RAUSCHEN.test(t.slug)) continue;
    const nr = tagListe.push(t.slug) - 1;
    for (const { oracle_id: o } of t.taggings) {
      if (!tagsJeKarte.has(o)) tagsJeKarte.set(o, []);
      tagsJeKarte.get(o).push(nr);
    }
  }

  const liste = [...karten.values()].map((e) => ({ ...e.karte, eur: marktpreis(e.preise), seit: e.seit, papier: e.papier, tags: tagsJeKarte.get(e.karte.id) ?? [] }));
  if (liste.length < 20000) throw new Error(tr('Die Kartendaten sind unvollständig angekommen. Der alte Stand bleibt erhalten.'));
  schreibeJson(path.join(ordner, 'drucke.json'), { sets, drucke });
  schreibeJson(path.join(ordner, 'karten.json'), { version: VERSION, stand: new Date().toISOString(), quelle, tags: tagListe, karten: liste });
  return { karten: liste.length, drucke: drucke.length };
}

async function ladeUndWandle(ordner, melde) {
  melde(tr('Verzeichnis der Kartendaten wird geladen …'));
  const { data } = await (await hole('https://api.scryfall.com/bulk-data')).json();
  const paket = (typ) => {
    const p = data.find((d) => d.type === typ);
    if (!p?.jsonl_download_uri) throw new Error(tr`Scryfall bietet das Paket „${typ}“ nicht mehr in der erwarteten Form an.`);
    return p;
  };
  const temp = path.join(ordner, 'download');
  fs.mkdirSync(temp, { recursive: true });
  try {
    const dateien = {};
    for (const typ of ['oracle_tags', 'default_cards']) {
      const p = paket(typ);
      melde(tr`Kartendaten werden geladen (${Math.round(p.compressed_size / 1e6)} MB) …`);
      const antwort = await hole(p.jsonl_download_uri, { zeitlimit: 600000 });
      dateien[typ] = path.join(temp, `${typ}.jsonl.gz`);
      await pipeline(Readable.fromWeb(antwort.body), fs.createWriteStream(dateien[typ]));
    }
    const entpackt = (d) => fs.createReadStream(d).pipe(zlib.createGunzip());
    const ergebnis = await wandle(entpackt(dateien.default_cards), entpackt(dateien.oracle_tags), ordner, melde, paket('default_cards').updated_at ?? null);
    melde(tr('Deutsche Kartennamen werden ergänzt …'));
    await ergaenzeDeutsch(ordner).catch(() => {}); // Nur ein Zusatz: Der Grundstock liegt der App bei.
    await ergaenzeTokens(ordner).catch(() => {});
    return ergebnis;
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

if (!isMainThread && workerData?.aufgabe === 'wandeln') {
  ladeUndWandle(workerData.ordner, (text) => parentPort.postMessage({ text }))
    .then((ergebnis) => parentPort.postMessage({ fertig: ergebnis }))
    .catch((f) => parentPort.postMessage({ fehler: f.message }));
}

module.exports = { wandle, baueKarte, VERSION };
