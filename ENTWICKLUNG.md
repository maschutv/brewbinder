# Brewbinder entwickeln

## Woher das Wissen kommt

| Quelle | Wofür |
| --- | --- |
| Scryfall | Karten, Regeltexte, Legalität, Preise, Bilder |
| EDHREC | welche Karten echte Commander-Decks spielen |
| MTGO-Turnierlisten | Vorlagen für Standard, Pioneer, Modern, Legacy, Vintage, Pauper, Premodern |
| Commander Spellbook | Combos |
| Berechnungen des Magic-Profis Frank Karsten | empfohlene Anzahl an Ländern und Manaquellen je Farbe |

An Commander Spellbook werden nur Kartennamen des Decks (bei gezielter Combo-Suche die der passenden Sammlungskarten) geschickt, sonst werden nur Daten abgerufen: Kartendaten, Preise, Bilder, Decklisten und von GitHub die neueste Version der App.

## Entwickeln

```
npm install
npm start        # Entwicklungsdaten in daten-entwicklung oder %MTG_DATEN%
npm test
npm run build    # baut die Exe und übernimmt sie nach App, Daten bleiben erhalten
npm run paket    # baut ein ZIP zum Weitergeben nach Weitergabe (ohne eigene Daten)
```

| Ordner | Inhalt |
| --- | --- |
| `main.js`, `preload.js` | Fenster, Dateidialoge, Bilder |
| `src/dienst` | Hintergrunddienst mit fester Liste erlaubter Aufrufe |
| `src/kern` | Kartendaten, Sammlung, Decks, Formate, Netzzugriff |
| `src/scan` | Karten mit dem Handy scannen: Bilderkennung, Webserver fürs WLAN, Handyseite |
| `src/deckbau` | Rollen, Profil, Optimierer, Manabasis, Simulation, Turnierauswertung |
| `src/gegner` | Spiel gegen den Computer: Spielkern steuern, deutsche Kartenbilder, Spielseite |
| `spielkern` | der fertige Spielkern (nicht in Git, siehe unten) |
| `ui` | Oberfläche |

Texte der Oberfläche stehen auf Deutsch im Quelltext und laufen durch `tr(…)`; die englische Fassung steht in `src/kern/en.json`. Ein Test meldet fehlende und überzählige Übersetzungen. Begriffe folgen den deutschen Magic-Karten und dem Sprachgebrauch der Spieler.

## Deutsche Karten

`src/kern/deutsch.json.gz` enthält die gedruckten deutschen Namen, Typen und Regeltexte (Quelle: Scryfall). `node tools/deutsch.js` erzeugt die Datei neu; das lohnt sich vor einer Veröffentlichung, wenn neue Sets erschienen sind. Dazwischen holt die App neuere deutsche Karten selbst, sobald man die Kartendaten aktualisiert.

In der deutschen App heißen alle Karten deutsch: `anzeigename(k)` in `src/kern/deutsch.js` ist der Name für die Oberfläche, `k.name` bleibt englisch und gilt für Suche, Kauflisten, Links und Dateien. Antworten des Dienstes enthalten beides (`name`, `englisch`).

`src/kern/deutschbilder.json.gz` sagt, welche Ausgabe es auch auf Deutsch gibt und welche Id ihr Bild hat (`node tools/deutschbilder.js`, etwa 6 Minuten). Getauscht wird an einer einzigen Stelle, im Protokoll `karte://` in `main.js`: dieselbe Ausgabe auf Deutsch, sonst bleibt das englische Bild, damit das Artwork stimmt. Für Karten, die man nicht besitzt, wählt `k.muster` gleich eine Ausgabe mit deutschem Bild. Der Scanner vergleicht weiter mit den echten Bildern beider Sprachen.

## Karten mit dem Handy scannen

