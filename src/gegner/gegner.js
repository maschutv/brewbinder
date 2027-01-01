// „Gegen den Computer spielen“ im Hauptprozess: startet den Spielkern, gibt ihm die Kartenbilder in der Sprache der App
// und legt die Spielseite über das Brewbinder-Fenster. Was die Spielseite darf, regelt sperre().

const fs = require('node:fs');
const path = require('node:path');
const { ipcMain, session, WebContentsView } = require('electron');
const { tr, sprache } = require('../kern/sprache.js');
const { schreibeJson } = require('../kern/speicher.js');
const { Spielkern } = require('./kern.js');
const { liesEditionen, deckText, liesFertigdecks } = require('./deckdatei.js');

const STUFEN = ['Cautious', 'Default', 'Hard', 'Hardest'];
const RUHE_MS = 3 * 60000; // So lange bleibt der Kern nach dem Verlassen der Ansicht für das nächste Spiel bereit.
const nurName = (chef) => chef.split(/,| \/\/ /)[0]; // „Lathril, Klinge der Elfen“ → „Lathril“

class Gegner {
  /** frage(methode, …args): Anfrage an den Hintergrunddienst; fenster(): das Hauptfenster; melde(stand): Ereignis an die Oberfläche */
  constructor({ ort, daten, ui, preload, frage, fenster, melde, entwicklung }) {
    Object.assign(this, { ort, daten, ui, preload, frage, fenster, melde, entwicklung, kern: null, ansicht: null, portraets: {} });
    this.bilder = path.join(daten, 'bilder.json');
    ipcMain.on('spiel-zurueck', (e) => {
      if (this.ansicht && e.sender === this.ansicht.webContents) this.schliesse();
    });
  }

  async dienst(methode, ...args) {
    const a = await this.frage(methode, ...args);
    if (a.fehler) throw new Error(a.fehler);
    return a.wert;
  }

  get fertig() {
    return (this.fertigdecks ??= liesFertigdecks(this.ort));
  }

  /** Alle Decks zum Auswählen: { commander: { eigene, fertige }, klassisch: { eigene, fertige } } */
  decks() {
    if (!Spielkern.vorhanden(this.ort)) throw new Error(tr('Der Spielkern fehlt. Bitte lade Brewbinder noch einmal vollständig herunter.'));
    return this.dienst('spielDecks', this.fertig);
  }

  /** Startet den Kern, falls er nicht schon läuft. */
  bereit() {
    clearTimeout(this.ruhe);
    if (!this.kern || this.kern.beendet || this.kern.sprache !== sprache()) {
      this.beende();
      fs.mkdirSync(this.daten, { recursive: true });
      const kern = new Spielkern({ ort: this.ort, daten: this.daten, sprache: sprache(), bilder: this.bilder, pruefen: this.entwicklung, protokoll: (...t) => this.entwicklung && console.log(...t) });
      this.kern = kern;
      this.start = kern.starte().then(() => {
        kern.prozess.once('exit', () => {
          if (this.kern !== kern || !this.ansicht) return;
          this.schliesse(tr('Das Spiel wurde unerwartet beendet.'));
        });
      });
      this.start.catch(() => {});
    }
    return this.start.then(() => true);
  }

  /** Die Ansicht ist zu: Der Kern läuft noch kurz weiter, falls gleich wieder gespielt wird. */
  verlassen() {
    clearTimeout(this.ruhe);
    if (!this.ansicht) this.ruhe = setTimeout(() => this.beende(), RUHE_MS);
    return true;
  }

  beende() {
    clearTimeout(this.ruhe);
    this.kern?.beende();
    this.kern = null;
  }

  fertiges(art, name) {
    const d = this.fertig[art].find((x) => x.name === name);
    if (!d) throw new Error(tr`Das Deck „${name}“ wurde nicht gefunden.`);
    return d;
  }

  /** Solange man noch auswählt: meldet Karten, die der Spielkern nicht kennt. */
  async vorbereiten(wahl) {
    this.pruefeWahl(wahl);
    return { unbekannt: (await this.deckdatei(wahl.plaetze[0].id)).unbekannt };
  }

