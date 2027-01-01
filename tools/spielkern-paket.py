# Packt den Spielkern und seinen vollständigen Quelltext für die Veröffentlichung „spielkern-N“: python tools/spielkern-paket.py
# Vorher bauen und „node tools/spielkern.js“ ausführen. Ergebnis in dist/, Nummer und Prüfsumme in spielkern.json.
import hashlib, json, os, re, shutil, subprocess, zipfile
from pathlib import Path

WURZEL = Path(__file__).resolve().parent.parent
FORGE = WURZEL.parent / 'brewbinder-gegner' / 'forge'
DIST = WURZEL / 'dist'
DIST.mkdir(exist_ok=True)
nummer = int(re.search(r'releases/tag/spielkern-(\d+)', (WURZEL / 'spielkern' / 'SOURCE.txt').read_text('utf8'))[1])
name = f'spielkern-{nummer}'
# Daten, die Brewbinder nicht mitliefert
OHNE = re.compile(r'^forge-gui/res/(adventure|music|conquest|cube|draft|puzzle|sealed|tutorial)/')


def git(*args, **mehr):
    return subprocess.run(['git', *args], cwd=FORGE, capture_output=True, check=True, **mehr).stdout


def packe(ziel, paare):
    with zipfile.ZipFile(ziel, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for datei, als in paare:
            z.write(datei, als) if isinstance(datei, Path) else z.writestr(als, datei)
    print(ziel.name, round(ziel.stat().st_size / 1e6), 'MB')


kern = WURZEL / 'spielkern'
packe(DIST / f'{name}.zip', [(p, 'spielkern/' + p.relative_to(kern).as_posix()) for p in sorted(kern.rglob('*')) if p.is_file()])

basis = git('rev-parse', 'HEAD').decode().strip()
dateien = [n for n in git('ls-files', '-z', '-co', '--exclude-standard').decode().split('\0') if n and not OHNE.match(n) and (FORGE / n).is_file()]
# Der Patch enthält auch neue Dateien; dafür dient eine Kopie des Index, der echte bleibt unberührt.
index = DIST / 'forge-index'
shutil.copy(FORGE / '.git' / 'index', index)
umgebung = {**os.environ, 'GIT_INDEX_FILE': str(index)}
neu = [n for n in git('ls-files', '-z', '-o', '--exclude-standard').decode().split('\0') if n]
if neu:
    git('add', '-N', '--', *neu, env=umgebung)
patch = git('diff', env=umgebung)
index.unlink()
java = re.search(r'JAVA_VERSION="(.+?)"', (kern / 'java' / 'release').read_text('utf8'))[1]
info = f"""Brewbinder game engine ({name}): complete corresponding source
{'=' * 64}

This is a modified version of Forge (https://github.com/Card-Forge/forge), a Magic: The Gathering rules engine.
Based on Forge commit {basis}.
Modified for Brewbinder (https://github.com/maschutv/brewbinder) in January 2027.

License: GNU General Public License, version 3 or later, like Forge itself. See the file LICENSE. There is no warranty.

What was changed (brewbinder.patch lists every line):
- the web server only listens on this PC
- German prompts, rules texts, log and phase list
- undo across turns, combat and computer actions
- chosen card images, stops in the phase list, no warning about cards the computer plays badly

Left out because Brewbinder does not include it: music and the data for Adventure, Conquest, Draft, Cube, Puzzle, Sealed and the tutorial.

Build (Java 17 or later, Maven 3.9):
  mvn -DskipTests -Dcheckstyle.skip -Pweb -Dspielkern={name} -pl forge-gui-web -am install
  Result: forge-gui-web/target/{name}-jar-with-dependencies.jar
tools/spielkern.js in the Brewbinder repository then puts together the folder "spielkern".

Java in the Brewbinder download: Eclipse Temurin {java}, reduced with jlink (GNU GPL, version 2, with the Classpath Exception).
Source code: https://github.com/adoptium/temurin21-binaries/releases
"""
packe(DIST / f'{name}-quelltext.zip', [(info, f'{name}-quelltext/BREWBINDER.txt'), (patch, f'{name}-quelltext/brewbinder.patch'), *((FORGE / n, f'{name}-quelltext/{n}') for n in dateien)])

summe = hashlib.sha256((DIST / f'{name}.zip').read_bytes()).hexdigest()
(WURZEL / 'spielkern.json').write_text(json.dumps({'nummer': nummer, 'sha256': summe}, indent=2) + '\n', 'utf8', newline='\n')
print(nummer, summe)
