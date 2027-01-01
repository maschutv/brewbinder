// Übersetzt die internen Adressen der Oberfläche in Dateien bzw. Bildquellen.
// Ohne Electron-Abhängigkeit, damit die Sicherheitsregeln testbar sind.

const path = require('node:path');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
const GROESSEN = { thumb: 'webp', grid: 'webp', display: 'webp', art: 'webp', normal: 'jpg', large: 'jpg' }; // normal für den Editionsvergleich beim Scannen, large zum Drucken: JPG wandert unverändert ins PDF.

/** app://ui/… → { datei, typ } innerhalb von `wurzel`, sonst null. */
function oberflaechenDatei(wurzel, adresse) {
  let url;
  let rel;
  try {
    url = new URL(adresse);
    rel = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  if (url.protocol !== 'app:' || url.host !== 'ui' || rel.includes('\0')) return null;
  const basis = path.resolve(wurzel);
  const datei = path.resolve(basis, `.${path.posix.normalize(`/${rel}`)}`);
  if (!datei.startsWith(basis + path.sep)) return null;
  const typ = MIME[path.extname(datei).toLowerCase()];
  return typ ? { datei, typ } : null;
}

/**
 * karte://bild/<größe>/<front|back>/<scryfall-id> und karte://symbol/<code>
 * → { quelle, ablage, typ } oder null
 * tausch: Druck → Druck, dessen Bild stattdessen gezeigt wird (deutsche Fassung); Ausschnitte ohne Schrift bleiben, wie sie sind.
 */
function bildQuelle(adresse, tausch = null) {
  let url;
  try {
    url = new URL(adresse);
  } catch {
    return null;
  }
  if (url.protocol !== 'karte:') return null;
  const teile = url.pathname.split('/').filter(Boolean);
  if (url.host === 'symbol' && teile.length === 1 && /^[A-Z0-9]{1,5}$/.test(teile[0])) {
    return { quelle: `https://svgs.scryfall.io/card-symbols/${teile[0]}.svg`, ablage: path.join('symbole', `${teile[0]}.svg`), typ: 'image/svg+xml' };
  }
  const [groesse, seite, gefragt] = teile;
  const id = (groesse !== 'art' && tausch?.get(gefragt)) || gefragt;
  if (url.host !== 'bild' || teile.length !== 3 || !Object.hasOwn(GROESSEN, groesse) || !['front', 'back'].includes(seite) || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return null;
  const endung = GROESSEN[groesse];
  return { quelle: `https://cards.scryfall.io/${groesse}/${seite}/${id[0]}/${id[1]}/${id}.${endung}`, ablage: path.join(groesse, seite, id.slice(0, 2), `${id}.${endung}`), typ: endung === 'jpg' ? 'image/jpeg' : 'image/webp' };
}

/** Links, die im Standardbrowser geöffnet werden dürfen. */
function erlaubterLink(adresse) {
  try {
    const url = new URL(adresse);
    if (url.protocol === 'https:' && url.host === 'github.com') return url.pathname.startsWith('/maschutv/brewbinder/');
    return url.protocol === 'https:' && ['www.cardmarket.com', 'scryfall.com', 'edhrec.com', 'commanderspellbook.com'].includes(url.host);
  } catch {
    return false;
  }
}

module.exports = { oberflaechenDatei, bildQuelle, erlaubterLink };
