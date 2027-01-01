// Electron-Hauptprozess: Fenster, Dateidialoge, Bilder. Die Fachlogik liegt im Hintergrunddienst (src/dienst).
//
// Sicherheit (nach der Electron-Sicherheits-Checkliste):
//  - Die Oberfläche hat keinen Node-Zugriff: nodeIntegration aus, contextIsolation an, Sandbox an.
//  - Sie erreicht nur die wenigen Funktionen aus preload.js; der Dienst prüft jede Anfrage gegen eine feste Liste.
//  - Inhalte kommen über app:// aus dem Ordner „ui“, Bilder über karte:// aus einem Zwischenspeicher.
//  - Die Oberfläche selbst darf nicht ins Netz; Navigation, neue Fenster, Downloads und Berechtigungen sind gesperrt.

const { app, BrowserWindow, Menu, clipboard, dialog, ipcMain, nativeImage, net, protocol, screen, session, shell } = require('electron');
const { tr, sprache, setzeSprache, gebietsschema, SPRACHEN, WOERTER } = require('./src/kern/sprache.js');
const { liesJson, schreibeJson } = require('./src/kern/speicher.js');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const originalDateien = require('original-fs');
const { Aktualisierer, helfe } = require('./src/kern/aktualisierer.js');
const { liesNeues, neuesSeit } = require('./src/kern/neues.js');
const { helferZiel, orte } = require('./src/kern/update.js');
const { Warteschlange } = require('./src/kern/warteschlange.js');
const { oberflaechenDatei, bildQuelle, erlaubterLink } = require('./src/kern/adressen.js');
const forge = require('./src/kern/forge.js');
const { dateiname } = require('./src/kern/deckdatei.js');
const sicherung = require('./src/kern/sicherung.js');
const { Handyscan } = require('./src/scan/handyscan.js');

const UI = path.join(__dirname, 'ui');
const START = 'app://ui/index.html';

// Alle Daten liegen neben dem Programm: Der Ordner lässt sich als Ganzes verschieben und sichern.
const DATEN = app.isPackaged ? path.join(path.dirname(app.getPath('exe')), 'Daten') : process.env.MTG_DATEN ?? path.join(__dirname, 'daten-entwicklung');
const EINSTELLUNGEN = path.join(DATEN, 'einstellungen.json');
// Als Update-Helfer läuft die neue Version kurz ohne Fenster und legt neben sich keine eigenen Daten an.
const ZIEL = app.isPackaged ? helferZiel(originalDateien, app.getPath('exe')) : null;
if (ZIEL) app.setPath('userData', path.join(os.tmpdir(), 'brewbinder-update'));
else {
  fs.mkdirSync(DATEN, { recursive: true });
  app.setPath('userData', path.join(DATEN, 'Browser'));
}

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
  { scheme: 'karte', privileges: { standard: true, secure: true } },
]);

// ---------- Hintergrunddienst ----------

let fenster = null;
let dienst = null;
let laufnummer = 0;
const offen = new Map();

function starteDienst() {
  dienst = new Worker(path.join(__dirname, 'src', 'dienst', 'dienst.js'), { workerData: { ordner: DATEN, sprache: sprache() } });
  dienst.on('message', (m) => {
    if (m.ereignis) return fenster?.webContents.send('ereignis', m);
    const anfrage = offen.get(m.nr);
    offen.delete(m.nr);
    anfrage?.(m);
  });
  dienst.on('error', (f) => {
    for (const antwort of offen.values()) antwort({ fehler: tr`Der Hintergrunddienst ist abgestürzt: ${f.message}` });
    offen.clear();
    if (rettung()) return;
    dialog.showErrorBox('Brewbinder', tr`Der Hintergrunddienst konnte nicht arbeiten:\n${f.message}\n\nDeine Daten liegen unverändert in:\n${DATEN}`);
  });
}

const frage = (methode, ...args) => new Promise((fertig) => {
  const nr = ++laufnummer;
  offen.set(nr, fertig);
  dienst.postMessage({ nr, methode, args });
});

/** Wartet, bis laufende Änderungen gespeichert sind, aber nicht ewig: Der Dienst kann abgestürzt sein. */
const gespeichert = () => Promise.race([frage('status'), new Promise((r) => setTimeout(r, 3000))]);