Solange der Scan-Dialog offen ist, läuft auf dem PC ein kleiner https-Server fürs Heimnetz (`src/scan/server.js`). Er antwortet nur auf Adressen mit dem zufälligen Schlüssel aus dem QR-Code. Das Zertifikat erstellt die App selbst, deshalb warnt der Handy-Browser beim ersten Mal; ohne https gibt kein Browser die Kamera frei. Erkannt wird auf dem PC, Kamerabilder verlassen das Heimnetz nicht.

1. `kartenrand.js` sucht mögliche Kartenränder, `merkmale.js` macht aus jedem einen Fingerabdruck, `erkennung.js` vergleicht ihn mit allen Drucken.
2. Gibt es dasselbe Artwork in mehreren Ausgaben, legt `edition.js` das Kamerabild genau über die Vergleichsbilder und prüft nur die Stellen, an denen sie sich unterscheiden. Bleibt es knapp, fragt die App nach.
3. Steht die Sprache am Handy auf „Auto“, vergleicht `kartensprache.js` den Text mit dem englischen und dem deutschen Bild derselben Ausgabe. Den deutschen Druck findet der Dienst über Scryfall (`scanDeutsch`, 60 Tage gemerkt). Fehlt dessen Bild, muss das englische allein reichen. Was zu keinem passt, bleibt „unklar“. Foils lassen sich so nicht erkennen, das bleibt ein Knopf am Handy. Er gilt für die zuletzt gescannte Karte, auch wenn sie schon weggelegt ist; die nächste beginnt wieder als normal.

Der Schlüssel in der Adresse wird je Installation einmal ausgelost und steht mit dem Zertifikat in `Daten/handyscan.json`. So verbindet sich eine noch offene Handyseite wieder, wenn das Scan-Fenster neu aufgeht. Hat ein Update die Seite geändert, lädt sie sich selbst neu.

`src/scan/erkennung.bin` enthält die Fingerabdrücke. `tools/scandaten.py` und danach `tools/scandaten.js` erzeugen sie neu; das ist nach neuen Sets nötig, sonst erkennt die App deren Karten nicht. Beim Entwickeln begrenzt `MTG_SCAN_HOST=127.0.0.1` den Server auf den eigenen PC.

## Neue Version veröffentlichen

1. Version in `package.json` und `package-lock.json` erhöhen und in `neues.json` oben einen Eintrag mit kurzen Sätzen auf Deutsch und Englisch ergänzen. Die App zeigt ihn vor und nach dem Update, GitHub bei der Veröffentlichung.
2. Änderungen hochladen und einen Tag setzen: `git tag v<Version>` und `git push origin main v<Version>`.
3. GitHub testet, baut das ZIP und veröffentlicht es (`.github/workflows/release.yml`). Installierte Apps finden es beim nächsten Start oder innerhalb von sechs Stunden.

Die App nimmt nur ein ZIP aus diesem Projekt an, dessen SHA-256-Prüfsumme zur Angabe von GitHub passt (`src/kern/update.js`).

## Sicherungen

`src/kern/sicherung.js` schreibt Sammlung, Decks, Abgleichstände und Preisverlauf in eine Datei `Daten/Sicherungen/Brewbinder <Datum> <Uhrzeit>.json`: beim Beenden und beim Start (falls Windows die App beendet hat), aber nur, wenn sich Sammlung oder Decks geändert haben. Die letzten 15 bleiben. Beschädigte Daten ergeben keine Sicherung; findet der Dienst beim Start welche, bietet `rettung()` in `main.js` die letzte Sicherung an. Wiederherstellen (Knopf „Sicherungen“) stoppt den Dienst, tauscht die Dateien und lädt die Oberfläche neu. Die Tageskopien aus `speicher.js` gibt es weiterhin.

## Combos auf Deutsch