  pruefeWahl({ art, plaetze } = {}) {
    if (!['commander', 'klassisch'].includes(art) || !Array.isArray(plaetze) || plaetze.length < 2 || plaetze.length > 4 || !plaetze[0]?.id || !plaetze.every((p) => p?.id || p?.name)) throw new Error(tr('Nicht erlaubt.'));
  }

  async deckdatei(id) {
    this.editionen ??= liesEditionen(this.ort);
    return deckText(await this.dienst('spielDeck', String(id)), this.editionen);
  }

  /** { Kartenname: Druck-Id } */
  kartenbilder({ art, plaetze }) {
    const eigene = plaetze.filter((p) => p.id).map((p) => String(p.id));
    const namen = plaetze.filter((p) => !p.id).flatMap((p) => this.fertiges(art, p.name).karten.map((k) => k.name));
    return this.dienst('spielBilder', eigene, [...new Set(namen)]);
  }

  /** plaetze: [{ id } | { name }], der erste ist der Spieler; art: commander oder klassisch */
  async starten(wahl) {
    this.pruefeWahl(wahl);
    const { art, plaetze, stufe } = wahl;
    if (!STUFEN.includes(stufe)) throw new Error(tr('Nicht erlaubt.'));
    if (this.ansicht || this.startet) throw new Error(tr('Es läuft schon ein Spiel.'));
    this.startet = true;
    try {
      return await this.beginne(art, plaetze, stufe, wahl);
    } finally {
      this.startet = false;
    }
  }

  async beginne(art, plaetze, stufe, wahl) {
    await this.bereit();
    schreibeJson(this.bilder, await this.kartenbilder(wahl));

    const auswahl = (await this.decks())[art];
    const roh = new Map();
    for (const { id } of plaetze) {
      if (!id || roh.has(id)) continue;
      const d = await this.deckdatei(id);
      // Gleichnamige Decks würden sich im Spielkern gegenseitig ersetzen.
      const gleich = [...roh.values()].filter((x) => x.name.toLowerCase().startsWith(d.name.toLowerCase())).length;
      roh.set(id, gleich ? { ...d, name: `${d.name} (${gleich + 1})`, text: d.text.replace(`Name=${d.name}`, () => `Name=${d.name} (${gleich + 1})`) } : d);
    }
    const namen = new Set();
    const spieler = plaetze.map((p, i) => {
      const d = p.id ? auswahl.eigene.find((x) => x.id === p.id) : auswahl.fertige.find((x) => x.name === p.name);
      if (!d) throw new Error(tr('Dieses Deck gibt es nicht mehr.'));
      let anzeige = i ? (art === 'commander' ? nurName(d.chef[0]) : d.kurz ?? d.name) || tr`Gegner ${i}` : tr('Du');
      for (let n = 2; namen.has(anzeige); n++) anzeige = `${anzeige.replace(/ \d+$/, '')} ${n}`;
      namen.add(anzeige);
      return { ...(p.id ? { name: roh.get(p.id).name, text: roh.get(p.id).text } : { precon: p.name }), anzeige, bild: d.bild };
    });
    if (!this.kern.ws) await this.kern.verbinde();
    const nummern = await this.kern.beginne({ format: art === 'commander' ? 'Commander' : 'Constructed', spieler: spieler[0].anzeige, deck: spieler[0], gegner: spieler.slice(1), stufe });
    this.portraets = Object.fromEntries(nummern.map((n, i) => [n, spieler[i].bild]));
    this.kern.trenne(); // Ab hier spielt die Spielseite mit derselben Kennung weiter.
    await this.zeige();
    return true;
  }

