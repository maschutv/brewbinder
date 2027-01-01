// Stellt den Spielkern für „Gegen Computer spielen“ zusammen: node tools/spielkern.js
// Quelle ist der angepasste Forge-Quelltext (GPL-3.0) in ../brewbinder-gegner/forge, dort vorher bauen (siehe ENTWICKLUNG.md).
// Ergebnis: spielkern/ mit spielkern.jar, java/ (verkleinertes Java) und res/ (nur die Teile, die das Spiel braucht).

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const WURZEL = path.join(__dirname, '..');
const FORGE = process.env.FORGE_QUELLE ?? path.join(WURZEL, '..', 'brewbinder-gegner', 'forge');
// Nur ein frei weitergebbares Java (Eclipse Temurin), nie das von Oracle: https://adoptium.net
const TEMURIN = path.join(FORGE, '..', 'werkzeug', 'temurin-21');
const JDK = path.join(TEMURIN, fs.readdirSync(TEMURIN).find((n) => n.startsWith('jdk-')));
const ZIEL = path.join(WURZEL, 'spielkern');
const TAR = path.join(process.env.SystemRoot, 'System32', 'tar.exe');
const MODULE = 'java.se,jdk.unsupported,jdk.crypto.ec,jdk.zipfs,jdk.charsets,jdk.localedata';
// Nicht gebraucht: Abenteuer, Musik, Eroberung, Draft, Rätsel und alle Sprachen außer Deutsch und Englisch
const TEILE = ['ai', 'blockdata', 'defaults', 'editions', 'effects', 'fonts', 'formats', 'licenses', 'lists', 'setlookup', 'skins', 'sound', 'tokenscripts'];

const jars = path.join(FORGE, 'forge-gui-web', 'target');
const jar = fs.readdirSync(jars).filter((n) => /^spielkern-\d+-jar-with-dependencies\.jar$/.test(n)).sort((a, b) => parseInt(b.slice(10), 10) - parseInt(a.slice(10), 10))[0];
if (!jar) throw new Error('Der Spielkern ist noch nicht gebaut.');

fs.mkdirSync(path.join(ZIEL, 'res'), { recursive: true });
const laufzeit = path.join(ZIEL, 'java', 'release');
if (!fs.existsSync(laufzeit) || !fs.readFileSync(laufzeit, 'utf8').includes(`JAVA_VERSION="${path.basename(JDK).slice(4).split('+')[0]}"`)) {
  fs.rmSync(path.join(ZIEL, 'java'), { recursive: true, force: true });
  execFileSync(path.join(JDK, 'bin', 'jlink.exe'), ['--add-modules', MODULE, '--include-locales=de,en', '--strip-debug', '--no-header-files', '--no-man-pages', '--compress=2', '--output', path.join(ZIEL, 'java')], { stdio: 'inherit' });
}
fs.copyFileSync(path.join(jars, jar), path.join(ZIEL, 'spielkern.jar'));
fs.copyFileSync(path.join(FORGE, 'LICENSE'), path.join(ZIEL, 'LICENSE'));
const nummer = jar.match(/\d+/)[0];
fs.writeFileSync(path.join(ZIEL, 'SOURCE.txt'), `This folder is a modified version of Forge (https://github.com/Card-Forge/forge), licensed under the GNU GPL, version 3 or later. See LICENSE.
Complete source code with all changes: https://github.com/maschutv/brewbinder/releases/tag/spielkern-${nummer}

The folder "java" is Eclipse Temurin (https://adoptium.net), licensed under the GNU GPL, version 2, with the Classpath Exception. See java/legal.
Java version: ${fs.readFileSync(laufzeit, 'utf8').match(/JAVA_VERSION="(.+?)"/)[1]}, source code: https://github.com/adoptium/temurin21-binaries/releases
`);
const quelle = path.join(FORGE, 'forge-gui', 'res'), ziel = path.join(ZIEL, 'res');
fs.rmSync(ziel, { recursive: true, force: true });
for (const t of TEILE) fs.cpSync(path.join(quelle, t), path.join(ziel, t), { recursive: true });
fs.mkdirSync(path.join(ziel, 'languages'));
for (const n of fs.readdirSync(path.join(quelle, 'languages'))) if (/(de-DE|en-US)\./.test(n)) fs.copyFileSync(path.join(quelle, 'languages', n), path.join(ziel, 'languages', n));
for (const t of ['commanderprecons', 'precons', 'themes']) fs.cpSync(path.join(quelle, 'quest', t), path.join(ziel, 'quest', t), { recursive: true });
// 30.000 kleine Kartendateien kommen als eine ZIP mit: schneller zu kopieren und zu starten
fs.mkdirSync(path.join(ziel, 'cardsfolder'));
const ordner = fs.readdirSync(path.join(quelle, 'cardsfolder'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
execFileSync(TAR, ['-a', '-cf', path.join(ziel, 'cardsfolder', 'cardsfolder.zip'), '-C', path.join(quelle, 'cardsfolder'), ...ordner]);

const groesse = (o) => fs.readdirSync(o, { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).reduce((s, d) => s + fs.statSync(path.join(d.parentPath, d.name)).size, 0);
console.log(`Bereit: ${ZIEL} aus ${jar}, ${Math.round(groesse(ZIEL) / 1e6)} MB`);