// ---------- Sicherungen ----------

function sichereAlles() {
  try {
    sicherung.erstelle(DATEN, { version: app.getVersion() });
  } catch (f) {
    console.error('Sicherung nicht angelegt:', f.message); // Eine volle Festplatte darf das Schließen nicht verhindern.
  }
}

async function spieleSicherungEin(inhalt) {
  await gespeichert();
  sichereAlles();
  await neuStarten(() => sicherung.spieleEin(DATEN, inhalt));
}

/** Sind Sammlung oder Decks beschädigt, bietet das Programm die letzte Sicherung an. */
function rettung() {
  if (sicherung.lesbar(DATEN)) return false;
  const [letzte] = sicherung.liste(DATEN);
  if (!letzte) return false;
  const wahl = dialog.showMessageBoxSync({
    type: 'warning', title: 'Brewbinder', message: tr('Deine Sammlung lässt sich nicht lesen'),
    detail: tr`Die Datei ist beschädigt. Es gibt eine Sicherung vom ${new Date(letzte.zeit).toLocaleString(gebietsschema(), { dateStyle: 'long', timeStyle: 'short' })} mit ${letzte.karten} Karten und ${letzte.decks} Decks. Soll Brewbinder sie wiederherstellen?`,
    buttons: [tr('Wiederherstellen'), tr('Abbrechen')], defaultId: 0, cancelId: 1, noLink: true,
  });
  if (wahl !== 0) return false;
  neuStarten(() => sicherung.spieleEin(DATEN, sicherung.lies(path.join(sicherung.ordnerVon(DATEN), letzte.name)))).catch((f) => dialog.showErrorBox('Brewbinder', f.message));
  return true;
}

const SICHERUNGEN = {
  liste: () => sicherung.liste(DATEN),
  ordner: async () => {
    await fs.promises.mkdir(sicherung.ordnerVon(DATEN), { recursive: true });
    await shell.openPath(sicherung.ordnerVon(DATEN));
  },
  wiederherstellen: async (name) => {
    if (!sicherung.liste(DATEN).some((s) => s.name === name)) throw new Error(tr('Diese Sicherung gibt es nicht mehr.'));
    await spieleSicherungEin(sicherung.lies(path.join(sicherung.ordnerVon(DATEN), name)));
  },
  ausDatei: async () => {
    const wahl = await dialog.showOpenDialog(fenster, { title: tr('Sicherungsdatei auswählen'), defaultPath: sicherung.ordnerVon(DATEN), filters: [{ name: tr('Brewbinder-Sicherungen'), extensions: ['json'] }], properties: ['openFile'] });
    if (wahl.canceled) return;
    if ((await fs.promises.stat(wahl.filePaths[0])).size > 200e6) throw new Error(tr('Diese Datei ist keine lesbare Brewbinder-Sicherung.'));
    await spieleSicherungEin(sicherung.lies(wahl.filePaths[0]));
  },
};

const aktualisierer = new Aktualisierer({
  dateien: originalDateien, daten: DATEN, version: app.getVersion(),
  holen: (adresse, wahl) => net.fetch(adresse, { ...wahl, bypassCustomProtocolHandlers: true }),
  melde: (stand) => fenster?.webContents.send('ereignis', { ereignis: 'update', stand }),
});

function einstellungen() {
  try {
    return liesJson(EINSTELLUNGEN) ?? {};
  } catch {
    return {}; // Beschädigte Einstellungen sind kein Grund, nicht zu starten.
  }
}
const merke = (neu) => schreibeJson(EINSTELLUNGEN, { ...einstellungen(), ...neu });

/** Forge-Ordner: gemerkt oder an den üblichen Orten gefunden; null, wenn es keinen gibt. */
function forgeOrdner() {
  const gemerkt = einstellungen().forge;
  if (forge.istForge(gemerkt)) return gemerkt;
  const gefunden = forge.findeForge();
  if (gefunden) merke({ forge: gefunden });
  return gefunden;
}
let forgeKarten = null; // { ordner, editionen }, einmal gelesen je Ordner
const forgeEditionen = (ordner) => (forgeKarten?.ordner === ordner ? forgeKarten : (forgeKarten = { ordner, editionen: forge.liesEditionen(ordner) })).editionen;
const forgeStand = (ordner) => ordner && { ordner, version: forge.version(ordner), adventure: fs.existsSync(path.join(ordner, forge.PROGRAMME.adventure)) };

