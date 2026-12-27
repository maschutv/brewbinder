// Alle Netzzugriffe des Dienstes laufen hier durch: feste Liste erlaubter Server,
// Mindestabstand je Server (Vorgabe der Anbieter), Zeitlimit, ein Wiederholversuch, Zwischenspeicher.

const crypto = require('node:crypto');
const { tr } = require('./sprache.js');
const fs = require('node:fs');
const path = require('node:path');
const { liesJson, schreibeJson } = require('./speicher.js');
const { version } = require('../../package.json');

const ABSTAND_MS = {
  'api.scryfall.com': 500,
  'data.scryfall.io': 0,
  'json.edhrec.com': 400,
  'backend.commanderspellbook.com': 500,
  'www.mtgo.com': 500,
};
const KOPF = { 'User-Agent': `Brewbinder/${version}`, Accept: 'application/json;q=0.9,*/*;q=0.8' };

const naechster = new Map();
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

async function anDerReihe(host) {
  const jetzt = Date.now();
  const start = Math.max(jetzt, naechster.get(host) ?? 0);
  naechster.set(host, start + ABSTAND_MS[host]);
  if (start > jetzt) await warte(start - jetzt);
}

class NetzFehler extends Error {
  constructor(text, status = 0) {
    super(text);
    this.status = status;
  }
}

async function hole(adresse, { methode = 'GET', json, zeitlimit = 30000 } = {}) {
  const url = new URL(adresse);
  if (url.protocol !== 'https:' || !(url.host in ABSTAND_MS)) throw new NetzFehler(tr`Nicht erlaubte Adresse: ${url.host}`);
  for (let versuch = 0; ; versuch++) {
    await anDerReihe(url.host);
    let antwort;
    try {
      antwort = await fetch(url, {
        method: methode,
        headers: json === undefined ? KOPF : { ...KOPF, 'Content-Type': 'application/json' },
        body: json === undefined ? undefined : JSON.stringify(json),
        signal: AbortSignal.timeout(zeitlimit),
      });
    } catch {
      if (versuch === 0) continue;
      throw new NetzFehler(tr`${url.host} ist nicht erreichbar. Besteht eine Internetverbindung?`);
    }
    if (antwort.ok) return antwort;
    if ((antwort.status === 429 || antwort.status >= 500) && versuch === 0) {
      await warte(2000);
      continue;
    }
    throw new NetzFehler(tr`${url.host} antwortet mit Fehler ${antwort.status}.`, antwort.status);
  }
}

/** Zwischenspeicher für abgeleitete JSON-Werte. Ist der Server nicht erreichbar, wird ein veralteter Stand benutzt. */
class Zwischenspeicher {
  constructor(ordner) {
    this.ordner = ordner;
  }

  datei(schluessel) {
    return path.join(this.ordner, `${crypto.createHash('sha1').update(schluessel).digest('hex')}.json`);
  }

  /** Der gespeicherte Wert ohne Netzzugriff; undefined, wenn es keinen gibt oder er zu alt ist. */
  gemerkt(schluessel, maxAlterMs) {
    try {
      const alt = liesJson(this.datei(schluessel));
      return alt && Date.now() - alt.zeit < maxAlterMs ? alt.wert : undefined;
    } catch {
      return undefined; // Beschädigte Einträge erneuert hole().
    }
  }

  /** maxAlterMs: Zahl oder Funktion(wert), wenn die Haltbarkeit vom Inhalt abhängt. */
  async hole(schluessel, maxAlterMs, laden) {
    const datei = this.datei(schluessel);
    let alt = null;
    try {
      alt = liesJson(datei);
    } catch {
      fs.rmSync(datei, { force: true });
    }
    const gueltig = typeof maxAlterMs === 'function' ? alt && maxAlterMs(alt.wert) : maxAlterMs;
    if (alt && Date.now() - alt.zeit < gueltig) return alt.wert;
    try {
      const wert = await laden();
      schreibeJson(datei, { zeit: Date.now(), schluessel, wert });
      return wert;
    } catch (f) {
      if (alt) return alt.wert;
      throw f;
    }
  }
}

module.exports = { hole, NetzFehler, Zwischenspeicher, warte };