  /** Die Spielseite bekommt eine eigene Sitzung: kein Zugriff auf Brewbinders Daten, ins Netz nur für die Porträts. */
  sperre(ses) {
    if (this.gesperrt) return;
    this.gesperrt = true;
    ses.setPermissionRequestHandler((_wc, _recht, antwort) => antwort(false));
    ses.setPermissionCheckHandler(() => false);
    ses.on('will-download', (e) => e.preventDefault());
    ses.webRequest.onBeforeRequest((anfrage, weiter) => {
      const url = new URL(anfrage.url);
      if (url.hostname === 'localhost' && url.port === String(this.kern?.port)) {
        // Statt Zufallsporträts das Bild des jeweiligen Commanders (Porträtnummer → Druck)
        const druck = url.pathname === '/avatar' && this.portraets[url.searchParams.get('i')];
        return weiter(druck ? { redirectURL: `https://cards.scryfall.io/art_crop/front/${druck[0]}/${druck[1]}/${druck}.jpg` } : {});
      }
      weiter({ cancel: !(url.protocol === 'data:' || url.protocol === 'blob:' || (url.protocol === 'https:' && url.hostname === 'cards.scryfall.io')) });
    });
  }

  async zeige() {
    const fenster = this.fenster();
    const ses = session.fromPartition('persist:spiel');
    this.sperre(ses);
    const ansicht = new WebContentsView({ webPreferences: { session: ses, preload: this.preload, nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true, webviewTag: false, spellcheck: false, devTools: this.entwicklung } });
    const wc = ansicht.webContents;
    const { adresse, token, client } = this.kern;
    ansicht.setBackgroundColor('#0c1416');
    wc.on('will-navigate', (e) => {
      if (new URL(e.url).origin !== adresse) e.preventDefault();
    });
    wc.on('before-input-event', (e, taste) => {
      if (taste.type === 'keyDown' && taste.key === 'F11') {
        fenster.setFullScreen(!fenster.isFullScreen());
        e.preventDefault();
      }
    });
    const leder = `data:image/svg+xml;base64,${fs.readFileSync(path.join(this.ui, 'bilder', 'leder.svg')).toString('base64')}`;
    const stil = fs.readFileSync(path.join(__dirname, 'spielseite.css'), 'utf8').replace('__LEDER__', leder);
    const texte = { zurueck: tr('Zurück zu Brewbinder'), frage: tr('Willst du das Spiel beenden? Es lässt sich danach nicht fortsetzen.'), ja: tr('Spiel beenden'), nein: tr('Weiterspielen') };
    const skript = `${fs.readFileSync(path.join(__dirname, 'spielseite.js'), 'utf8').trim()}(${JSON.stringify(texte)})`;
    // Erst eine leere Seite derselben Adresse, um die Kennung zu hinterlegen, dann das Spiel
    await wc.loadURL(`${adresse}/leer?token=${token}`).catch(() => {});
    await wc.executeJavaScript(`localStorage.setItem('forge.clientId', ${JSON.stringify(client)}); localStorage.getItem('forge.settings') ?? localStorage.setItem('forge.settings', '{"playmat":"table"}')`);
    wc.on('dom-ready', () => {
      wc.insertCSS(stil);
      wc.executeJavaScript(skript).catch((f) => this.entwicklung && console.error('Spielseite:', f.message));
    });
    await wc.loadURL(`${adresse}/?token=${token}`);
    this.passe = () => {
      const { width, height } = fenster.getContentBounds();
      ansicht.setBounds({ x: 0, y: 0, width, height });
    };
    this.ansicht = ansicht;
    this.passe();
    fenster.on('resize', this.passe);
    fenster.contentView.addChildView(ansicht);
    wc.focus();
  }

  /** Zurück zu Brewbinder. Der Kern startet neu, damit vom beendeten Spiel nichts übrig bleibt. */
  schliesse(fehler = null) {
    const { ansicht } = this;
    if (!ansicht) return;
    this.ansicht = null;
    const fenster = this.fenster();
    if (fenster && !fenster.isDestroyed()) {
      fenster.off('resize', this.passe);
      fenster.contentView.removeChildView(ansicht);
      fenster.webContents.focus();
    }
    ansicht.webContents.close();
    this.beende();
    this.melde({ ende: true, fehler });
  }
}

module.exports = { Gegner };