/** Karten scannen mit dem Handy; entsteht erst, wenn jemand scannen will. */
let handyscan = null;
const handy = () => (handyscan ??= new Handyscan({
  ordner: DATEN, kartenOrdner: path.join(DATEN, 'Kartendaten'), katalog: path.join(__dirname, 'src', 'scan', 'erkennung.bin'),
  host: app.isPackaged ? undefined : process.env.MTG_SCAN_HOST,
  dekodiere: (daten) => {
    const bild = nativeImage.createFromBuffer(daten);
    const { width, height } = bild.getSize();
    return width >= 200 && height >= 200 && width * height <= 4e6 ? { breite: width, hoehe: height, daten: bild.toBitmap(), bgr: true } : null;
  },
  holeBild: async (id, groesse) => {
    const q = bildQuelle(`karte://bild/${groesse}/front/${id}`);
    return q && { daten: await holeBild(q), typ: q.typ };
  },
  karteInfo: async (id) => {
    const antwort = await frage('scanKarte', id);
    if (antwort.fehler) throw new Error(antwort.fehler);
    return antwort.wert;
  },
  deutschVon: async (id) => {
    const antwort = await frage('scanDeutsch', id);
    if (antwort.fehler) throw new Error(antwort.fehler);
    return antwort.wert;
  },
  melde: (stand) => fenster?.webContents.send('ereignis', { ereignis: 'handyscan', stand }),
}));
const HANDYSCAN = {
  stand: () => handy().stand(),
  starten: () => handy().starte(),
  stoppen: () => handy().stoppe(),
  aendern: (nr, neu) => handy().aendere(Number(nr), Object(neu)),
  leeren: () => handy().leere(),
  uebernehmen: async () => {
    const antwort = await frage('scanUebernehmen', handy().fuerSammlung());
    if (antwort.fehler) throw new Error(antwort.fehler);
    handy().leere();
    return antwort.wert;
  },
};

// ---------- Stream-Fenster ----------
// Zeigt Zuschauern das Testspiel ohne die Handkarten. Sobald es einmal offen war, bleibt das Hauptfenster bis zum Beenden für
// Aufnahmen unsichtbar: OBS nimmt sonst nach dem Schließen womöglich das Hauptfenster, weil es zum selben Programm gehört.

const STREAM = 'app://ui/stream.html';
let streamfenster = null;
let streamstand = null; // was die Zuschauer zuletzt gesehen haben
const FENSTERSTREAM = {
  offen: () => Boolean(streamfenster),
  oeffnen: () => {
    fenster.setContentProtection(true);
    if (!streamfenster) oeffneStreamfenster();
    return true;
  },
  schliessen: () => {
    streamfenster?.close();
    return true;
  },
  stand: (stand) => {
    streamstand = stand;
    streamfenster?.webContents.send('stream', { stand });
  },
  zeige: (zeige) => streamfenster?.webContents.send('stream', { zeige }),
};

/** Gemerkte Größe und Lage, damit die Szene in OBS beim nächsten Mal noch passt. */
function streamlage() {
  const { stream } = einstellungen();
  if (!stream || !['x', 'y', 'width', 'height'].every((k) => Number.isInteger(stream[k]))) return { width: 1600, height: 900 };
  const sichtbar = screen.getAllDisplays().some(({ workArea: a }) => stream.x < a.x + a.width - 80 && stream.x + stream.width > a.x + 80 && stream.y < a.y + a.height - 40 && stream.y >= a.y - 20);
  return sichtbar ? stream : { width: stream.width, height: stream.height };
}

function oeffneStreamfenster() {
  const f = new BrowserWindow({
    ...streamlage(), useContentSize: false, minWidth: 960, minHeight: 540, minimizable: false, backgroundColor: '#0f191b', title: 'Brewbinder Stream',
    icon: path.join(__dirname, 'build', 'icon.ico'), show: false, autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload-stream.js'), nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true,
      webviewTag: false, spellcheck: false, backgroundThrottling: false, devTools: !app.isPackaged,
    },
  });
  streamfenster = f;
  f.webContents.on('will-navigate', (e) => e.preventDefault());
  f.once('ready-to-show', () => f.showInactive());
  f.on('close', () => merke({ stream: f.getNormalBounds() }));
  f.on('closed', () => {
    streamfenster = null;
    streamstand = null;
    fenster?.webContents.send('ereignis', { ereignis: 'stream', offen: false });
  });
  f.loadURL(STREAM);
}

