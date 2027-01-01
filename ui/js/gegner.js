// Ansicht „Gegen den Computer spielen“: Decks, Gegner und Stärke wählen. Das Spiel selbst legt das Programm über das Fenster.

import { tr } from './sprache.js';
import { mtg, h, setze, bildAdresse, farbpunkte, auswahl, dialog, melde, versuche, warteAnzeige } from './basis.js';
import { zustand } from './zustand.js';
import { kopfleiste } from './kopfleiste.js';

const MERKE = 'computergegner';
const zufall = (liste) => liste[Math.floor(Math.random() * liste.length)];
const schluessel = (d) => d.id ?? d.name;
const titel = (d) => d.kurz ?? d.name;
const unterzeile = (d) => d.chef.join(' + ') || d.jahr;

let offene = null; // die gerade gezeigte Ansicht: { spielEnde }

export async function zeigeGegner(ziel, wunsch = null) {
  setze(ziel, h('div', { class: 'leer' }, warteAnzeige(tr('Die Decks werden geholt …'))));
  const alles = await versuche(() => mtg.gegner('decks'));
  if (!alles || zustand.ansicht !== 'gegner') return;
  const gemerkt = JSON.parse(localStorage.getItem(MERKE) ?? '{}');
  let stufe = gemerkt.stufe ?? 'Default';
  let art = ['commander', 'klassisch'].find((a) => alles[a].eigene.some((d) => d.id === wunsch));
  if (wunsch && !art) melde(alles.gesperrt[wunsch] ?? tr('Dieses Deck gibt es nicht mehr.'), 'fehler');
  const spielbar = ['commander', 'klassisch'].filter((a) => alles[a].eigene.length);
  art ??= spielbar.includes(gemerkt.art) ? gemerkt.art : spielbar[0];
  const kopf = (...rechts) => kopfleiste(ziel, h('header', { class: 'seitenkopf' }, h('div', {}, h('h1', {}, tr('Gegen den Computer spielen'))), h('div', { class: 'knoepfe' }, rechts)));
  if (!art) {
    setze(ziel, kopf(), h('div', { class: 'leer' }, h('p', {}, tr('Dafür brauchst du ein fertiges Deck mit mindestens 40 Karten, bei Commander-Formaten mit Commander.')), h('button', { class: 'haupt', onclick: () => zustand.gehe('decks') }, tr('Zu den Decks'))));
    return;
  }

  let plaetze = []; // zuerst der Spieler, dann die Gegner
  let laeuft = false;
  const tisch = h('div', { class: 'spieltisch' });
  const hinweis = h('p', { class: 'warn', hidden: true });
  const meldung = h('p', { class: 'leise', role: 'status' });
  const los = h('button', { class: 'haupt gross', onclick: starte }, tr('Spiel starten'));
  const zahlWahl = h('span');

  const wahl = () => ({ art, stufe, plaetze: plaetze.map((d) => (d.id ? { id: d.id } : { name: d.name })) });
  /** Lost ein Deck aus, das gerade nicht am Tisch liegt: für dich eines deiner Decks, für Gegner ein fertiges. */
  function lose(i) {
    const alle = i ? alles[art].fertige.filter((d) => d.bild) : alles[art].eigene;
    const frei = alle.filter((d) => !plaetze.includes(d));
    if (frei.length) plaetze[i] = zufall(frei);
  }
  /** Der Tisch vom letzten Mal, soweit es die Decks noch gibt */
  function decke(anzahl) {
    const alte = gemerkt.art === art ? (gemerkt.plaetze ?? []).map((x, i) => [...alles[art].eigene, ...(i ? alles[art].fertige : [])].find((d) => schluessel(d) === x)) : [];
    plaetze = [alles[art].eigene.find((d) => d.id === wunsch) ?? alte[0] ?? alles[art].eigene[0]];
    for (let i = 1; i < anzahl; i++) {
      if (alte[i]) plaetze[i] = alte[i];
      else lose(i);
    }
  }

  let uhr = null;
  function geaendert(fokus = null) {
    Object.assign(gemerkt, { art, stufe, plaetze: plaetze.map(schluessel) });
    localStorage.setItem(MERKE, JSON.stringify(gemerkt));
    zeichne(fokus);
    clearTimeout(uhr);
    uhr = setTimeout(bereiteVor, 400);
  }
  async function bereiteVor() {
    if (!tisch.isConnected || laeuft) return;
    const deck = plaetze[0];
    try {
      const { unbekannt } = await mtg.gegner('vorbereiten', wahl());
      if (deck !== plaetze[0]) return;
      hinweis.hidden = !unbekannt.length;
      hinweis.textContent = unbekannt.length ? tr`Diese Karten kennt das Spiel noch nicht, sie fehlen dann im Deck: ${unbekannt.join(', ')}` : '';
    } catch {
      // Was wirklich nicht geht, meldet der Spielstart.
    }
  }

  function platz(d, i) {
    return h('section', { class: 'platz' },
      d.bild && h('img', { src: bildAdresse(d.bild, 'art'), alt: '' }),
      h('div', { class: 'text' },
        h('span', { class: 'wer' }, i ? (plaetze.length > 2 ? tr`Gegner ${i}` : tr('Gegner')) : tr('Dein Deck')),
        h('h2', {}, titel(d)),
        h('p', {}, unterzeile(d), ' ', farbpunkte(d.ident)),
        h('div', { class: 'knoepfe' },
          h('button', { onclick: () => waehle(i) }, tr('Anderes Deck')),
          h('button', { class: 'auslosen', title: i ? tr('Ein fertiges Deck auslosen') : tr('Eines deiner Decks auslosen'), onclick: () => { lose(i); geaendert(i); } }, tr('Zufall')))));
  }
  function zeichne(fokus) {
    tisch.dataset.gegner = plaetze.length - 1;
    setze(tisch, ...plaetze.map(platz));
    setze(zahlWahl, auswahl([1, 2, 3].map((n) => [String(n), n === 1 ? tr('1 Gegner') : tr`${n} Gegner`]), String(plaetze.length - 1), (n) => {
      plaetze = plaetze.slice(0, Number(n) + 1);
      while (plaetze.length <= Number(n)) lose(plaetze.length);
      geaendert();
    }, tr('Anzahl der Gegner')));
    if (fokus !== null) tisch.children[fokus].querySelector('.auslosen').focus(); // gleich noch einmal auslosen können
  }

  function waehle(i) {
    const liste = h('div', { class: 'deckwahl' });
    const suche = h('input', { type: 'search', placeholder: tr('Deck oder Commander suchen'), 'aria-label': tr('Deck oder Commander suchen'), oninput: fuelle });
    const d = dialog(i ? tr('Deck für den Gegner') : tr('Dein Deck'), h('div', { class: 'inhalt' }, suche, liste), { breit: true });
    const gruppe = (ueberschrift, decks) => {
      const s = suche.value.trim().toLowerCase();
      const da = decks.filter((x) => `${x.name} ${x.chef.join(' ')}`.toLowerCase().includes(s));
      return da.length > 0 && [h('h3', {}, ueberschrift), h('div', { class: 'gitter' }, da.map((x) => h('button', { onclick: () => {
        plaetze[i] = x;
        d.zu();
        geaendert();
      } }, h('span', { class: 'kunst' }, x.bild && h('img', { src: bildAdresse(x.bild, 'art'), alt: '', loading: 'lazy' })), h('strong', {}, titel(x)), h('small', {}, [x.chef.join(' + '), x.jahr].filter(Boolean).join(' · ')))))];
    };
    function fuelle() {
      const teile = [i && gruppe(tr('Fertige Decks'), alles[art].fertige), gruppe(tr('Deine Decks'), alles[art].eigene)].filter(Boolean);
      setze(liste, ...(teile.length ? teile.flat() : [h('p', { class: 'leise' }, tr('Kein Deck passt zu deiner Suche.'))]));
    }
    fuelle();
    suche.focus();
  }

  function zeigeLauf(text) {
    laeuft = Boolean(text);
    los.disabled = laeuft;
    tisch.inert = laeuft;
    meldung.textContent = text ?? '';
  }
  async function starte() {
    zeigeLauf(tr('Die Karten werden gemischt …'));
    if (!(await versuche(() => mtg.gegner('starten', wahl())))) zeigeLauf(null);
  }

  offene = { spielEnde(fehler) {
    zeigeLauf(null);
    if (fehler) melde(fehler, 'fehler');
    mtg.gegner('bereit').catch(() => {}); // Für das nächste Spiel
  } };
  decke(Math.min(4, Math.max(2, gemerkt.art === art ? gemerkt.plaetze?.length ?? 2 : 2)));
  setze(ziel,
    kopf(
      spielbar.length > 1 && auswahl([['commander', 'Commander'], ['klassisch', tr('Ohne Commander')]], art, (a) => {
        art = a;
        wunsch = null;
        decke(plaetze.length);
        geaendert();
      }, tr('Spielart')),
      zahlWahl,
      auswahl([['Cautious', tr('Vorsichtig')], ['Default', tr('Normal')], ['Hard', tr('Schwer')], ['Hardest', tr('Sehr schwer')]], stufe, (s) => {
        stufe = s;
        geaendert();
      }, tr('Stärke des Computers'))),
    tisch, hinweis,
    h('footer', { class: 'spielstart' }, meldung, h('button', { title: tr('Lost dein Deck und alle Gegner neu aus'), onclick: () => { plaetze.forEach((_d, i) => lose(i)); geaendert(); } }, tr('Alle Decks auslosen')), los));
  geaendert();
  mtg.gegner('bereit').catch(() => {}); // Startet den Spielkern schon jetzt; ein Fehler zeigt sich beim Spielstart.
}

mtg.beiGegner((stand) => {
  if (stand.ende && zustand.ansicht === 'gegner') offene?.spielEnde(stand.fehler);
});
