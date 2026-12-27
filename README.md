<p align="center"><img src="ui/symbol.png" width="120" alt="Brewbinder icon"></p>
<h1 align="center">Brewbinder</h1>
<p align="center"><b>Build strong Magic: The Gathering decks from the cards you already own.</b><br>Free Windows app in English and German.</p>
<p align="center"><a href="https://github.com/maschutv/brewbinder/releases/latest"><b>⬇ Download the latest version</b></a> · <a href="https://github.com/maschutv/brewbinder/issues">Report a bug</a> · <a href="#deutsch">Deutsch</a></p>

https://github.com/user-attachments/assets/4f40c15f-704c-49d9-b885-5f3f798f0cb1

![Collection grouped by card type](docs/images/collection.jpg)

## What is Brewbinder?

You own thousands of cards, but which decks are in there? I kept asking myself that, without wanting to buy a pile of cards on Cardmarket first. That's how Brewbinder started: **brew** is what Magic players call building their own decks, and the **binder** is where your cards live. So: brew decks straight from your binder.

Brewbinder shows your whole collection with pictures and prices, and builds playable decks from it. It starts with your cards, compares them with real decks, and tells you which missing cards would help the most. Then you can test the deck right away, or play it against the computer.

## Features

### Which of my decks does this card fit?
- Click any card and see right away which of your own Commander decks it fits, even before you add it to your collection
- Shows how many players run the card with that commander, and which card in your deck it could replace
- The other way round: pick a card and let Brewbinder build a deck around it with the best of your commanders

![Clicking a card shows which of your decks it fits](docs/images/fits-your-decks.jpg)

### Your collection
- Every card with picture, price, edition, artwork, foil, language and condition
- Search and filter by color, rarity, set, format and rules text, or group everything by card type
- Card data and pictures from Scryfall, Cardmarket prices that update every day
- Import and export for ManaBox and Moxfield. Before an import you see what you already have and what is new, so nothing is counted twice
- Value of your collection over time, with the cards that went up or down

![Import with comparison against your collection](docs/images/import-sync.jpg)

### Deck builder
- Shows what you can build with your cards: your commanders, ranked by how much of their usual decks you already own
- Pick a commander and a power level, and get a 100-card deck from your own cards
- Also builds tournament-style decks for Standard, Pioneer, Modern, Legacy, Vintage, Pauper and Premodern
- Suggests cards you don't own yet, with price and the card they would replace
- Puts the missing cards on your clipboard as a Cardmarket wants list

![Choosing a commander in the deck builder](docs/images/builder.jpg)

### Playtest and Forge
- Playtest any deck like on Moxfield: opening hand and mulligan, tokens with real pictures, counters, life and a key for everything
- Play against the computer with one click in [Forge](https://github.com/Card-Forge/forge), also Commander with up to 5 opponents. No Forge yet? The app shows you how to get it

![Playtest with battlefield, hand and history](docs/images/playtest.jpg)

### Print proxies and tokens
- Print a whole deck, only the missing cards, its tokens or single cards in original size (63 × 88 mm), nine per sheet on A4 or US Letter, or save a PDF. For trying things out at home, not for official tournaments
- Every deck lists the tokens you need and the cards that make them

![Printing a deck in original size](docs/images/print.jpg)

### Analysis
- Format legality, mana curve, mana sources by color, ramp, card advantage, removal and more
- Goldfish test with 2,000 simulated games

![Deck with mana curve, roles and the playtest and Forge buttons](docs/images/deck.jpg)

### Combos
- Finds the combos in your decks, including decks you import, and shows the cards with pictures and steps

![Deck as images with its combos](docs/images/deck-images.jpg)

### Editions, language and condition
- Change edition, artwork, foil, language and condition of any card at any time, also for the cards in your decks
- Own 3 copies in different languages? Change just 1 of them

![Changing language and condition of 1 of 3 copies](docs/images/edit-copy.jpg)

### And also
- Undo, redo and duplicate decks
- Import decks as TXT from ManaBox or Moxfield, or paste a decklist, and copy them back to Moxfield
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

Die Idee: Welche Decks kann ich mit meinen eigenen Karten bauen, ohne vorher etliche Karten auf Cardmarket zu kaufen? „Brew“ nennt man in der Magic-Szene das Basteln eigener Decks, der „Binder“ ist der Sammelordner. Also: Decks brauen direkt aus deinem Ordner.

- **Passt in deine Decks:** eine Karte anklicken und sofort sehen, in welche deiner Commander-Decks sie passt und welche Karte dafür raus könnte
- **Deckbauer:** zeigt, was du mit deinen Karten bauen kannst; Commander und Spielstärke wählen und ein Deck automatisch aus der eigenen Sammlung bauen lassen, dazu Decks für Standard, Pioneer, Modern, Legacy, Vintage, Pauper und Premodern
- **Sammlung:** alle Karten mit Bild, Preis, Edition, Artwork, Foil, Sprache und Zustand; suchen, filtern und nach Kartentyp gruppieren
- **Scryfall und Cardmarket:** Kartendaten und Bilder von Scryfall, Cardmarket-Preise, die sich täglich aktualisieren, fehlende Karten als Cardmarket-Wunschliste
- **Import und Export:** für ManaBox und Moxfield, mit Abgleich vor dem Import, damit nichts doppelt gezählt wird
- **Vorschläge:** Karten, die dir noch fehlen, mit Preis und der Karte, die sie ersetzen
- **Testspiel und Forge:** Decks durchspielen wie bei Moxfield, mit Mulligan und Tokens, oder mit einem Klick in Forge gegen den Computer spielen, auch Commander mit bis zu 5 Gegnern
- **Exemplare ändern:** Edition, Foil, Sprache und Zustand jederzeit ändern, auch nur 1 von 3 Exemplaren
- **Drucken:** Decks, Tokens und einzelne Karten als Proxies in Originalgröße, am Drucker oder als PDF; jedes Deck zeigt die Tokens, die du brauchst
- **Wert:** Verlauf deiner Sammlung und welche Karten teurer oder billiger geworden sind
- **Analyse:** Legalität, Manakurve, Manaquellen, Ramp, Removal und ein Goldfish-Test mit 2.000 simulierten Spielen
- **Combos:** findet Combos in deinen Decks, auch in importierten
- **Updates:** lädt die App selbst im Hintergrund

**So geht es los:** [ZIP herunterladen](https://github.com/maschutv/brewbinder/releases/latest), vollständig entpacken (nicht nach „C:\Programme“) und `Brewbinder.exe` starten. Die App ist nicht signiert. Zeigt Windows eine Warnung, auf „Weitere Informationen“ und „Trotzdem ausführen“ klicken. Beim ersten Start werden rund 65 MB Kartendaten geladen.

Sammlung und Decks bleiben auf deinem PC im Ordner `Daten`. Für die Combo-Suche schickt die App Kartennamen an Commander Spellbook. Fehler bitte als [Issue](https://github.com/maschutv/brewbinder/issues) melden.

---

Card data and images: [Scryfall](https://scryfall.com). Prices: [Cardmarket](https://www.cardmarket.com) via Scryfall. Deck data: [EDHREC](https://edhrec.com), MTGO and [Commander Spellbook](https://commanderspellbook.com). Playing against the computer: [Forge](https://github.com/Card-Forge/forge). Brewbinder is not affiliated with any of them. The screenshots show a demo collection. Notes for developers (German): [ENTWICKLUNG.md](ENTWICKLUNG.md)

Brewbinder is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