function ladeSprache() {
  const gemerkt = einstellungen().sprache;
  setzeSprache(SPRACHEN.includes(gemerkt) ? gemerkt : app.getLocale().startsWith('de') ? 'de' : 'en');
}

/** Startet Dienst und Oberfläche neu. dazwischen: Arbeit an den Dateien, solange kein Dienst läuft */
async function neuStarten(dazwischen = () => {}) {
  await dienst.terminate();
  for (const antwort of offen.values()) antwort({ fehler: tr('Das Programm wird neu gestartet.') });
  offen.clear();
  handyscan?.stoppe();
  handyscan = null; // Die Texte und Kartennamen darin gehören zum alten Stand.
  try {
    dazwischen();
  } finally {
    starteDienst();
    fenster?.webContents.reload();
    streamstand = null; // Die Texte darin gehören zur alten Sprache.
    streamfenster?.webContents.reload();
  }
}

/** Laufende Änderungen werden vorher fertig gespeichert. */
async function wechsleSprache(neu) {
  if (neu === sprache()) return;
  setzeSprache(neu);
  merke({ sprache: neu });
  await frage('status');
  await neuStarten();
}

const eigenesNeues = () => liesNeues(originalDateien, app.isPackaged ? process.resourcesPath : __dirname);
const NEUES = {
  alles: () => neuesSeit(eigenesNeues(), null, sprache()),
  /** Was das geladene, noch nicht installierte Update bringt */
  update: () => neuesSeit(liesNeues(originalDateien, path.join(orte(DATEN).programm, 'resources')), app.getVersion(), sprache()),
  /** Einmal nach einem Update. Wer die App zum ersten Mal startet, bekommt nichts. */
  einmal: () => {
    const { gesehen } = einstellungen();
    const version = app.getVersion();
    if (gesehen === version) return [];
    merke({ gesehen: version });
    if (gesehen) return neuesSeit(eigenesNeues(), gesehen, sprache());
    // Bis 2.4.0 hat sich die App noch keine Version gemerkt.
    return fs.existsSync(path.join(DATEN, 'sammlung.json')) ? neuesSeit(eigenesNeues(), null, sprache()).filter((e) => e.version === version) : [];
  },
};

/** Nur die eigene Oberfläche darf Anfragen stellen; seiten: von welcher Seite aus */
const bediene = (kanal, fn, seiten = [START]) => ipcMain.handle(kanal, (e, ...args) => {
  if (!seiten.includes(e.senderFrame?.url)) return { fehler: tr('Nicht erlaubt.') };
  return fn(...args);
});

