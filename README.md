# Brewbinder

*A free Windows app to manage your Magic: The Gathering collection and build decks from the cards you own. The app is available in English and German. [Download the latest version](https://github.com/maschutv/brewbinder/releases/latest), extract the ZIP and run `Brewbinder.exe`.*

Windows-Programm für eine Magic-Sammlung: Karten mit Bildern verwalten, Decks für alle Formate führen und aus der eigenen Sammlung starke Decks bauen lassen.

## Benutzen

[Neueste Version herunterladen](https://github.com/maschutv/brewbinder/releases/latest), das ZIP vollständig entpacken und `Brewbinder.exe` starten. Die App ist nicht signiert, deshalb warnt Windows beim ersten Start eventuell. Updates lädt sie danach selbst und spielt sie beim Neustart ein.

Alle Daten liegen im Ordner `Daten` neben der Exe. Wer diesen Ordner sichert, hat Sammlung und Decks gesichert; tägliche Sicherungen legt das Programm zusätzlich in `Daten\Sicherungen` ab.

- **Sammlung:** suchen, filtern, nach Kartentyp gruppieren, Anzahl, Edition, Artwork und Foil ändern, Karten hinzufügen (englischer oder deutscher Name), ManaBox-CSV importieren und exportieren (nur neue Karten oder alles).
- **Decks:** selbst zusammenstellen, TXT-Dateien aus ManaBox importieren und dorthin exportieren, Decklisten einfügen und kopieren, Regelprüfung, Analyse, enthaltene Combos, Verbesserungsvorschläge. Pro Deck lässt sich festlegen, ob seine Karten zusätzlich zur Sammlung zählen; diese stehen dann auch dem Deckbauer zur Verfügung.
- **Deckbauer:** Commander oder Turnierdeck wählen, bauen lassen, Vorschläge für fehlende Karten mit Preis übernehmen.
- **Sprache:** unten links zwischen Deutsch und English umschalten.
- **Fehler melden:** unten links „Über / Fehler melden“, dort lässt sich ein Fehlerbericht ohne persönliche Daten kopieren und als [Issue](https://github.com/maschutv/brewbinder/issues) eintragen.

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
| `src/deckbau` | Rollen, Profil, Optimierer, Manabasis, Simulation, Turnierauswertung |
| `ui` | Oberfläche |

Texte der Oberfläche stehen auf Deutsch im Quelltext und laufen durch `tr(…)`; die englische Fassung steht in `src/kern/en.json`. Ein Test meldet fehlende und überzählige Übersetzungen. Begriffe folgen den deutschen Magic-Karten und dem Sprachgebrauch der Spieler.

## Neue Version veröffentlichen

1. Version in `package.json` und `package-lock.json` erhöhen und in `CHANGELOG.md` oben einen Abschnitt `## <Version>` ergänzen.
2. Änderungen hochladen und einen Tag setzen: `git tag v<Version>` und `git push origin main v<Version>`.
3. GitHub testet, baut das ZIP und veröffentlicht es (`.github/workflows/release.yml`). Installierte Apps finden es beim nächsten Start oder innerhalb von sechs Stunden.

Die App nimmt nur ein ZIP aus diesem Projekt an, dessen SHA-256-Prüfsumme zur Angabe von GitHub passt (`src/kern/update.js`).

## Rechtliches

Brewbinder is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
