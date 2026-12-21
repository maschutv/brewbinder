// Verbindung zu Forge (https://github.com/Card-Forge/forge): Decks in Forges Deckordner legen und Forge starten.
// Forge ist ein eigenständiges Programm des Nutzers; Brewbinder liest nur seine Kartenlisten und schreibt Deckdateien.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');

const MARKE = 'Description=Brewbinder';
const wert = (v) => v.split('.').reduce((s, z) => s * 1000 + Number(z), 0);
const PROGRAMME = { forge: 'forge.exe', adventure: 'forge-adventure.exe' };

/** Ist das ein Forge-Programmordner? */
const istForge = (ordner) => Boolean(ordner) && fs.existsSync(path.join(ordner, 'res', 'editions')) && fs.existsSync(path.join(ordner, PROGRAMME.forge));

/** Übliche Orte; dazu jeder Ordner auf dem Desktop, der „Forge“ im Namen trägt. */
function findeForge(heim = os.homedir(), umgebung = process.env) {
  // Ordner mit „forge“ im Namen; entpackte Archive liegen oft doppelt verschachtelt, daher eine Ebene tiefer auch.
  const forgeOrdnerIn = (ordner, tiefe = 1) => {
    let eintraege = [];
    try {
      eintraege = fs.readdirSync(ordner, { withFileTypes: true }).filter((d) => d.isDirectory() && /forge/i.test(d.name));
    } catch {
      // Ordner fehlt
    }
    return eintraege.flatMap((d) => {
      const o = path.join(ordner, d.name);
      return tiefe > 0 ? [o, ...forgeOrdnerIn(o, tiefe - 1)] : [o];
    });
  };
  const orte = [...forgeOrdnerIn(path.join(heim, 'Desktop')), ...forgeOrdnerIn(path.join(heim, 'Downloads')), path.join(umgebung.ProgramFiles ?? 'C:\\Program Files', 'Forge'), path.join(umgebung.LOCALAPPDATA ?? '', 'Programs', 'Forge'), 'C:\\Forge', 'D:\\Forge'];
  // Liegen mehrere Versionen nebeneinander, gewinnt die neueste.
  return orte.filter(istForge).sort((a, b) => wert(version(b) ?? '0') - wert(version(a) ?? '0'))[0] ?? null;
}

/** Version aus dem Namen der Programmdatei, zum Beispiel forge-gui-desktop-2.0.16-jar-with-dependencies.jar */
function version(ordner) {
  const zahlen = fs.readdirSync(ordner).map((n) => n.match(/^forge-gui-desktop-(\d+(?:\.\d+)+)/)?.[1]).filter(Boolean);
  return zahlen.sort((a, b) => wert(b) - wert(a))[0] ?? null;
}