function registriereAnfragen() {
  bediene('dienst', (methode, args) => frage(String(methode), ...(Array.isArray(args) ? args : [])));

  bediene('sprache', () => ({ wert: { sprache: sprache(), woerter: WOERTER[sprache()] } }), [START, STREAM]);
  // Die Seite ist da und hört zu: Jetzt schickt die Oberfläche den Spielstand.
  bediene('stream-bereit', () => {
    fenster?.webContents.send('ereignis', { ereignis: 'stream', offen: true });
    return { wert: streamstand };
  }, [STREAM]);
  bediene('programm', () => ({ wert: { version: app.getVersion(), windows: os.release() } }));
  bediene('sprache-setzen', async (neu) => {
    if (!SPRACHEN.includes(neu)) return { fehler: tr('Nicht erlaubt.') };
    await wechsleSprache(neu);
    return { wert: true };
  });

  bediene('neues', (art) => (Object.hasOwn(NEUES, art) ? { wert: NEUES[art]() } : { fehler: tr('Nicht erlaubt.') }));
  bediene('update-stand', () => ({ wert: aktualisierer.stand }));
  bediene('update-suchen', async () => {
    if (!app.isPackaged) return { fehler: tr('Updates gibt es nur in der fertigen App.') };
    try {
      return { wert: await aktualisierer.suche() };
    } catch {
      return { fehler: tr('Das Update konnte nicht geladen werden. Bitte später noch einmal versuchen.') };
    }
  });
  bediene('update-neustart', async () => {
    if (aktualisierer.stand.art !== 'bereit') return { fehler: tr('Nicht erlaubt.') };
    // Laufende Änderungen werden vorher fertig gespeichert.
    await frage('status');
    aktualisierer.neustart = true;
    app.quit();
    return { wert: true };
  });

  bediene('csv-importieren', async () => {
    const wahl = await dialog.showOpenDialog(fenster, { title: tr('Sammlung auswählen (CSV aus ManaBox oder Moxfield)'), filters: [{ name: tr('CSV-Dateien'), extensions: ['csv'] }], properties: ['openFile'] });
    if (wahl.canceled) return { wert: null };
    const [datei] = wahl.filePaths;
    if ((await fs.promises.stat(datei)).size > 50e6) return { fehler: tr('Die Datei ist zu groß für einen Sammlungs-Export.') };
    return frage('importVorschau', await fs.promises.readFile(datei, 'utf8'));
  });

  bediene('deckdateien-oeffnen', async () => {
    const wahl = await dialog.showOpenDialog(fenster, { title: tr('Decks auswählen (mehrere möglich)'), filters: [{ name: tr('Decklisten'), extensions: ['txt', 'dec'] }], properties: ['openFile', 'multiSelections'] });
    if (wahl.canceled) return { wert: null };
    const dateien = [];
    for (const datei of wahl.filePaths.slice(0, 200)) {
      if ((await fs.promises.stat(datei)).size > 1e6) return { fehler: tr`„${path.basename(datei)}“ ist zu groß für eine Deckliste.` };
      dateien.push({ name: path.basename(datei), daten: await fs.promises.readFile(datei) });
    }
    return frage('deckdateien', dateien);
  });

  bediene('deck-exportieren', async (id) => {
    const antwort = await frage('deckExport', [String(id)]);
    if (antwort.fehler) return antwort;
    const [{ datei, text }] = antwort.wert;
    const wahl = await dialog.showSaveDialog(fenster, { title: tr('Deck als Datei speichern'), defaultPath: datei, filters: [{ name: tr('Textdateien'), extensions: ['txt'] }] });
    if (wahl.canceled) return { wert: null };
    await fs.promises.writeFile(wahl.filePath, text);
    return { wert: wahl.filePath };
  });

  bediene('decks-exportieren', async () => {
    const wahl = await dialog.showOpenDialog(fenster, { title: tr('Ordner für die Deck-Dateien auswählen'), properties: ['openDirectory', 'createDirectory'] });
    if (wahl.canceled) return { wert: null };
    const antwort = await frage('deckExport');
    if (antwort.fehler) return antwort;
    // Immer ein neuer Unterordner, damit nichts Vorhandenes überschrieben wird.
    const ordner = path.join(wahl.filePaths[0], `Brewbinder-Decks ${new Date().toISOString().slice(0, 19).replace('T', ' ').replaceAll(':', '-')}`);
    await fs.promises.mkdir(ordner);
    for (const { datei, text } of antwort.wert) await fs.promises.writeFile(path.join(ordner, datei), text);
    return { wert: { ordner, anzahl: antwort.wert.length } };
  });

  bediene('csv-exportieren', async (nurNeue, programm = 'manabox') => {
    if (!['manabox', 'moxfield'].includes(programm)) return { fehler: tr('Nicht erlaubt.') };
    const vorne = programm === 'moxfield' ? 'Moxfield-' : '';
    const wahl = await dialog.showSaveDialog(fenster, { title: tr('Sammlung exportieren'), defaultPath: `${vorne}${nurNeue ? tr('Neue-Karten') : tr('Sammlung')}-${new Date().toISOString().slice(0, 10)}.csv`, filters: [{ name: tr('CSV-Dateien'), extensions: ['csv'] }] });
    if (wahl.canceled) return { wert: null };
    const antwort = await frage('exportCsv', Boolean(nurNeue), programm);
    if (antwort.fehler) return antwort;
    await fs.promises.writeFile(wahl.filePath, antwort.wert);
    const fertig = await frage('exportFertig', programm);
    return fertig.fehler ? fertig : { wert: wahl.filePath };
  });

  bediene('forge', async (aktion, ids, starten) => {
    if (aktion === 'stand') return { wert: forgeStand(forgeOrdner()) };
    if (aktion === 'waehlen') {
      const wahl = await dialog.showOpenDialog(fenster, { title: tr('Forge-Ordner auswählen (dort liegt forge.exe)'), properties: ['openDirectory'] });
      if (wahl.canceled) return { wert: null };
      const [ordner] = wahl.filePaths;
      if (!forge.istForge(ordner)) return { fehler: tr('In diesem Ordner liegt kein Forge. Gesucht ist der Ordner mit forge.exe und dem Unterordner res.') };
      merke({ forge: ordner });
      return { wert: forgeStand(ordner) };
    }
    const ordner = forgeOrdner();
    if (!ordner) return { fehler: tr('Forge wurde nicht gefunden.') };
    try {
      if (aktion === 'starten') {
        forge.starte(ordner, ids === 'adventure' ? 'adventure' : 'forge');
        return { wert: true };
      }
      if (aktion !== 'decks') return { fehler: tr('Nicht erlaubt.') };
      const antwort = await frage('forgeDecks', Array.isArray(ids) ? ids.map(String) : null);
      if (antwort.fehler) return antwort;
      const ziel = forge.deckordner(ordner);
      const editionen = forgeEditionen(ordner);
      const decks = antwort.wert.map((d) => ({ name: d.name, ...forge.schreibeDeck(ziel, d, editionen, dateiname) }));
      const lief = Boolean(starten) && (await forge.laeuft());
      if (starten && !lief) forge.starte(ordner);
      return { wert: { decks, lief, gestartet: Boolean(starten) && !lief } };
    } catch (f) {
      return { fehler: tr`Forge konnte nicht angesprochen werden: ${f.message}` };
    }
  });

  for (const [kanal, aktionen] of [['handyscan', HANDYSCAN], ['sicherungen', SICHERUNGEN], ['stream', FENSTERSTREAM]]) {
    bediene(kanal, async (aktion, ...args) => {
      if (!Object.hasOwn(aktionen, aktion)) return { fehler: tr('Nicht erlaubt.') };
      try {
        return { wert: await aktionen[aktion](...args) };
      } catch (f) {
        return { fehler: f.message };
      }
    });
  }

  // Gedruckt wird das Hauptfenster; die Druckregeln in app.css zeigen davon nur die Blätter mit den Karten.
  bediene('drucken', async (ziel, papier, titel) => {
    if (!['drucker', 'pdf'].includes(ziel) || !['A4', 'Letter'].includes(papier)) return { fehler: tr('Nicht erlaubt.') };
    const wc = fenster.webContents;
    if (ziel === 'drucker') {
      const [fertig, grund] = await new Promise((r) => wc.print({ silent: false, printBackground: true, margins: { marginType: 'none' }, pageSize: papier, scaleFactor: 100 }, (...a) => r(a)));
      if (fertig) return { wert: true };
      return /cancel/i.test(grund) ? { wert: null } : { fehler: tr`Drucken hat nicht geklappt: ${grund}` };
    }
    const wahl = await dialog.showSaveDialog(fenster, { title: tr('PDF speichern'), defaultPath: `${dateiname(String(titel))}.pdf`, filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (wahl.canceled) return { wert: null };
    try {
      const daten = await wc.printToPDF({ pageSize: papier, printBackground: true, preferCSSPageSize: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } });
      await fs.promises.writeFile(wahl.filePath, daten);
      return { wert: wahl.filePath };
    } catch (f) {
      return { fehler: tr`Das PDF konnte nicht gespeichert werden: ${f.message}` };
    }
  });

  bediene('kopieren', (text) => {
    clipboard.writeText(String(text));
    return { wert: true };
  });

  bediene('link', async (adresse) => {
    if (!erlaubterLink(adresse)) return { fehler: tr('Dieser Link ist nicht erlaubt.') };
    await shell.openExternal(adresse);
    return { wert: true };
  });
}

// ---------- Inhalte und Bilder ----------

const fehlt = () => new Response('Nicht gefunden', { status: 404 });
const ladend = new Map();
const downloads = new Warteschlange();

async function holeBild(q) {
  const datei = path.join(DATEN, 'Bilder', q.ablage);
  try {
    return await fs.promises.readFile(datei);
  } catch {
    // noch nicht gespeichert
  }
  if (!ladend.has(datei)) {
    ladend.set(datei, downloads.hole(async () => {
      const antwort = await net.fetch(q.quelle, { headers: { 'User-Agent': `Brewbinder/${app.getVersion()}`, Accept: 'image/*' }, bypassCustomProtocolHandlers: true, signal: AbortSignal.timeout(30000) });
      if (!antwort.ok) throw Object.assign(new Error(String(antwort.status)), { endgueltig: antwort.status === 404 });
      const daten = Buffer.from(await antwort.arrayBuffer());
      await fs.promises.mkdir(path.dirname(datei), { recursive: true });
      await fs.promises.writeFile(`${datei}.neu`, daten);
      await fs.promises.rename(`${datei}.neu`, datei);
      return daten;
    }).finally(() => ladend.delete(datei)));
  }
  return ladend.get(datei);
}

function registriereProtokolle() {
  protocol.handle('app', async (anfrage) => {
    const ziel = oberflaechenDatei(UI, anfrage.url);
    if (!ziel) return fehlt();
    try {
      return new Response(await fs.promises.readFile(ziel.datei), { headers: { 'content-type': ziel.typ, 'x-content-type-options': 'nosniff' } });
    } catch {
      return fehlt();
    }
  });
  protocol.handle('karte', async (anfrage) => {
    const q = bildQuelle(anfrage.url);
    if (!q) return fehlt();
    try {
      return new Response(await holeBild(q), { headers: { 'content-type': q.typ, 'cache-control': 'max-age=31536000', 'x-content-type-options': 'nosniff' } });
    } catch (f) {
      if (!app.isPackaged) console.error('Bild nicht geladen:', q.quelle, f.message);
      return fehlt();
    }
  });
}

function sperreSitzung() {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_wc, _recht, antwort) => antwort(false));
  ses.setPermissionCheckHandler(() => false);
  ses.on('will-download', (e) => e.preventDefault());
}

