// Selbstaktualisierung: fragt die Veröffentlichungen auf GitHub ab, lädt das ZIP, prüft es und tauscht die Programmdateien aus.
// Ohne Electron-Abhängigkeit, damit alles testbar ist. `dateien` ist in der App original-fs, weil app.asar sonst wie ein Ordner behandelt wird.
//
// Ablauf: Die laufende App entpackt die neue Version nach Daten\Update\neu\Brewbinder. Beim Beenden startet sie die dortige Exe,
// die auf das Ende der alten App wartet, die Programmdateien ersetzt und das Programm bei Bedarf wieder startet.
// Der Ordner „Daten“ und Dateien, die nicht zum Programm gehören, bleiben unberührt.

const { execFile } = require('node:child_process');
const crypto = require('node:crypto');
const path = require('node:path');

const PROJEKT = 'maschutv/brewbinder';
const ABFRAGE = `https://api.github.com/repos/${PROJEKT}/releases/latest`;
const EXE = 'Brewbinder.exe';
const MAX_BYTES = 600e6;

const zahlen = (v) => /^(\d+)\.(\d+)\.(\d+)$/.exec(v)?.slice(1).map(Number) ?? null;

/** Ist Version a neuer als b? Unlesbare Angaben gelten nie als neuer. */
function istNeuer(a, b) {
  const [x, y] = [zahlen(a), zahlen(b)];
  if (!x || !y) return false;
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
}

/** Antwort von GitHub → { version, adresse, groesse, sha256 } oder null, wenn es nichts Neueres gibt. */
function waehleUpdate(antwort, aktuell) {
  const version = String(antwort?.tag_name ?? '').replace(/^v/, '');
  if (antwort?.draft || antwort?.prerelease || !istNeuer(version, aktuell)) return null;
  const name = `Brewbinder-${version}.zip`;
  const paket = antwort.assets?.find((a) => a.name === name);
  const sha256 = /^sha256:([0-9a-f]{64})$/.exec(paket?.digest ?? '')?.[1];
  const adresse = `https://github.com/${PROJEKT}/releases/download/v${version}/${name}`;
  if (!sha256 || paket.browser_download_url !== adresse || !(paket.size > 0 && paket.size <= MAX_BYTES)) return null;
  return { version, adresse, groesse: paket.size, sha256 };
}

const orte = (daten) => {
  const ordner = path.join(daten, 'Update');
  return { ordner, zip: path.join(ordner, 'paket.zip'), neu: path.join(ordner, 'neu'), programm: path.join(ordner, 'neu', 'Brewbinder'), alt: path.join(ordner, 'alt'), bereit: path.join(ordner, 'bereit.json') };
};

/** Schreibt den Datenstrom in eine Datei und prüft Größe und Prüfsumme. */
async function speichereGeprueft(dateien, strom, ziel, { groesse, sha256 }, beiFortschritt) {
  const summe = crypto.createHash('sha256');
  const datei = await dateien.promises.open(ziel, 'w');
  let menge = 0;
  try {
    for await (const stueck of strom) {
      menge += stueck.length;
      if (menge > groesse) break;
      summe.update(stueck);
      await datei.writeFile(stueck);
      beiFortschritt(menge / groesse);
    }
  } finally {
    await datei.close();
  }
  if (menge !== groesse || summe.digest('hex') !== sha256) throw new Error('update: checksum mismatch');
}

// Das mit Windows gelieferte tar kann ZIP-Dateien. Relative Pfade, damit Umlaute im Benutzernamen nicht stören.
const entpacke = (ordner) => new Promise((fertig, fehler) => {
  const tar = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
  execFile(tar, ['-xf', 'paket.zip', '-C', 'neu'], { cwd: ordner, windowsHide: true }, (f) => (f ? fehler(f) : fertig()));
});

const istProgramm = (dateien, ordner) => [EXE, path.join('resources', 'app.asar')].every((n) => dateien.existsSync(path.join(ordner, n))) && !dateien.existsSync(path.join(ordner, 'Daten'));

