// „Sicherungen“: die Sicherungsdateien ansehen und wieder einspielen.

import { tr, GEBIET } from './sprache.js';
import { mtg, h, dialog, bestaetige, versuche, mehrzahl } from './basis.js';

const zeitpunkt = (iso) => new Date(iso).toLocaleString(GEBIET, { dateStyle: 'long', timeStyle: 'short' });
const inhalt = (s) => `${mehrzahl(s.karten, tr('Karte'), tr('Karten'))} · ${mehrzahl(s.decks, 'Deck', 'Decks')}`;

export async function zeigeSicherungen() {
  const liste = await mtg.sicherungen('liste');
  const frage = (text) => bestaetige(tr('Sicherung wiederherstellen'), text, tr('Wiederherstellen'), 'haupt');
  // Danach lädt das Programm die Oberfläche mit dem alten Stand neu.
  const stelleWiederHer = async (s) => {
    if (await frage(tr`Sammlung und Decks sind danach wieder auf dem Stand vom ${zeitpunkt(s.zeit)} (${inhalt(s)}). Dein jetziger Stand wird vorher gesichert, du kannst also wieder zurück.`)) await versuche(() => mtg.sicherungen('wiederherstellen', s.name));
  };
  const ausDatei = async () => {
    if (await frage(tr('Wähle gleich die Sicherungsdatei aus. Sammlung und Decks werden durch ihren Inhalt ersetzt. Dein jetziger Stand wird vorher gesichert, du kannst also wieder zurück.'))) await versuche(() => mtg.sicherungen('ausDatei'));
  };
  dialog(tr('Sicherungen'), h('div', { class: 'inhalt' },
    h('p', {}, tr('Beim Schließen speichert Brewbinder deine Sammlung und deine Decks in eine Sicherungsdatei, wenn sich etwas geändert hat. Die letzten 15 bleiben erhalten.')),
    liste.length
      ? h('ul', { class: 'sicherungen' }, liste.map((s, i) => h('li', {}, h('span', {}, h('strong', {}, zeitpunkt(s.zeit)), h('small', {}, inhalt(s), i === 0 && ` · ${tr('neueste')}`)), h('button', { onclick: () => stelleWiederHer(s) }, tr('Wiederherstellen')))))
      : h('p', { class: 'leise' }, tr('Noch keine Sicherung da. Die erste entsteht, wenn du Brewbinder schließt.')),
    h('div', { class: 'knoepfe' }, h('button', { onclick: () => versuche(() => mtg.sicherungen('ordner')) }, tr('Ordner öffnen')), h('button', { onclick: ausDatei }, tr('Aus einer Datei wiederherstellen …'))),
    h('small', {}, tr('Kopiere ab und zu die neueste Datei auf einen USB-Stick oder in eine Cloud. Dann hast du deine Karten auch, wenn der PC kaputtgeht.'))));
}