function oeffneFenster() {
  fenster = new BrowserWindow({
    width: 1480, height: 940, minWidth: 1080, minHeight: 680, backgroundColor: '#0f191b', title: 'Brewbinder',
    icon: path.join(__dirname, 'build', 'icon.ico'), show: false, autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true,
      webviewTag: false, spellcheck: false, devTools: !app.isPackaged,
    },
  });
  const wc = fenster.webContents;
  wc.on('will-navigate', (e) => e.preventDefault());
  wc.on('before-input-event', (e, taste) => {
    if (taste.type === 'keyDown' && taste.key === 'F11') {
      fenster.setFullScreen(!fenster.isFullScreen());
      e.preventDefault();
    }
  });
  fenster.once('ready-to-show', () => fenster.show());
  fenster.on('closed', () => {
    fenster = null;
    streamfenster?.close();
  });
  fenster.loadURL(START);
}

app.on('web-contents-created', (_e, wc) => {
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-attach-webview', (e) => e.preventDefault());
});

// Sonst hört Windows auf, das Stream-Fenster zu zeichnen, sobald ein anderes Fenster davor liegt, und OBS zeigt ein Standbild.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

// Nur eine Instanz: zwei gleichzeitige Programme könnten sich die Sammlung gegenseitig überschreiben.
if (ZIEL) {
  helfe({ dateien: originalDateien, exe: app.getPath('exe'), ziel: ZIEL, argumente: process.argv }).finally(() => app.exit());
} else if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    if (!fenster) return;
    if (fenster.isMinimized()) fenster.restore();
    fenster.focus();
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    ladeSprache();
    sperreSitzung();
    registriereProtokolle();
    registriereAnfragen();
    sichereAlles(); // Falls der PC beim letzten Mal abgestürzt ist oder Windows die App beendet hat.
    starteDienst();
    oeffneFenster();
    if (app.isPackaged) aktualisierer.starte();
  });
  app.on('window-all-closed', () => gespeichert().finally(() => app.quit()));
  app.on('will-quit', () => {
    sichereAlles();
    if (app.isPackaged) aktualisierer.spieleEin();
  });
} else {
  app.quit();
}