/** forge.profile.properties kann die Ordner für Benutzerdaten und Decks verlegen. */
function deckordner(ordner, umgebung = process.env) {
  const werte = {};
  try {
    for (const zeile of fs.readFileSync(path.join(ordner, 'forge.profile.properties'), 'utf8').split(/\r?\n/)) {
      const m = zeile.match(/^\s*(userDir|decksDir)\s*=\s*(.*?)\s*$/);
      if (m && m[2]) werte[m[1]] = path.resolve(ordner, m[2]);
    }
  } catch {
    // keine eigene Einstellung
  }
  return werte.decksDir ?? path.join(werte.userDir ?? path.join(umgebung.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming'), 'Forge'), 'decks');
}

/** Welche Karten kennt Forge, und unter welchem Kürzel führt es die Editionen? */
function liesEditionen(ordner) {
  const namen = new Set();
  const sets = new Map(); // Scryfall-Kürzel (klein) → { code, namen }
  let stand = '';
  const heute = new Date().toISOString().slice(0, 10);
  const verzeichnis = path.join(ordner, 'res', 'editions');
  for (const datei of fs.readdirSync(verzeichnis)) {
    if (!datei.endsWith('.txt')) continue;
    const text = fs.readFileSync(path.join(verzeichnis, datei), 'utf8');
    const feld = (n) => text.match(new RegExp(`^${n}=(.*)$`, 'm'))?.[1].trim();
    const code = feld('Code');
    if (!code) continue;
    const datum = feld('Date') ?? '';
    if (datum <= heute && datum > stand) stand = datum;
    const karten = new Set();
    const start = text.search(/^\[cards\]/m);
    if (start >= 0) {
      for (const zeile of text.slice(start).split(/\r?\n/)) {
        const m = zeile.match(/^\S+ (?:[A-Z] )?([^@[\]]+?)\s*(?:@.*)?$/);
        if (m && !/^\[/.test(zeile)) karten.add(m[1].toLowerCase());
      }
    }
    for (const n of karten) namen.add(n);
    sets.set((feld('ScryfallCode') ?? code).toLowerCase(), { code, namen: karten });
  }
  return { namen, sets, stand };
}

/** Name, unter dem Forge eine Karte führt: geteilte Karten ganz, Karten mit zwei Seiten nur mit der Vorderseite. */
const forgeName = (k) => (['split', 'aftermath'].includes(k.layout) ? k.name : k.name.split(' // ')[0]);

function unterordner(format) {
  if (['commander', 'duel', 'paupercommander', 'predh'].includes(format)) return 'commander';
  if (['brawl', 'competitivebrawl', 'standardbrawl'].includes(format)) return 'brawl';
  if (format === 'oathbreaker') return 'oathbreaker';
  if (format === 'tlr') return 'tiny_leaders';
  return 'constructed';
}

/**
 * Deckdatei im Forge-Format. deck: { name, format, karten: [{ name, layout, anzahl, zone, set }] }
 * Liefert { text, unterordner, unbekannt: Kartennamen, die diese Forge-Version noch nicht kennt }
 */
function deckText(deck, editionen) {
  const unbekannt = [];
  const zeile = (e) => {
    const name = forgeName(e);
    if (!editionen.namen.has(name.toLowerCase())) unbekannt.push(name);
    const set = e.set && editionen.sets.get(e.set.toLowerCase());
    return `${e.anzahl} ${name}${set?.namen.has(name.toLowerCase()) ? `|${set.code}` : ''}`;
  };
  const block = (titel, zone) => [`[${titel}]`, ...deck.karten.filter((e) => e.zone === zone).map(zeile)];
  const text = ['[metadata]', `Name=${deck.name.replace(/[\r\n]/g, ' ')}`, MARKE, ...block('Commander', 'kommandeur'), ...block('Main', 'haupt'), ...block('Sideboard', 'side'), ''].join('\n');
  return { text, unterordner: unterordner(deck.format), unbekannt: [...new Set(unbekannt)] };
}

/**
 * Legt das Deck in Forges Deckordner. Eine gleichnamige Datei wird nur ersetzt, wenn Brewbinder sie geschrieben hat;
 * ein in Forge selbst gebautes Deck bleibt unangetastet.
 */
function schreibeDeck(decks, deck, editionen, dateiname) {
  const { text, unterordner: unter, unbekannt } = deckText(deck, editionen);
  const ordner = path.join(decks, unter);
  fs.mkdirSync(ordner, { recursive: true });
  const stamm = dateiname(deck.name);
  let datei;
  for (let i = 1; ; i++) {
    datei = path.join(ordner, `${stamm}${i === 1 ? '' : i === 2 ? ' (Brewbinder)' : ` (Brewbinder ${i - 1})`}.dck`);
    if (!fs.existsSync(datei) || fs.readFileSync(datei, 'utf8').includes(MARKE)) break;
  }
  fs.writeFileSync(datei, text);
  return { datei, unterordner: unter, unbekannt };
}

/** Läuft Forge schon? Dann sieht es neue Decks erst nach einem Neustart. */
function laeuft() {
  return new Promise((fertig) => {
    const befehl = "Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'forge*.exe' -or ($_.Name -like 'java*.exe' -and $_.CommandLine -like '*forge-gui*') } | Measure-Object | ForEach-Object Count";
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', befehl], { windowsHide: true, timeout: 15000 }, (f, aus) => fertig(!f && Number(aus) > 0));
  });
}

/** Startet Forge oder den Adventure-Modus als eigenes Programm, das weiterläuft, wenn Brewbinder schließt. */
function starte(ordner, art = 'forge') {
  const exe = path.join(ordner, PROGRAMME[art] ?? PROGRAMME.forge);
  if (!fs.existsSync(exe)) throw new Error(exe);
  const kind = spawn(exe, [], { cwd: ordner, detached: true, stdio: 'ignore', windowsHide: false });
  kind.on('error', () => {}); // Startfehler meldet Windows selbst; Brewbinder läuft weiter.
  kind.unref();
}

module.exports = { istForge, findeForge, version, deckordner, liesEditionen, forgeName, deckText, schreibeDeck, laeuft, starte, PROGRAMME };
