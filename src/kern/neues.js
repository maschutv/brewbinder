// „Was ist neu“: Die Texte aus neues.json, die neueste Version zuerst. Die Datei liegt auch neben jedem geladenen Update.

const path = require('node:path');
const { istNeuer } = require('./update.js');

/** Liest die Texte aus einem Ordner. Ältere Versionen haben die Datei nicht; dann ist die Liste leer. */
function liesNeues(dateien, ordner) {
  try {
    const texte = (l) => (Array.isArray(l) ? l.filter((t) => typeof t === 'string') : []);
    return JSON.parse(dateien.readFileSync(path.join(ordner, 'neues.json'), 'utf8')).map((e) => ({ version: String(e.version), de: texte(e.de), en: texte(e.en) }));
  } catch {
    return [];
  }
}

/** Alles nach der Version „seit“ (null = alles) in einer Sprache: [{ version, punkte }] */
const neuesSeit = (liste, seit, sprache) => liste.filter((e) => !seit || istNeuer(e.version, seit)).map((e) => ({ version: e.version, punkte: e[sprache] })).filter((e) => e.punkte.length);

module.exports = { liesNeues, neuesSeit };