/** Lädt und entpackt das Update. Danach liegt es fertig geprüft bereit. */
async function bereiteVor(dateien, daten, update, hole, beiFortschritt = () => {}) {
  const o = orte(daten);
  await dateien.promises.rm(o.ordner, { recursive: true, force: true, maxRetries: 5 });
  await dateien.promises.mkdir(o.neu, { recursive: true });
  const antwort = await hole(update.adresse);
  if (!antwort.ok) throw new Error(`GitHub: ${antwort.status}`);
  await speichereGeprueft(dateien, antwort.body, o.zip, update, beiFortschritt);
  await entpacke(o.ordner);
  if (!istProgramm(dateien, o.programm)) throw new Error('update: incomplete');
  await dateien.promises.rm(o.zip, { force: true });
  await dateien.promises.writeFile(o.bereit, JSON.stringify({ version: update.version }));
}

/** Version eines fertig vorbereiteten Updates, sonst null. */
function vorbereitet(dateien, daten, aktuell) {
  const o = orte(daten);
  try {
    const { version } = JSON.parse(dateien.readFileSync(o.bereit, 'utf8'));
    return istNeuer(version, aktuell) && istProgramm(dateien, o.programm) ? version : null;
  } catch {
    return null;
  }
}

/** Entfernt Reste eines früheren Updates. Was noch gesperrt ist, verschwindet beim nächsten Start. */
const raeumeAuf = (dateien, daten) => dateien.promises.rm(orte(daten).ordner, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }).catch(() => {});

/** Läuft dieses Programm aus Daten\Update\neu\Brewbinder? Dann ist es der Helfer, und das Ziel ergibt sich aus dem Ort. */
function helferZiel(dateien, exe) {
  const ende = path.join('Daten', 'Update', 'neu', 'Brewbinder');
  const ordner = path.dirname(exe);
  if (!ordner.toLowerCase().endsWith(path.sep + ende.toLowerCase())) return null;
  const ziel = ordner.slice(0, -ende.length - 1);
  return dateien.existsSync(path.join(ziel, 'resources')) ? ziel : null;
}

const warte = (ms) => new Promise((r) => setTimeout(r, ms));

async function warteAufEnde(pid, ms = 60000) {
  for (const ende = Date.now() + ms; Date.now() < ende; await warte(200)) {
    try {
      process.kill(pid, 0);
    } catch {
      return;
    }
  }
  throw new Error('update: app still running');
}

/** Kurz gesperrte Dateien (Virenscanner, auslaufende Prozesse) sind normal; deshalb mehrere Versuche. */
async function beharrlich(aktion, versuche, pauseMs) {
  for (let n = 1; ; n++) {
    try {
      return await aktion();
    } catch (f) {
      if (n >= versuche) throw f;
      await warte(pauseMs);
    }
  }
}

/**
 * Ersetzt die Programmdateien in `ziel` durch die aus `quelle`. Klappt etwas nicht, kommt die alte Version vollständig zurück.
 * Die Exe geht zuerst und kommt zuletzt: Ein halb ausgetauschtes Programm lässt sich so nie starten.
 */
async function tauscheAus(dateien, quelle, ziel, { versuche = 60, pauseMs = 500 } = {}) {
  if (!istProgramm(dateien, quelle)) throw new Error('update: incomplete');
  const { alt } = orte(path.join(ziel, 'Daten'));
  const p = dateien.promises;
  await p.rm(alt, { recursive: true, force: true });
  await p.mkdir(alt, { recursive: true });
  const namen = (await p.readdir(quelle)).filter((n) => n !== EXE);
  const verschoben = [];
  const kopiert = [];
  try {
    for (const n of [EXE, ...namen]) {
      if (!dateien.existsSync(path.join(ziel, n))) continue;
      await beharrlich(() => p.rename(path.join(ziel, n), path.join(alt, n)), versuche, pauseMs);
      verschoben.push(n);
    }
    for (const n of [...namen, EXE]) {
      kopiert.push(n);
      await p.cp(path.join(quelle, n), path.join(ziel, n), { recursive: true });
    }
  } catch (f) {
    for (const n of kopiert) await beharrlich(() => p.rm(path.join(ziel, n), { recursive: true, force: true }), versuche, pauseMs);
    for (const n of verschoben.reverse()) await beharrlich(() => p.rename(path.join(alt, n), path.join(ziel, n)), versuche, pauseMs);
    throw f;
  }
}

module.exports = { PROJEKT, ABFRAGE, EXE, istNeuer, waehleUpdate, orte, bereiteVor, vorbereitet, raeumeAuf, helferZiel, warteAufEnde, tauscheAus };
