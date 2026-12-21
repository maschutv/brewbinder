// Decks an Forge übergeben und Forge starten. Forge ist ein eigenes, kostenloses Programm; Brewbinder schreibt nur Deckdateien dorthin.

import { tr } from './sprache.js';
import { mtg, h, setze, dialog, melde, versuche, mehrzahl } from './basis.js';
import { zustand } from './zustand.js';

const FORGE_SEITE = 'https://github.com/Card-Forge/forge/releases/latest';

const ORDNERNAME = { commander: 'Commander', brawl: 'Brawl', oathbreaker: 'Oathbreaker', tiny_leaders: 'Tiny Leaders', constructed: tr('Konstruiert') };

/** Liefert den Stand von Forge. Fehlt es, erklärt ein Dialog, wie man es bekommt; deck: dieses Deck kann man stattdessen im Testspiel öffnen. */
async function forgeStand(deck = null) {
  const stand = await versuche(() => mtg.forge('stand'));
  if (stand !== undefined && stand !== null) return stand;
  if (stand === undefined) return null;
  return new Promise((fertig) => {
    let ergebnis = null;
    const hinweis = h('p', { class: 'warn', hidden: true });
    const gefunden = (s) => {
      ergebnis = s;
      d.zu();
      melde(tr`Forge ${s.version ?? ''} gefunden.`, 'gut');
    };
    const sucheErneut = async () => {
      const s = await versuche(() => mtg.forge('stand'));
      if (s) return gefunden(s);
      setze(hinweis, tr('Forge ist noch nicht zu finden. Liegt es woanders, klicke auf „Ich habe Forge schon“ und zeige den Ordner.'));
      hinweis.hidden = false;
    };
    const d = dialog(tr('Forge nicht gefunden'), h('div', { class: 'inhalt forgehilfe' },
      h('p', {}, tr('Forge ist ein kostenloses Programm, in dem du deine Decks gegen Computergegner spielst, auch Commander mit mehreren Gegnern, Quest und Adventure. Brewbinder legt deine Decks dort ab und startet es.')),
      h('ol', {},
        h('li', {}, tr('Lade Forge kostenlos herunter. Auf der Seite steht ganz oben die neueste Version.')),
        h('li', {}, tr('Entpacke es auf den Desktop oder lass es im Download-Ordner. Dort findet Brewbinder es von selbst.')),
        h('li', {}, tr('Klicke dann hier auf „Erneut suchen“.'))),
      h('div', { class: 'knoepfe' },
        h('button', { class: 'haupt', onclick: () => versuche(() => mtg.link(FORGE_SEITE)) }, tr('Forge herunterladen')),
        h('button', { onclick: sucheErneut }, tr('Erneut suchen')),
        h('button', { class: 'leise', onclick: async () => {
          const s = await versuche(() => mtg.forge('waehlen'));
          if (s) gefunden(s);
        } }, tr('Ich habe Forge schon'))),
      hinweis,
      h('p', { class: 'leise' }, tr('Forge braucht Java. Startet es nach dem Entpacken nicht, steht auf der Forge-Seite, was fehlt.')),
      h('p', { class: 'leise' }, deck ? tr('Nur kurz ausprobieren? Dafür brauchst du Forge nicht:') : tr('Nur kurz ausprobieren? Dafür brauchst du Forge nicht: Jedes Deck hat den Knopf „Testspiel“.'),
        deck && [' ', h('button', { class: 'link', onclick: () => {
          d.zu();
          zustand.gehe('spiel', deck);
        } }, tr('Testspiel öffnen'))])), { beimSchliessen: () => fertig(ergebnis) });
  });
}

function zeigeErgebnis({ decks, lief, gestartet }) {
  const unbekannt = [...new Set(decks.flatMap((d) => d.unbekannt))];
  const ein = decks.length === 1 ? decks[0] : null;
  dialog(tr('An Forge übergeben'), h('div', { class: 'inhalt' },
    h('p', {}, ein ? tr`„${ein.name}“ liegt jetzt in Forge unter ${ORDNERNAME[ein.unterordner]}.` : tr`${mehrzahl(decks.length, 'Deck', 'Decks')} liegen jetzt in Forge.`),
    gestartet && h('p', {}, tr('Forge startet gerade, das dauert einen Moment. Wähle dort zum Beispiel Commander oder Konstruiert und dann dein Deck.')),
    lief && h('p', { class: 'warn' }, tr('Forge läuft schon. Schließe es und starte es neu, damit es das Deck sieht.')),
    unbekannt.length > 0 && [h('p', { class: 'warn' }, tr`Diese ${mehrzahl(unbekannt.length, tr('Karte kennt'), tr('Karten kennt'))} deine Forge-Version noch nicht, Forge lässt sie weg:`), h('p', { class: 'leise' }, unbekannt.join(' · '))]));
}

/** Legt Decks in Forges Deckordner; starten: danach Forge öffnen. ids = null: alle Decks */
export async function inForge(ids, starten = true) {
  if (!(await forgeStand(ids?.length === 1 ? ids[0] : null))) return;
  const ergebnis = await versuche(() => mtg.forge('decks', ids, starten));
  if (ergebnis) zeigeErgebnis(ergebnis);
}

/** Übersicht: Forge oder den Adventure-Modus starten, alle Decks übergeben, Ordner ändern. */
export async function forgeDialog() {
  const stand = await forgeStand();
  if (!stand) return;
  const starte = async (art) => {
    if (await versuche(() => mtg.forge('starten', art))) {
      d.zu();
      melde(tr('Forge startet, das dauert einen Moment.'), 'gut');
    }
  };
  const d = dialog('Forge', h('div', { class: 'inhalt' },
    h('p', {}, tr`Forge ${stand.version ?? ''} in ${stand.ordner}`),
    h('p', { class: 'leise' }, tr('In Forge spielst du gegen Computergegner, die alle Regeln kennen: Konstruiert und Commander mit bis zu fünf Gegnern, dazu Quest, Adventure, Draft und Sealed.')),
    h('div', { class: 'knoepfe' },
      h('button', { class: 'haupt', onclick: () => starte('forge') }, tr('Forge starten')),
      stand.adventure && h('button', { onclick: () => starte('adventure') }, tr('Adventure starten')),
      h('button', { onclick: () => {
        d.zu();
        inForge(null, false);
      } }, tr('Alle Decks übergeben')),
      h('button', { class: 'leise', onclick: async () => {
        if (await versuche(() => mtg.forge('waehlen'))) {
          d.zu();
          forgeDialog();
        }
      } }, tr('Anderen Ordner wählen')))));
}
