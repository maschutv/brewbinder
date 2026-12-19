// Packt den frischen Build als ZIP zum Weitergeben. Eigene Daten (Sammlung, Decks, Bilder) dürfen nie hinein.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { version } = require('../package.json');

const WURZEL = path.join(__dirname, '..');
const QUELLE = path.join(WURZEL, 'dist', 'win-unpacked');
const ABLAGE = path.join(WURZEL, 'dist', 'paket');
const ZIEL = path.join(WURZEL, 'Weitergabe');
const EIGENES = /^(Daten|daten-entwicklung|sammlung\.json|decks\.json|abgleich\.json|einstellungen\.json)$/i;

if (!fs.existsSync(path.join(QUELLE, 'Brewbinder.exe'))) throw new Error('Kein Build gefunden. Zuerst „npm run paket“ ausführen.');
const eigenes = fs.readdirSync(QUELLE, { recursive: true }).filter((n) => EIGENES.test(path.basename(n)));
if (eigenes.length) throw new Error(`Im Build liegen eigene Daten (${eigenes.join(', ')}). Abgebrochen.`);

const ordner = path.join(ABLAGE, 'Brewbinder');
fs.rmSync(ABLAGE, { recursive: true, force: true });
fs.cpSync(QUELLE, ordner, { recursive: true });
fs.copyFileSync(path.join(__dirname, 'LIESMICH.txt'), path.join(ordner, 'LIESMICH - README.txt'));

fs.mkdirSync(ZIEL, { recursive: true });
const zip = path.join(ZIEL, `Brewbinder-${version}.zip`);
fs.rmSync(zip, { force: true });
// Das mit Windows gelieferte tar erkennt an der Endung, dass ein ZIP entstehen soll.
execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-a', '-cf', zip, '-C', ABLAGE, 'Brewbinder']);
fs.rmSync(ABLAGE, { recursive: true, force: true });
console.log(`Bereit: ${zip} (${Math.round(fs.statSync(zip).size / 1e6)} MB)`);
