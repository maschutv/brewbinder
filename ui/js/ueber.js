// „Über / Fehler melden“: Version, Fehlerbericht für die Zwischenablage und der Hinweis zum Fanprojekt.

import { tr, SPRACHE } from './sprache.js';
import { mtg, h, dialog, melde, versuche, fehlerliste, merkeFehler } from './basis.js';
import { zustand } from './zustand.js';

// Auch unerwartete Programmfehler sollen im Bericht stehen.
window.addEventListener('error', (e) => merkeFehler(`${e.message} (${e.filename}:${e.lineno})`));
window.addEventListener('unhandledrejection', (e) => merkeFehler(e.reason?.stack ?? String(e.reason)));

/** Benutzernamen stehen oft in Dateipfaden und gehören nicht in den Bericht. */
const ohneNamen = (text) => text.replace(/([\\/]Users[\\/])[^\\/\n]+/gi, '$1…');

// Der Bericht ist immer englisch beschriftet, damit er unabhängig von der Sprache gleich aussieht.
const bericht = ({ version, windows }) => ohneNamen([
  `Brewbinder ${version}`,
  `Windows: ${windows}`,
  `Language: ${SPRACHE}`,
  `Card data: ${zustand.status?.stand ?? '-'} (${zustand.status?.karten ?? 0})`,
  `Collection entries: ${zustand.status?.sammlung ?? 0}`,
  `View: ${document.querySelector('#leiste [aria-current]')?.dataset.ziel ?? '-'}`,
  'Last errors:',
  ...(fehlerliste.length ? fehlerliste : ['none']),
].join('\n'));

export async function zeigeUeber() {
  const programm = await mtg.programm();
  const kopiere = async () => {
    await mtg.kopieren(bericht(programm));
    melde(tr('Fehlerbericht kopiert. Du kannst ihn jetzt mit Strg+V einfügen.'), 'gut');
  };
  const suche = async (e) => {
    const knopf = e.currentTarget;
    knopf.disabled = true;
    const stand = await versuche(mtg.updateSuchen);
    knopf.disabled = false;
    if (stand) melde(stand.art === 'bereit' ? tr`Version ${stand.version} ist bereit. Unten links kannst du neu starten.` : tr('Du hast die neueste Version.'), 'gut');
  };
  dialog('Brewbinder', h('div', { class: 'inhalt ueber' },
    h('p', {}, tr`Testversion ${programm.version}`),
    h('button', { onclick: suche }, tr('Nach Updates suchen')),
    h('small', {}, tr('Updates lädt die App von selbst im Hintergrund und spielt sie beim Neustart ein. Deine Sammlung und deine Decks bleiben erhalten.')),
    h('h3', {}, tr('Fehler gefunden?')),
    h('p', {}, tr('Kopiere den Fehlerbericht und füge ihn auf GitHub ein oder schick ihn der Person, von der du die App hast. Schreib dazu, was du gemacht hast und was passiert ist. Ein Bildschirmfoto hilft.')),
    h('button', { class: 'haupt', onclick: () => versuche(kopiere) }, tr('Fehlerbericht kopieren')),
    h('button', { onclick: () => versuche(() => mtg.link('https://github.com/maschutv/brewbinder/issues/new')) }, tr('Fehler auf GitHub melden')),
    h('small', {}, tr('Der Bericht enthält Programm- und Windows-Version, Anzahl der Karten und die letzten Fehlermeldungen. Deine Sammlung und deine Decks sind nicht enthalten.')),
    h('h3', {}, tr('Rechtliches')),
    h('p', {}, 'Brewbinder is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.'),
    h('small', {}, tr('Kartendaten und Bilder: Scryfall. Deckdaten: EDHREC, MTGO und Commander Spellbook. Brewbinder gehört zu keinem dieser Anbieter.'))));
}