Commander Spellbook liefert Abläufe und Ergebnisse nur auf Englisch. So bleiben sie auch gespeichert, denn die Bewertung liest den englischen Text. Erst für die Anzeige übersetzt `src/kern/kombotext.js` sie mit festen Regeln: Kartennamen werden ersetzt, jeder Satz wird in Auslöser, Tätigkeit und Folge zerlegt. Sätze ohne passende Regel bleiben englisch, und die Oberfläche weist darauf hin.

## Stream-Fenster

Das Testspiel kann ein zweites Fenster für Zuschauer öffnen (`ui/stream.html`, `ui/js/stream.js`, eigenes `preload-stream.js` ohne Zugriff auf Daten). Den Stand dafür baut `zuschauersicht()` in `ui/js/spielsicht.js`: Von Hand, Bibliothek und verdeckten Karten enthält er nur Anzahlen, nie Namen oder Bilder. Alles Neue, das die Zuschauer sehen sollen, muss durch diese Funktion; ein Test in `test/spiel.test.js` prüft, dass kein verborgener Name herauskommt.

Sobald das Fenster einmal offen war, ist das Hauptfenster bis zum Programmende mit `setContentProtection` vor Aufnahmen geschützt. Das bleibt auch nach dem Schließen so, weil OBS bei einer fehlenden Quelle auf ein anderes Fenster desselben Programms ausweichen kann.

## Gegen den Computer spielen

Der Spielkern ist eine angepasste Fassung von [Forge](https://github.com/Card-Forge/forge) (GPL-3.0). Er läuft als unsichtbares Java-Programm, lauscht nur auf diesem PC und liefert die Spielseite. `src/gegner/gegner.js` startet ihn und legt die Spielseite als eigene, abgeschottete Ansicht über das Fenster.

```
cd ../brewbinder-gegner/forge
mvn -o -q -DskipTests -Dcheckstyle.skip -Pweb -Dspielkern=spielkern-N -pl forge-gui-web -am install   # N bei jedem Bau erhöhen
cd ../../mtg-sammlung
node tools/spielkern.js     # stellt spielkern/ aus dem neuesten Bau zusammen (rund 150 MB)
```

`spielkern/` ist zu groß für Git. Für GitHub gibt es deshalb je Spielkern eine eigene Veröffentlichung `spielkern-N` (als Vorabversion, damit die App sie nicht für ein Update hält) mit zwei Dateien:

- `spielkern-N.zip`: der fertige Ordner. Der automatische Bau holt ihn und prüft ihn gegen Nummer und Prüfsumme in `spielkern.json`.
- `spielkern-N-quelltext.zip`: der vollständige Quelltext mit allen Änderungen. Den verlangt die GPL, also nie weglassen.

`python tools/spielkern-paket.py` erzeugt beide Dateien in `dist/` und trägt die Prüfsumme ein. Erst diese Veröffentlichung anlegen, dann den Versions-Tag setzen.

- Einstellungen, Protokolle und Kartenbilder des Kerns liegen in `Daten/Computergegner`. Ein installiertes Forge bleibt unberührt.
- Sprache: Der Kern startet in der Sprache der App. Auf Deutsch zeigt er zu jeder Karte das Bild eines deutschen Drucks, am liebsten derselben Ausgabe (siehe „Deutsche Karten“). Karten ohne deutschen Druck und alle Tokens bleiben englisch.
- Deutsche Kartentexte im Spiel: `prompts-de-DE.txt` (Fragen) und `sentences-de-DE.txt` (ganze Sätze) in `forge-gui/res/languages`. Ein fehlender Satz lässt sich dort als Zeile `Englisch|Deutsch` ergänzen, dafür reicht danach `node tools/spielkern.js`.
- Das mitgelieferte Java ist Eclipse Temurin (frei weitergebbar), nie das von Oracle. `tools/spielkern.js` erwartet es entpackt in `../brewbinder-gegner/werkzeug/temurin-21`.

## Lizenz

Brewbinder steht unter der GPL-3.0 (`LICENSE`), weil der Spielkern aus Forge darunter steht.
