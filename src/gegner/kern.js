// Startet den Spielkern (Java, unsichtbar) und steuert ihn bis zum Spielbeginn über seine WebSocket-Schnittstelle.
// Er ist eine angepasste Fassung von Forge (GPL-3.0) und liegt im Ordner spielkern, siehe tools/spielkern.js.

const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { tr } = require('../kern/sprache.js');

/** Möglichst immer derselbe Port: Daran hängt, was sich die Spielseite merkt, zum Beispiel die Lautstärke. */
const freierPort = (wunsch = 47831) => new Promise((ok, nein) => {
  const s = net.createServer();
  s.once('error', (f) => (wunsch ? freierPort(0).then(ok, nein) : nein(f)));
  s.listen(wunsch, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => ok(port));
  });
});

/** Schreibt einzelne Werte in eine Einstellungsdatei des Kerns, alle anderen bleiben. */
function setze(datei, werte) {
  const alt = fs.existsSync(datei) ? fs.readFileSync(datei, 'utf8').split(/\r?\n/).filter((z) => z && !(z.split('=')[0] in werte)) : [];
  fs.writeFileSync(datei, [...alt, ...Object.entries(werte).map(([k, v]) => `${k}=${v}`), ''].join('\n'));
}

class Spielkern {
  /** ort: Ordner des Spielkerns; daten: eigener Ordner für Einstellungen, Decks und Bilder; bilder: Datei mit den gewählten Kartenbildern */
  constructor({ ort, daten, sprache, bilder, pruefen = false, protokoll = () => {} }) {
    Object.assign(this, { ort, daten, sprache, bilder, pruefen, protokoll, nachrichten: [], warter: new Set(), client: randomBytes(16).toString('hex') });
  }

  static vorhanden = (ort) => fs.existsSync(path.join(ort, 'spielkern.jar')) && fs.existsSync(path.join(ort, 'java', 'bin', 'java.exe'));

  /** Ein installiertes Forge bleibt unberührt: Alles liegt im eigenen Datenordner, Kartenbilder je Sprache getrennt. */
  richteEin() {
    this.profil = path.join(this.daten, 'profil.properties');
    const nutzer = path.join(this.daten, 'nutzer');
    const bilder = path.join(this.daten, `bilder-${this.sprache}`);
    const vor = path.join(nutzer, 'preferences');
    for (const o of [vor, bilder]) fs.mkdirSync(o, { recursive: true });
    // Java liest diese Datei ohne Umlaute, die stehen darin als \uXXXX.
    const schraeg = (p) => path.resolve(p).replaceAll('\\', '/').replace(/[^ -~]/g, (z) => `\\u${z.charCodeAt(0).toString(16).padStart(4, '0')}`);
    fs.writeFileSync(this.profil, `userDir=${schraeg(nutzer)}/\ncacheDir=${schraeg(bilder)}/\n`);
    setze(path.join(vor, 'server.preferences'), { WEB_JOIN_TOKEN: this.token, UPnP: 'NEVER', WEB_OPEN_BROWSER: 'false', WEB_QUIT_WHEN_EMPTY: 'true' });
    // Ob ein Deck den Formatregeln entspricht, zeigt Brewbinder selbst; spielen darf man auch ein unfertiges.
    setze(path.join(vor, 'forge.preferences'), { UI_LANGUAGE: this.sprache === 'de' ? 'de-DE' : 'en-US', UI_ENABLE_MUSIC: 'false', USE_SENTRY: 'false', UI_ENABLE_ONLINE_IMAGE_FETCHER: 'true', YIELD_AUTO_PASS_NO_ACTIONS: 'true', ENFORCE_DECK_LEGALITY: 'false' });
  }

