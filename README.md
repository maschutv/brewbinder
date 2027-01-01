<p align="center"><img src="ui/symbol.png" width="120" alt="Brewbinder icon"></p>
<h1 align="center">Brewbinder</h1>
<p align="center"><b>Build strong Magic: The Gathering decks from the cards you already own.</b><br>Free Windows app in English and German.</p>
<p align="center"><a href="https://github.com/maschutv/brewbinder/releases/latest"><b>⬇ Download the latest version</b></a> · <a href="https://github.com/maschutv/brewbinder/issues">Report a bug</a> · <a href="#deutsch">Deutsch</a></p>

https://github.com/user-attachments/assets/4f40c15f-704c-49d9-b885-5f3f798f0cb1

![Collection grouped by card type](docs/images/collection.jpg)

## What is Brewbinder?

You own thousands of cards, but which decks are in there? I kept asking myself that, without wanting to buy a pile of cards on Cardmarket first. That's how Brewbinder started: **brew** is what Magic players call building their own decks, and the **binder** is where your cards live. So: brew decks straight from your binder.

Brewbinder shows your whole collection with pictures and prices, and builds playable decks from it. It starts with your cards, compares them with real decks, and tells you which missing cards would help the most. Scan your cards with your phone, test the deck right away, play it against the computer, or show it on stream without giving away your hand.

## Features

### Scan cards with your phone
- Scan the QR code on your PC with your phone, hold one card after another in front of the camera, and they show up in a list on your PC. No app to install, works on iPhone and Android
- Recognizes the card and its printing, and with "Auto" also whether it's English or German. If several printings look the same, the app asks you
- See the price of every card, set foil or the language on your phone, and add everything to your collection with one click
- The recognition runs on your own PC, and the camera pictures never leave your home network

![Scanned cards on the PC and the camera on the phone](docs/images/scan.jpg)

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

### Play against the computer
- Play any of your decks against 1 to 3 computer opponents, right inside the app. There's nothing else to install
- The game knows the rules and enforces them: stack, combat, triggers, commander damage
- Works with Commander decks and with decks without a commander, from 40 cards
- Your opponents play one of 184 ready-made Commander decks or one of yours, in four strengths. Or let Brewbinder pick all decks at random
- Undo misclicks, even whole turns, and choose in which phases the game stops for you

![A game of Commander against the computer](docs/images/vs-computer.jpg)

![Picking your deck, the opponents and their strength](docs/images/vs-computer-setup.jpg)

### Playtest
- Playtest any deck like on Moxfield: opening hand and mulligan, tokens with real pictures, counters, life and a key for everything
- Point at a card to see it large, and choose yourself how large
- Play cards face down, and move your cards freely on the battlefield and in your hand

![Playtest with battlefield, hand and history](docs/images/playtest.jpg)

### Stream window
- Playing on Twitch or YouTube? Open a second window for your viewers. It shows the battlefield, life and history live, but your hand only as card backs
- Only cards everyone may see pop up large. Your hand, your library and face-down cards stay secret, in the history too
- Your main window becomes invisible in recordings, so nothing slips through by accident
- In OBS, add a window capture and pick "Brewbinder Stream"

![Your own window next to what your viewers see](docs/images/stream.jpg)

### Print proxies and tokens
- Print a whole deck, only the missing cards, its tokens or single cards in original size (63 × 88 mm), nine per sheet on A4 or US Letter, or save a PDF. For trying things out at home, not for official tournaments
- Every deck lists the tokens you need and the cards that make them

![Printing a deck in original size](docs/images/print.jpg)

### Analysis
- Format legality, mana curve, mana sources by color, ramp, card advantage, removal and more
- Goldfish test with 2,000 simulated games

![Deck with mana curve and roles](docs/images/deck.jpg)

### Combos
- Finds the combos in your decks, including decks you import, and shows the cards with pictures and steps
- In German, the steps are translated too

![Combos in a deck with their steps](docs/images/combos.jpg)

### Your favorite artwork
- View your decks as a list or as images
- Give any card in a deck the artwork you like best, even if you don't own that printing. Your collection stays as it is

![Changing the artwork of a card in a deck](docs/images/change-artwork.jpg)

![A deck as images](docs/images/deck-images.jpg)

### Editions, language and condition
- Change edition, artwork, foil, language and condition of any card at any time, also for the cards in your decks
- Own 3 copies in different languages? Change just 1 of them

![Changing language and condition of 1 of 3 copies](docs/images/edit-copy.jpg)

### Backups
- When you close the app, it saves your collection and decks to a backup file, and keeps the last 15
- Restore any of them with one click, or from a file, for example on a new PC

### English or German
- Switch the language at the bottom left. In German, card names, card types and rules text are German too, and so are the card images if your printing exists in German

![Brewbinder in German](docs/images/german.jpg)

