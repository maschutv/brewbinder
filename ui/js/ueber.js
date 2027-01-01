// „Über / Fehler melden“: Version, Fehlerbericht für die Zwischenablage und der Hinweis zum Fanprojekt.

import { tr, SPRACHE } from './sprache.js';
import { mtg, h, setze, dialog, melde, versuche, fehlerliste, merkeFehler } from './basis.js';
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

const punkte = (liste) => liste.map((e) => [liste.length > 1 && h('h3', {}, `Version ${e.version}`), h('ul', { class: 'neues' }, e.punkte.map((t) => h('li', {}, t)))]);

/** art: 'einmal' = nach einem Update von selbst, 'update' = im geladenen Update, 'alles' = zum Nachlesen */
export async function zeigeNeues(art) {
  const liste = await mtg.neues(art);
  if (!liste.length) return;
  const d = dialog(liste.length > 1 ? tr('Was ist neu?') : tr`Neu in Version ${liste[0].version}`, h('div', { class: 'inhalt' }, art === 'einmal' && h('p', {}, tr('Brewbinder wurde aktualisiert. Das hat sich geändert:')), punkte(liste),
    h('div', { class: 'knoepfe' }, h('button', { class: 'haupt', onclick: () => d.zu() }, 'OK'))));
}

export async function zeigeUeber() {
  const programm = await mtg.programm();
  const kopiere = async () => {
    await mtg.kopieren(bericht(programm));
    melde(tr('Fehlerbericht kopiert. Du kannst ihn jetzt mit Strg+V einfügen.'), 'gut');
  };
  // Suchen, laden und installieren an einer Stelle. Der Stand kommt auch von der Suche im Hintergrund.
  const bereich = h('div', { class: 'updatebereich', role: 'status' });
  const neuesImUpdate = () => {
    const platz = h('div', { class: 'neuesplatz' });
    versuche(async () => {
      const liste = await mtg.neues('update');
      if (liste.length) setze(platz, h('p', { class: 'leise' }, tr('Das ist neu:')), punkte(liste));
    });
    return platz;
  };
  const zeichne = (stand, text = null) => setze(bereich, ...({
    laedt: () => [h('span', {}, tr`Update ${stand.version} wird geladen: ${stand.prozent} %`), h('progress', { max: 100, value: stand.prozent })],
    bereit: () => [h('strong', {}, tr`Version ${stand.version} ist bereit.`), h('button', { class: 'haupt', onclick: () => versuche(mtg.updateNeustart) }, tr('Installieren und neu starten')), neuesImUpdate()],
  }[stand.art] ?? (() => [h('button', { onclick: suche }, tr('Nach Updates suchen')), text && h('span', { class: 'gut' }, text)]))());
  const suche = async () => {
    setze(bereich, h('button', { disabled: true }, tr('Suche nach Updates …')));
    const stand = await versuche(mtg.updateSuchen);
    zeichne(stand || { art: 'aktuell' }, stand && tr('Du hast die neueste Version.'));
  };
  const beiStand = (e) => zeichne(e.detail);
  zeichne((await versuche(mtg.updateStand)) || { art: 'aktuell' });
  document.addEventListener('update-stand', beiStand);
  dialog('Brewbinder', h('div', { class: 'inhalt ueber' },
    h('p', {}, tr`Testversion ${programm.version}`, ' · ', h('button', { class: 'link', onclick: () => versuche(() => zeigeNeues('alles')) }, tr('Was ist neu?'))),
    bereich,
    h('small', {}, tr('Updates lädt die App von selbst im Hintergrund und spielt sie beim Neustart ein. Deine Sammlung und deine Decks bleiben erhalten.')),
    h('h3', {}, tr('Fehler gefunden?')),
    h('p', {}, tr('Kopiere den Fehlerbericht und füge ihn auf GitHub ein oder schick ihn der Person, von der du die App hast. Schreib dazu, was du gemacht hast und was passiert ist. Ein Bildschirmfoto hilft.')),
    h('button', { class: 'haupt', onclick: () => versuche(kopiere) }, tr('Fehlerbericht kopieren')),
    h('button', { onclick: () => versuche(() => mtg.link('https://github.com/maschutv/brewbinder/issues/new')) }, tr('Fehler auf GitHub melden')),
    h('small', {}, tr('Der Bericht enthält Programm- und Windows-Version, Anzahl der Karten und die letzten Fehlermeldungen. Deine Sammlung und deine Decks sind nicht enthalten.')),
    h('h3', {}, tr('Rechtliches')),
    h('p', {}, 'Brewbinder is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.'),
    h('small', {}, tr('Kartendaten und Bilder: Scryfall. Deckdaten: EDHREC, MTGO und Commander Spellbook. Der Computergegner ist eine angepasste Fassung von Forge (Lizenz GPL-3.0). Brewbinder gehört zu keinem dieser Anbieter.'))), { beimSchliessen: () => document.removeEventListener('update-stand', beiStand) });
}