  async starte() {
    this.token = randomBytes(16).toString('hex');
    this.port = await freierPort();
    this.richteEin();
    const schalter = ['-Xmx2048m', '-Dbrewbinder=true', `-Dbrewbinder.profil=${this.profil}`, `-Dbrewbinder.bilder=${this.bilder}`, ...(this.pruefen ? ['-Dforge.undo.debug=true'] : []), '-Dfile.encoding=UTF-8', '-Djava.awt.headless=true', '-Dforge.web.noConsole=true', '-Dforge.web.noBrowser=true', `-Dforge.web.port=${this.port}`];
    this.prozess = spawn(path.join(this.ort, 'java', 'bin', 'java.exe'), [...schalter, '-jar', 'spielkern.jar'], { cwd: this.ort, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const log = fs.createWriteStream(path.join(this.daten, 'spielkern.log'));
    this.prozess.stdout.pipe(log); this.prozess.stderr.pipe(log);
    this.prozess.once('exit', (c) => { this.beendet = true; this.protokoll('Spielkern beendet', c); });
    this.prozess.once('error', (e) => { this.beendet = true; this.fehler = e; });
    for (let i = 0; i < 600; i++) {
      if (this.beendet) throw new Error(tr('Der Spielkern ist beim Starten abgebrochen.'));
      const offen = await new Promise((ok) => { const s = net.connect(this.port, '127.0.0.1', () => { s.destroy(); ok(true); }); s.once('error', () => ok(false)); });
      if (offen) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    await this.verbinde();
  }

  get adresse() { return `http://localhost:${this.port}`; }

  async verbinde() {
    this.nachrichten = [];
    const ws = this.ws = new WebSocket(`ws://localhost:${this.port}/ws?client=${this.client}&token=${this.token}`, { headers: { Origin: this.adresse } });
    ws.onmessage = (e) => {
      const n = JSON.parse(e.data);
      if (n.t === 'error' || n.t === 'notice') this.protokoll('Spielkern meldet', JSON.stringify(n).slice(0, 300));
      this.nachrichten.push(n);
      if (this.nachrichten.length > 400) this.nachrichten.shift();
      for (const w of [...this.warter]) w(n);
    };
    await new Promise((ok, nein) => { ws.onopen = ok; ws.onerror = () => nein(new Error(tr('Keine Verbindung zum Spielkern.'))); });
    await this.warte('hello');
  }

  trenne() { this.ws?.close(); this.ws = null; }
  sende(t, mehr = {}) { this.ws.send(JSON.stringify({ t, ...mehr })); }

  /** Nächste Nachricht dieser Art, auf die die Bedingung passt. Erst warten, dann senden (tun). */
  warte(t, passt = () => true, tun = null, sekunden = 60) {
    return new Promise((ok, nein) => {
      const alt = tun ? null : this.nachrichten.findLast((n) => n.t === t && passt(n));
      if (alt) { ok(alt); return; }
      const uhr = setTimeout(() => { this.warter.delete(w); nein(new Error(tr`Der Spielkern antwortet nicht (${t}).`)); }, sekunden * 1000);
      const w = (n) => { if (n.t === t && passt(n)) { clearTimeout(uhr); this.warter.delete(w); ok(n); } };
      this.warter.add(w);
      tun?.();
    });
  }

  /** format: Commander oder Constructed; deck: { name, text }; gegner: [{ name, text } | { precon }, je mit anzeige]; stufe: KI-Profil */
  async beginne({ format, spieler, deck, gegner, stufe }) {
    const letzte = (t) => this.nachrichten.findLast((n) => n.t === t);
    // Nur senden, was noch nicht so steht: Der Kern merkt sich den letzten Tisch und meldet Unverändertes nicht.
    const stelle = async (t, passt, tun) => { if (!letzte(t) || !passt(letzte(t))) await this.warte(t, passt, tun); };
    const tischFeld = (f) => (n) => Boolean(n.table) && f(n.table);
    await stelle('hello', (n) => n.host, () => this.sende('claimHost'));
    await stelle('hello', (n) => n.playerName === spieler, () => this.sende('setName', { name: spieler }));
    await this.warte('lobby', tischFeld(() => true), () => this.sende('lobby'));
    await stelle('lobby', tischFeld((x) => x.format === format || x.variantsOn?.includes(format)), () => this.sende('setFormat', { format }));
    await stelle('lobby', tischFeld((x) => x.seats.length === gegner.length + 1), () => this.sende('setPlayerCount', { count: gegner.length + 1 }));
    await stelle('lobby', tischFeld((x) => x.gamesPerMatch === 1), () => this.sende('setMatchLength', { games: 1 })); // ein Spiel, kein Best of 3
    let decks = await this.warte('decks');
    // Erst löschen, dann neu anlegen: Ein unverändertes Deck meldet der Kern sonst nicht, und ein geändertes soll sicher neu sein.
    const eigenes = (name) => (x) => x.name === name && x.source === 'yours';
    for (const d of new Map([deck, ...gegner].filter((g) => g.text).map((g) => [g.name, g])).values()) {
      const alt = decks.decks.find(eigenes(d.name));
      if (alt) decks = await this.warte('decks', (n) => !n.decks.some(eigenes(d.name)), () => this.sende('deckDelete', { key: alt.key }));
      decks = await this.warte('decks', (n) => n.decks.some(eigenes(d.name)), () => this.sende('deckFile', { text: d.text, format, clash: 'replace' }));
    }
    const schluessel = (d) => (d.precon ? decks.decks.find((x) => x.source === 'precons' && x.name === d.precon) : decks.decks.find(eigenes(d.name)))?.key;
    for (const [i, d] of [deck, ...gegner].entries()) {
      const key = schluessel(d);
      if (!key) throw new Error(tr`Das Deck „${d.name ?? d.precon}“ wurde nicht gefunden.`);
      const platz = { deck: key, ...(i ? { name: d.anzeige, aiProfile: stufe } : {}) };
      await stelle('lobby', tischFeld((x) => x.seats[i] && Object.entries(platz).every(([k, v]) => x.seats[i][k] === v)), () => this.sende('setSeat', { index: i, ...platz }));
    }
    const tisch = this.nachrichten.findLast((n) => n.t === 'lobby').table;
    this.protokoll('Tisch', JSON.stringify({ problems: tisch.problems, canStart: tisch.canStart, seats: tisch.seats.map((s) => [s.name, s.deckName, s.deckSize, s.problem, s.aiProfile]) }));
    if (!tisch.canStart) throw new Error(tisch.problems.join('\n') || tr('Das Spiel kann so nicht starten.'));
    await this.warte('hello', (n) => n.screen === 'playing', () => this.sende('start', { spectate: false }), 90);
    return tisch.seats.map((s) => s.avatar);
  }

  beende() { this.trenne(); if (this.prozess && !this.beendet) this.prozess.kill(); }
}

module.exports = { Spielkern };
