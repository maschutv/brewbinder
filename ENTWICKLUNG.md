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
| `src/deckbau` | Rollen, Profil, Optimierer, Manabasis, Simulation, Turnierauswertung |
| `ui` | Oberfläche |

Texte der Oberfläche stehen auf Deutsch im Quelltext und laufen durch `tr(…)`; die englische Fassung steht in `src/kern/en.json`. Ein Test meldet fehlende und überzählige Übersetzungen. Begriffe folgen den deutschen Magic-Karten und dem Sprachgebrauch der Spieler.

## Deutsche Suche

`src/kern/deutsch.json.gz` enthält die gedruckten deutschen Namen, Typen und Regeltexte (Quelle: Scryfall). `node tools/deutsch.js` erzeugt die Datei neu; das lohnt sich vor einer Veröffentlichung, wenn neue Sets erschienen sind. Dazwischen holt die App neuere deutsche Karten selbst, sobald man die Kartendaten aktualisiert.

## Neue Version veröffentlichen

1. Version in `package.json` und `package-lock.json` erhöhen und in `neues.json` oben einen Eintrag mit kurzen Sätzen auf Deutsch und Englisch ergänzen. Die App zeigt ihn vor und nach dem Update, GitHub bei der Veröffentlichung.
2. Änderungen hochladen und einen Tag setzen: `git tag v<Version>` und `git push origin main v<Version>`.
3. GitHub testet, baut das ZIP und veröffentlicht es (`.github/workflows/release.yml`). Installierte Apps finden es beim nächsten Start oder innerhalb von sechs Stunden.

Die App nimmt nur ein ZIP aus diesem Projekt an, dessen SHA-256-Prüfsumme zur Angabe von GitHub passt (`src/kern/update.js`).
