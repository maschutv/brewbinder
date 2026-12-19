// Übernimmt den frischen Build nach „App“. Der Ordner „App\Daten“ (Sammlung, Decks, Bilder) bleibt dabei unangetastet.

const fs = require('node:fs');
const path = require('node:path');

const WURZEL = path.join(__dirname, '..');
const QUELLE = path.join(WURZEL, 'dist', 'win-unpacked');
const ZIEL = path.join(WURZEL, 'App');
const BLEIBT = 'Daten';

if (!fs.existsSync(path.join(QUELLE, 'Brewbinder.exe'))) throw new Error('Kein Build gefunden. Zuerst „npm run build“ ausführen.');
if (fs.existsSync(path.join(QUELLE, BLEIBT))) throw new Error(`Der Build enthält einen Ordner „${BLEIBT}“. Abgebrochen, damit keine Sammlung überschrieben wird.`);

/** Eine laufende Exe lässt sich unter Windows nicht zum Schreiben öffnen. Das wird geprüft, bevor etwas gelöscht wird. */
function pruefeGeschlossen() {
  for (const name of fs.readdirSync(ZIEL)) if (name.endsWith('.exe')) fs.closeSync(fs.openSync(path.join(ZIEL, name), 'r+'));
}

fs.mkdirSync(ZIEL, { recursive: true });
try {
  pruefeGeschlossen();
  for (const name of fs.readdirSync(ZIEL)) if (name !== BLEIBT) fs.rmSync(path.join(ZIEL, name), { recursive: true, force: true });
} catch (f) {
  if (f.code === 'EPERM' || f.code === 'EBUSY' || f.code === 'EACCES') throw new Error('Die App läuft noch. Bitte schließen und noch einmal ausführen.');
  throw f;
}
fs.cpSync(QUELLE, ZIEL, { recursive: true });
console.log(`Bereit: ${path.join(ZIEL, 'Brewbinder.exe')}`);
