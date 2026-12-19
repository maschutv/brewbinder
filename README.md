<p align="center"><img src="ui/symbol.png" width="120" alt="Brewbinder icon"></p>
<h1 align="center">Brewbinder</h1>
<p align="center"><b>Build strong Magic: The Gathering decks from the cards you already own.</b><br>Free Windows app in English and German.</p>
<p align="center"><a href="https://github.com/maschutv/brewbinder/releases/latest"><b>⬇ Download the latest version</b></a> · <a href="https://github.com/maschutv/brewbinder/issues">Report a bug</a> · <a href="#deutsch">Deutsch</a></p>

<p align="center"><a href="https://github.com/maschutv/brewbinder/blob/main/docs/brewbinder-video.mp4"><img src="docs/images/video.jpg" width="300" alt="Watch the Brewbinder video"></a><br><b>▶ Watch the video</b> (1 minute)</p>

![Collection grouped by card type](docs/images/collection.jpg)

## What is Brewbinder?

You own thousands of cards, but which decks are in there? Brewbinder shows your whole collection with pictures and prices, and builds playable decks from it. It starts with your cards, compares them with real decks, and tells you which missing cards would help the most.

## Features

### Your collection
- Every card with picture, price, edition, artwork and foil
- Search and filter by color, rarity, set, format and rules text, or group everything by card type
- Import your collection from ManaBox (CSV) and export it back

### Deck builder
- Pick a commander and a power level, and get a 100-card deck from your own cards
- Also builds tournament-style decks for Standard, Pioneer, Modern, Legacy, Vintage, Pauper and Premodern
- Suggests cards you don't own yet, with price and the card they would replace

![Choosing a commander in the deck builder](docs/images/builder.jpg)

### Analysis
- Format legality, mana curve, mana sources by color, ramp, card advantage, removal and more
- Goldfish test with 2,000 simulated games

![Deck with mana curve and roles](docs/images/analysis.jpg)

### Combos
- Finds the combos in your decks, including decks you import, and shows the cards with pictures and steps

![Deck as images with its combos](docs/images/deck-images.jpg)

### Editions, artwork and foil
- Switch any card to the exact printing you own

![Choosing the edition of a card](docs/images/editions.jpg)

### And also
- Import decks as TXT from ManaBox or paste a decklist, and export them again
- Automatic updates: new versions are downloaded in the background

## Installation

1. [Download the ZIP](https://github.com/maschutv/brewbinder/releases/latest) and extract it completely, for example to "Documents". Don't use "C:\Program Files".
2. Start `Brewbinder.exe`. The app is not signed, so Windows may show "Windows protected your PC". Choose "More info", then "Run anyway".
3. On first start, the app downloads the card data (about 65 MB).

Brewbinder is a test version. If something goes wrong, please [open an issue](https://github.com/maschutv/brewbinder/issues). You can copy a bug report under "About / Report a bug".

## Your data

Your collection and decks stay on your PC, in the `Daten` folder next to the app. There is no account. To find combos, the app sends card names to Commander Spellbook. Otherwise it only downloads card data, prices, images, decklists and updates.

---

## Deutsch

**Brewbinder baut aus den Karten, die du schon besitzt, starke Magic-Decks.** Die App ist kostenlos, läuft unter Windows und lässt sich unten links auf Deutsch umstellen.

- **Sammlung:** alle Karten mit Bild, Preis, Edition, Artwork und Foil; suchen, filtern und nach Kartentyp gruppieren; Import und Export für ManaBox
- **Deckbauer:** Commander und Spielstärke wählen und ein Deck aus der eigenen Sammlung bauen lassen, dazu Decks für Standard, Pioneer, Modern, Legacy, Vintage, Pauper und Premodern
- **Vorschläge:** Karten, die dir noch fehlen, mit Preis und der Karte, die sie ersetzen
- **Analyse:** Legalität, Manakurve, Manaquellen, Ramp, Removal und ein Goldfish-Test mit 2.000 simulierten Spielen
- **Combos:** findet Combos in deinen Decks, auch in importierten
- **Updates:** lädt die App selbst im Hintergrund

**So geht es los:** [ZIP herunterladen](https://github.com/maschutv/brewbinder/releases/latest), vollständig entpacken (nicht nach „C:\Programme“) und `Brewbinder.exe` starten. Die App ist nicht signiert. Zeigt Windows eine Warnung, auf „Weitere Informationen“ und „Trotzdem ausführen“ klicken. Beim ersten Start werden rund 65 MB Kartendaten geladen.

Sammlung und Decks bleiben auf deinem PC im Ordner `Daten`. Für die Combo-Suche schickt die App Kartennamen an Commander Spellbook. Fehler bitte als [Issue](https://github.com/maschutv/brewbinder/issues) melden.

---

Card data and images: [Scryfall](https://scryfall.com). Deck data: [EDHREC](https://edhrec.com), MTGO and [Commander Spellbook](https://commanderspellbook.com). Brewbinder is not affiliated with any of them. The screenshots show a demo collection. Notes for developers (German): [ENTWICKLUNG.md](ENTWICKLUNG.md)

Brewbinder is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
