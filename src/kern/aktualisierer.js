// Steuert die Selbstaktualisierung in der laufenden App: suchen, im Hintergrund laden, beim Beenden einspielen.

const { spawn } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const update = require('./update.js');

const ERSTE_SUCHE_MS = 5000;
const ABSTAND_MS = 6 * 3600000;

class Aktualisierer {
  /** holen: fetch der App; melde(stand) informiert die Oberfläche. */
  constructor({ dateien, daten, version, holen, melde }) {
    Object.assign(this, { dateien, daten, version, holen, melde, laeuft: null, neustart: false });
    this.stand = { art: 'aktuell' };
  }

  setze(stand) {
    this.stand = stand;
    this.melde(stand);
  }

  async starte() {
    const bereit = update.vorbereitet(this.dateien, this.daten, this.version);
    if (bereit) this.setze({ art: 'bereit', version: bereit });
    else await update.raeumeAuf(this.dateien, this.daten);
    // Ohne Internet bleibt die automatische Suche still; der nächste Versuch kommt von selbst.
    const still = () => this.suche().catch(() => {});
    setTimeout(still, ERSTE_SUCHE_MS).unref();
    setInterval(still, ABSTAND_MS).unref();
  }

  /** Sucht und lädt; gleichzeitige Aufrufe teilen sich einen Durchlauf. */
  suche() {
    this.laeuft ??= this.sucheEinmal().finally(() => (this.laeuft = null));
    return this.laeuft;
  }

  async sucheEinmal() {
    const vorher = this.stand;
    try {
      const antwort = await this.holen(update.ABFRAGE, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': `Brewbinder/${this.version}` }, signal: AbortSignal.timeout(30000) });
      // 404 heißt: Es gibt noch keine Veröffentlichung.
      if (!antwort.ok && antwort.status !== 404) throw new Error(`GitHub: ${antwort.status}`);
      const neu = antwort.ok ? update.waehleUpdate(await antwort.json(), vorher.art === 'bereit' ? vorher.version : this.version) : null;
      if (!neu) return this.stand;
      let gemeldet = -1;
      await update.bereiteVor(this.dateien, this.daten, neu, (a) => this.holen(a, { signal: AbortSignal.timeout(3600000) }), (teil) => {
        const prozent = Math.floor(teil * 100);
        if (prozent !== gemeldet) this.setze({ art: 'laedt', version: neu.version, prozent: (gemeldet = prozent) });
      });
      this.setze({ art: 'bereit', version: neu.version });
      return this.stand;
    } catch (f) {
      const bereit = update.vorbereitet(this.dateien, this.daten, this.version);
      this.setze(bereit ? { art: 'bereit', version: bereit } : { art: 'aktuell' });
      throw f;
    }
  }

  /** Beim Beenden aufrufen: Die neue Version ersetzt die Programmdateien, sobald dieses Programm zu ist. */
  spieleEin() {
    if (!update.vorbereitet(this.dateien, this.daten, this.version)) return;
    const exe = path.join(update.orte(this.daten).programm, update.EXE);
    spawn(exe, [`--warte-auf=${process.pid}`, ...(this.neustart ? ['--neustart'] : [])], { detached: true, stdio: 'ignore', cwd: os.tmpdir() }).unref();
  }
}

/** Arbeit des Helfers: warten, austauschen, wieder starten. */
async function helfe({ dateien, exe, ziel, argumente }) {
  const pid = Number(argumente.find((a) => a.startsWith('--warte-auf='))?.split('=')[1]);
  if (!(pid > 0)) return;
  try {
    await update.warteAufEnde(pid);
    await update.tauscheAus(dateien, path.dirname(exe), ziel);
  } catch (f) {
    await dateien.promises.writeFile(path.join(ziel, 'Daten', 'update-fehler.txt'), `${new Date().toISOString()} ${f.stack}\n`).catch(() => {});
    // Ohne diese Marke würde dasselbe Update bei jedem Beenden wieder scheitern; es wird stattdessen neu geladen.
    await dateien.promises.rm(update.orte(path.join(ziel, 'Daten')).bereit, { force: true }).catch(() => {});
  }
  if (argumente.includes('--neustart')) spawn(path.join(ziel, update.EXE), [], { detached: true, stdio: 'ignore', cwd: ziel }).unref();
}

module.exports = { Aktualisierer, helfe };