### And also
- Undo, redo and duplicate decks
- Import decks as TXT from ManaBox or Moxfield, or paste a decklist, and copy them back to Moxfield
- Automatic updates: new versions are downloaded in the background

## Installation

Brewbinder runs on Windows.

1. [Download the ZIP](https://github.com/maschutv/brewbinder/releases/latest) and extract it completely, for example to "Documents". Don't use "C:\Program Files".
2. Start `Brewbinder.exe`. The app is not signed, so Windows may show "Windows protected your PC". Choose "More info", then "Run anyway".
3. On first start, the app downloads the card data (about 65 MB).

You need about 1 GB of free disk space. Playing against the computer uses around 1.5 GB of memory.

Brewbinder is a test version. If something goes wrong, please [open an issue](https://github.com/maschutv/brewbinder/issues). You can copy a bug report under "About / Report a bug".

## Your data

Your collection and decks stay on your PC, in the `Daten` folder next to the app. There is no account. The phone scan only works within your home network. To find combos, the app sends card names to Commander Spellbook. Otherwise it only downloads card data, prices, images, decklists and updates. The computer opponent runs entirely on your PC.

---

## Deutsch

**Bau starke Magic-Decks aus den Karten, die du schon besitzt.** Brewbinder ist kostenlos, läuft unter Windows und lässt sich unten links auf Deutsch umstellen.

### Was ist Brewbinder?

Du hast Tausende Karten, aber welche Decks stecken da drin? Das wollte ich wissen, ohne vorher etliche Karten auf Cardmarket zu kaufen. „Brew“ nennt man in der Magic-Szene das Basteln eigener Decks, der „Binder“ ist der Sammelordner. Also: Decks brauen direkt aus deinem Ordner.

Brewbinder zeigt deine ganze Sammlung mit Bildern und Preisen und baut daraus spielbare Decks. Du kannst deine Karten mit dem Handy einscannen, das Deck sofort testen, gegen den Computer spielen oder es im Stream zeigen, ohne deine Hand zu verraten.

### Karten mit dem Handy scannen
- QR-Code am PC mit dem Handy abscannen, eine Karte nach der anderen vor die Kamera halten, und sie stehen am PC in der Liste. Ohne extra App, mit iPhone und Android
- Erkennt die Karte und ihre Ausgabe, mit „Auto“ auch, ob sie deutsch oder englisch ist. Sehen mehrere Ausgaben gleich aus, fragt die App nach
- Preis jeder Karte sehen, Foil und Sprache direkt am Handy einstellen und alles mit einem Klick in die Sammlung übernehmen
- Erkannt wird auf deinem eigenen PC, die Kamerabilder verlassen dein Heimnetz nicht

![Gescannte Karten am PC und die Kamera am Handy](docs/images/scan.jpg)

### Passt in deine Decks
- Eine Karte anklicken und sofort sehen, in welche deiner Commander-Decks sie passt, noch bevor du sie zur Sammlung hinzufügst
- Zeigt, wie viele Spieler sie mit diesem Commander spielen und welche Karte dafür raus könnte
- Oder andersherum: eine Karte aussuchen und ein Deck um sie herum bauen lassen

![Beim Anklicken siehst du, in welche Decks die Karte passt](docs/images/fits-your-decks.jpg)

### Alles auf Deutsch
- Kartennamen, Kartentypen und Regeltexte sind deutsch, auch im Spiel gegen den Computer. Gibt es deine Ausgabe auf Deutsch, siehst du auch das deutsche Kartenbild
- Karten und Tokens, die es nie auf Deutsch gab, bleiben englisch

![Brewbinder auf Deutsch](docs/images/german.jpg)

### Sammlung
- Alle Karten mit Bild, Preis, Edition, Artwork, Foil, Sprache und Zustand, zum Suchen, Filtern und Gruppieren nach Kartentyp
- Kartendaten und Bilder von Scryfall, dazu Cardmarket-Preise, die sich täglich aktualisieren
- Import und Export für ManaBox und Moxfield, mit Abgleich vorher, damit nichts doppelt gezählt wird
- Wert deiner Sammlung im Verlauf und welche Karten teurer oder billiger geworden sind
- Edition, Foil, Sprache und Zustand jederzeit ändern, auch nur bei 1 von 3 Exemplaren

### Deckbauer
- Zeigt, was du mit deinen Karten bauen kannst: deine Commander, sortiert danach, wie viel vom üblichen Deck du schon hast
- Commander und Spielstärke wählen und ein Deck mit 100 Karten aus der eigenen Sammlung bauen lassen
- Dazu Decks für Standard, Pioneer, Modern, Legacy, Vintage, Pauper und Premodern
- Schlägt fehlende Karten vor, mit Preis und der Karte, die sie ersetzen, auf Wunsch als Cardmarket-Wunschliste

### Gegen den Computer spielen
- Spiel jedes deiner Decks gegen 1 bis 3 Computergegner, direkt in der App. Du musst nichts weiter installieren
- Das Spiel kennt die Regeln und achtet darauf: Stapel, Kampf, ausgelöste Fähigkeiten, Commander-Schaden
- Geht mit Commander-Decks und mit Decks ohne Commander, ab 40 Karten
- Deine Gegner spielen eins von 184 fertigen Commander-Decks oder eins von deinen, in vier Stärken. Oder du lässt alle Decks auslosen
- Verklickt? Züge lassen sich zurücknehmen, auch ganze Runden. Und du bestimmst, in welchen Phasen das Spiel für dich anhält

![Eine Partie Commander gegen den Computer](docs/images/vs-computer-de.jpg)

### Testspiel
- Decks durchspielen wie bei Moxfield: Starthand und Mulligan, Tokens mit echten Bildern, Marken, Leben und eine Taste für alles
- Mit der Maus auf eine Karte zeigen und sie groß sehen, die Größe stellst du selbst ein
- Karten verdeckt ausspielen und alles frei auf dem Spielfeld und in der Hand verschieben

### Stream-Fenster
- Du spielst auf Twitch oder YouTube? Öffne ein zweites Fenster für deine Zuschauer. Es zeigt Spielfeld, Leben und Verlauf live, deine Handkarten aber nur von hinten
- Groß aufploppen können nur Karten, die jeder sehen darf. Hand, Bibliothek und verdeckte Karten bleiben geheim, auch im Verlauf
- Dein Hauptfenster wird in Aufnahmen unsichtbar, damit nichts aus Versehen im Stream landet
- In OBS eine Fensteraufnahme hinzufügen und „Brewbinder Stream“ wählen

![Links dein Fenster, rechts das, was deine Zuschauer sehen](docs/images/stream.jpg)

### Combos und Artwork
- Findet Combos in deinen Decks, auch in importierten, mit Bildern und Ablauf. Die Abläufe sind ins Deutsche übersetzt, das englische Original ist einen Klick entfernt
- Gib jeder Karte im Deck das Artwork, das dir am besten gefällt, auch wenn du diese Ausgabe nicht besitzt. Deine Sammlung bleibt, wie sie ist

![Artwork einer Karte im Deck ändern](docs/images/change-artwork.jpg)

### Drucken, Analyse und Sicherungen
- Decks, fehlende Karten, Tokens und einzelne Karten als Proxies in Originalgröße drucken oder als PDF speichern, zum Ausprobieren zu Hause
- Legalität, Manakurve, Manaquellen, Ramp, Removal und ein Goldfish-Test mit 2.000 simulierten Spielen
- Beim Schließen speichert die App Sammlung und Decks in eine Sicherungsdatei. Die letzten 15 bleiben erhalten und lassen sich mit einem Klick zurückholen
- Updates lädt die App selbst im Hintergrund

### So geht es los

1. [ZIP herunterladen](https://github.com/maschutv/brewbinder/releases/latest) und vollständig entpacken, zum Beispiel nach „Dokumente“, nicht nach „C:\Programme“.
2. `Brewbinder.exe` starten. Die App ist nicht signiert. Zeigt Windows eine Warnung, auf „Weitere Informationen“ und „Trotzdem ausführen“ klicken.
3. Beim ersten Start werden rund 65 MB Kartendaten geladen.

Du brauchst etwa 1 GB freien Speicherplatz. Beim Spielen gegen den Computer belegt die App rund 1,5 GB Arbeitsspeicher.

Sammlung und Decks bleiben auf deinem PC im Ordner `Daten`, ein Konto gibt es nicht. Der Handyscan funktioniert nur in deinem Heimnetz. Für die Combo-Suche schickt die App Kartennamen an Commander Spellbook. Fehler bitte als [Issue](https://github.com/maschutv/brewbinder/issues) melden.

---

Card data and images: [Scryfall](https://scryfall.com). Prices: [Cardmarket](https://www.cardmarket.com) via Scryfall. Deck data: [EDHREC](https://edhrec.com), MTGO and [Commander Spellbook](https://commanderspellbook.com). The computer opponent is a modified version of [Forge](https://github.com/Card-Forge/forge). Brewbinder is not affiliated with any of them. The screenshots show a demo collection. Notes for developers (German): [ENTWICKLUNG.md](ENTWICKLUNG.md)

## License

Brewbinder is free software under the [GNU General Public License, version 3](LICENSE). It comes without any warranty.

The game against the computer uses a modified version of [Forge](https://github.com/Card-Forge/forge) (GPL-3.0-or-later). [Complete source code of the version in Brewbinder, including all changes](https://github.com/maschutv/brewbinder/releases/tag/spielkern-21). The included Java is [Eclipse Temurin](https://adoptium.net) (GPLv2 with Classpath Exception).

Brewbinder is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
