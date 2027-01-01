// Ansicht „Sammlung“: alle eigenen Karten mit Bildern, Suche, Filtern und Sortierung.

import { tr, SPRACHE } from './sprache.js';
import { mtg, h, setze, zahl, euro, kartenbild, symbol, auswahl, dialog, melde, versuche, verzoegert, mehrzahl } from './basis.js';
import { zustand, SELTENHEIT, FOIL, GRUPPEN, gruppe, nameAus } from './zustand.js';
import { zeigeDetail } from './detail.js';
import { kopfleiste } from './kopfleiste.js';
import { oeffneHinzufuegen } from './hinzufuegen.js';
import { zeigeWirkung } from './passung.js';
import { zeigeWertverlauf } from './wert.js';
import { oeffneScannen } from './scannen.js';

const SEITE = 120; // So viele Kacheln kommen je Schritt dazu, während man nach unten scrollt.
const SCHUB = 300; // So viele Kacheln kommen je Bild dazu, wenn nach Kartentyp gruppiert ist.
const KEIN_FILTER = { text: '', genau: false, typ: '', seltenheit: '', set: '', format: '', foil: '', ort: '', kommandeur: false };
const filter = { ...KEIN_FILTER, farben: new Set(), ordnung: 'neu' };
const istGefiltert = () => filter.farben.size > 0 || Object.entries(KEIN_FILTER).some(([k, w]) => filter[k] !== w);
let nachTyp = false;
const SELTENER = ['genau', 'seltenheit', 'set', 'format', 'foil', 'ort', 'kommandeur']; // hinter „Mehr Filter“
let mehrOffen = localStorage.getItem('mehrfilter') === 'offen';

const ORDNUNG = {
  neu: [tr('Zuletzt hinzugefügt'), (a, b) => b.seit.localeCompare(a.seit)],
  name: ['Name', (a, b) => a.name.localeCompare(b.name)],
  preis: [tr('Preis, höchster zuerst'), (a, b) => (b.preis ?? -1) - (a.preis ?? -1)],
  mw: [tr('Manabetrag'), (a, b) => a.mw - b.mw || a.name.localeCompare(b.name)],
  beliebt: [tr('EDHREC-Rang'), (a, b) => (a.rang ?? 9e9) - (b.rang ?? 9e9)],
  anzahl: [tr('Anzahl'), (a, b) => b.anzahl - a.anzahl],
  set: ['Set', (a, b) => a.setName.localeCompare(b.setName) || a.nr.localeCompare(b.nr, 'de', { numeric: true })],
};
const TYPEN = [['', tr('Alle Kartentypen')], ...GRUPPEN];

const schlicht = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ß/g, 'ss');
/** Deutsche Typen und Regeltexte zählen nur am Wortanfang, sonst träfe „art“ jede „Karte“. */
const deutscheWoerter = (k) => (SPRACHE === 'de' && k.deutsch ? ` ${schlicht(k.deutsch.text).replace(/[^a-z0-9]+/g, ' ')}` : '');

function gefiltert() {
  const woerter = schlicht(filter.text).split(/\s+/).filter(Boolean);
  const bit = filter.format ? zustand.format(filter.format).bit : 0;
  return zustand.sammlung.filter((k) => {
    if (woerter.length) {
      k.such ??= schlicht(`${k.name} ${k.englisch} ${k.deutsch?.name ?? ''} ${k.typ} ${k.text} ${k.setName} ${k.deck?.name ?? ''}`);
      k.suchDeutsch ??= deutscheWoerter(k);
      if (!woerter.every((w) => k.such.includes(w) || k.suchDeutsch.includes(` ${w}`))) return false;
    }
    if (filter.farben.size) {
      const farben = k.typ.includes('Land') ? k.ident : k.farben;
      const passt = filter.farben.has('C') ? !farben : [...filter.farben].every((f) => farben.includes(f));
      if (!passt || (filter.genau && farben.length > filter.farben.size)) return false;
    }
    return (!filter.typ || k.typ.includes(filter.typ)) && (!filter.seltenheit || k.seltenheit === filter.seltenheit) && (!filter.set || k.set === filter.set)
      && (!bit || (k.legal | k.beschr) & bit) && (!filter.kommandeur || k.kommandeur)
      && (!filter.foil || (filter.foil === 'glanz') === (k.foil !== 'normal')) && (!filter.ort || (filter.ort === 'decks') === Boolean(k.deck));
  }).sort(ORDNUNG[filter.ordnung][1]);
}

function kachel(k) {
  return h('button', { class: `karte ${k.foil !== 'normal' ? 'foil' : ''}`, onclick: () => k.karte && zeigeDetail(k.karte, { uid: k.uid }), title: `${k.name}\n${k.setName}, ${nameAus(FOIL, k.foil)}` },
    h('span', { class: 'bild' }, kartenbild(k.druck, k.name), k.anzahl > 1 && h('span', { class: 'anzahl' }, `×${k.anzahl}`), k.foil !== 'normal' && h('span', { class: 'foilmarke' }, k.foil === 'foil' ? 'Foil' : 'Etched')),
    h('span', { class: 'unter' }, h('span', { class: 'name' }, k.name), h('span', { class: 'preis' }, k.preis === null ? '–' : euro(k.preis))),
    k.deck && h('small', { class: 'deckmarke' }, tr`im Deck ${k.deck.name}`));
}

export function zeigeSammlung(ziel) {
  const kopfzeile = h('p', { class: 'zusammen' });
  const mehrFilter = h('button', { onclick: () => {
    mehrOffen = !mehrOffen;
    localStorage.setItem('mehrfilter', mehrOffen ? 'offen' : 'zu');
    zeigeMehr();
  } });
  const weitere = h('div', { class: 'weitere' });
  /** Was zugeklappt trotzdem wirkt, steht als Zahl am Knopf. */
  const zeigeMehr = () => {
    const aktiv = SELTENER.filter((f) => filter[f] !== KEIN_FILTER[f]).length;
    weitere.hidden = !mehrOffen;
    mehrFilter.setAttribute('aria-expanded', String(mehrOffen));
    mehrFilter.classList.toggle('aktiv', aktiv > 0);
    setze(mehrFilter, aktiv ? tr`Mehr Filter (${aktiv})` : tr('Mehr Filter'), h('span', { class: 'mehrpfeil', 'aria-hidden': 'true' }, mehrOffen ? '▴' : '▾'));
  };
  const flaeche = h('div');
  const sprung = h('nav', { class: 'sprung', 'aria-label': tr('Kartentypen'), hidden: true });
  const ende = h('div', { class: 'ende' });
  const treffer = h('span', { class: 'treffer', role: 'status' });
  const zuruecksetzen = h('button', { onclick: () => {
    Object.assign(filter, KEIN_FILTER, { farben: new Set() });
    zeigeSammlung(ziel);
  } }, tr('Filter zurücksetzen'));
  let liste = [];
  let gezeigt = 0;
  let gitterFuer = null; // liefert das Gitter, in das eine Karte gehört

  const mehr = (anzahl = SEITE) => {
    for (const [gitter, karten] of Map.groupBy(liste.slice(gezeigt, gezeigt + anzahl), gitterFuer)) gitter.append(...karten.map(kachel));
    gezeigt = Math.min(liste.length, gezeigt + anzahl);
  };
  const beobachter = new IntersectionObserver((e) => e[0].isIntersecting && !nachTyp && gezeigt < liste.length && mehr(), { root: ziel, rootMargin: '900px' });
  beobachter.observe(ende);

  /** Ein Abschnitt je Kartentyp wie in der Deckliste, dazu eine Leiste zum Springen. Innerhalb gilt die gewählte Sortierung. */
  const zeichneGruppen = () => {
    const jeTyp = Map.groupBy(liste, gruppe);
    const abschnitte = [...GRUPPEN.map(([, t]) => t), tr('Weitere')].filter((t) => jeTyp.has(t)).map((titel) => {
      const gitter = h('div', { class: 'gitter' });
      const stueck = zahl(jeTyp.get(titel).reduce((s, k) => s + k.anzahl, 0));
      const el = h('section', { class: 'typgruppe' }, h('h2', {}, titel, h('span', {}, stueck)), gitter);
      return { titel, gitter, stueck, el };
    });
    const gitter = new Map(abschnitte.map((a) => [a.titel, a.gitter]));
    gitterFuer = (k) => gitter.get(gruppe(k));
    liste = abschnitte.flatMap((a) => jeTyp.get(a.titel));
    setze(flaeche, abschnitte.map((a) => a.el));
    setze(sprung, abschnitte.map((a) => h('button', { onclick: () => {
      mehr(liste.length); // Erst wenn alles darüber steht, stimmt die Position.
      ziel.style.setProperty('--sprung', `${sprung.offsetHeight}px`);
      a.el.scrollIntoView({ block: 'start' });
    } }, a.titel, h('span', {}, a.stueck))));
    sprung.hidden = false;
    // Den Rest in Schüben, damit die Ansicht auch bei großen Sammlungen sofort da ist.
    const stand = liste;
    const weiter = () => {
      if (stand !== liste || !flaeche.isConnected || gezeigt >= liste.length) return;
      mehr(SCHUB);
      requestAnimationFrame(weiter);
    };
    mehr();
    requestAnimationFrame(weiter);
  };
  const zeichne = () => {
    liste = gefiltert();
    gezeigt = 0;
    zuruecksetzen.hidden = !istGefiltert();
    zeigeMehr();
    if (nachTyp && liste.length) zeichneGruppen();
    else {
      const gitter = h('div', { class: 'gitter' });
      gitterFuer = () => gitter;
      sprung.hidden = true;
      setze(flaeche, gitter);
      mehr();
    }
    const stueck = liste.reduce((s, k) => s + k.anzahl, 0);
    const wert = liste.reduce((s, k) => s + (k.preis ?? 0) * k.anzahl, 0);
    treffer.hidden = !istGefiltert(); // Ohne Filter steht dasselbe schon oben.
    treffer.textContent = `${mehrzahl(stueck, tr('Karte'), tr('Karten'))}, ${euro(wert)}`;
    if (!liste.length) {
      setze(flaeche, h('div', { class: 'leer' }, h('p', {}, zustand.sammlung.length ? tr('Keine Karte passt zu diesen Filtern.') : tr('Deine Sammlung ist noch leer.')),
        zustand.sammlung.length
          ? h('button', { onclick: () => zuruecksetzen.click() }, tr('Filter zurücksetzen'))
          : h('button', { class: 'haupt', onclick: oeffneImport }, tr('Sammlung importieren'))));
    }
  };
  const neu = () => {
    ziel.scrollTop = 0;
    zeichne();
  };
  const summiere = () => {
    const s = zustand.sammlung;
    setze(kopfzeile, tr`${zahl(s.reduce((x, k) => x + k.anzahl, 0))} Karten · ${zahl(new Set(s.map((k) => k.karte)).size)} verschiedene · `,
      h('button', { class: 'link', title: tr('Wertverlauf und Preisänderungen ansehen'), disabled: !s.length, onclick: zeigeWertverlauf }, tr`Marktwert ${euro(s.reduce((x, k) => x + (k.preis ?? 0) * k.anzahl, 0))}`));
  };
  const filtere = (feld) => (w) => {
    filter[feld] = w;
    neu();
  };

  const sets = [...new Map(zustand.sammlung.map((k) => [k.set, k.setName]))].sort((a, b) => a[1].localeCompare(b[1]));
  const farbknopf = (f, name) => {
    const b = h('button', { class: 'farbe', 'aria-pressed': String(filter.farben.has(f)), title: name, onclick: () => {
      if (f === 'C') filter.farben = new Set(filter.farben.has('C') ? [] : ['C']);
      else {
        filter.farben.delete('C');
        filter.farben.has(f) ? filter.farben.delete(f) : filter.farben.add(f);
      }
      for (const x of b.parentElement.querySelectorAll('.farbe')) x.setAttribute('aria-pressed', String(filter.farben.has(x.dataset.f)));
      neu();
    }, daten: { f } }, symbol(f));
    return b;
  };
  const haken = (feld, text) => h('label', { class: 'haken' }, h('input', { type: 'checkbox', checked: filter[feld], onchange: (e) => filtere(feld)(e.target.checked) }), text);

  setze(weitere,
    haken('genau', tr('nur diese Farben')),
    auswahl([['', tr('Alle Seltenheiten')], ...Object.entries(SELTENHEIT)], filter.seltenheit, filtere('seltenheit'), tr('Seltenheit')),
    auswahl([['', tr('Alle Sets')], ...sets], filter.set, filtere('set'), 'Set'),
    auswahl([['', tr('Alle Formate')], ...zustand.status.formate.filter((f) => f.bit).map((f) => [f.id, `Legal in ${f.name}`])], filter.format, filtere('format'), 'Format'),
    auswahl([['', tr('Foil und Nicht-Foil')], ['glanz', tr('Nur Foil')], ['matt', tr('Nur Nicht-Foil')]], filter.foil, filtere('foil'), tr('Ausführung')),
    zustand.sammlung.some((k) => k.deck) && auswahl([['', tr('Mit Karten in Decks')], ['liste', tr('Ohne Karten in Decks')], ['decks', tr('Nur Karten in Decks')]], filter.ort, filtere('ort'), tr('Aufbewahrung')),
    haken('kommandeur', tr('mögliche Commander')));
  setze(ziel,
    kopfleiste(ziel, h('header', { class: 'seitenkopf' }, h('div', {}, h('h1', {}, tr('Sammlung')), kopfzeile),
      h('div', { class: 'knoepfe' }, h('button', { onclick: oeffneImport }, tr('Importieren')), h('button', { onclick: () => exportiere() }, tr('Exportieren')), h('button', { onclick: oeffneScannen }, tr('Mit Handy scannen')), h('button', { class: 'haupt', onclick: () => oeffneHinzufuegen() }, tr('Karten hinzufügen')))),
    h('div', { class: 'filter' },
      h('input', { type: 'search', placeholder: tr('Name, Typ, Regeltext oder Deck'), value: filter.text, 'aria-label': tr('Sammlung durchsuchen'), oninput: verzoegert((e) => filtere('text')(e.target.value)) }),
      h('div', { class: 'farben', role: 'group', 'aria-label': tr('Farben') }, [['W', tr('Weiß')], ['U', tr('Blau')], ['B', tr('Schwarz')], ['R', tr('Rot')], ['G', tr('Grün')], ['C', tr('Farblos')]].map(([f, n]) => farbknopf(f, n))),
      auswahl(TYPEN, filter.typ, filtere('typ'), tr('Kartentyp')),
      mehrFilter, zuruecksetzen,
      h('span', { class: 'platz' }), treffer,
      h('div', { class: 'umschalter', role: 'group', 'aria-label': tr('Gruppierung') }, [[false, tr('Alle zusammen')], [true, tr('Nach Kartentyp')]].map(([w, t]) => h('button', { 'aria-pressed': String(nachTyp === w), onclick: (e) => {
        nachTyp = w;
        for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
        neu();
      } }, t))),
      auswahl(Object.entries(ORDNUNG).map(([k, [t]]) => [k, t]), filter.ordnung, filtere('ordnung'), tr('Sortierung')),
      weitere)),
    sprung, flaeche, ende,
  );
  summiere();
  zeichne();

  const beiAenderung = () => {
    if (!flaeche.isConnected) return document.removeEventListener('sammlung-geaendert', beiAenderung);
    // Scrollposition behalten: genauso viele Kacheln wie vorher neu zeichnen.
    const oben = ziel.scrollTop;
    const vorher = gezeigt;
    summiere();
    zeichne();
    if (gezeigt < vorher) mehr(vorher - gezeigt);
    ziel.scrollTop = oben;
  };
  document.addEventListener('sammlung-geaendert', beiAenderung);
}

/** Datei wählen, Abgleich zeigen und fragen, was in der Datei steht. */
async function oeffneImport() {
  const v = await versuche(() => mtg.csvImportieren());
  if (!v) return;
  const name = v.quelle === 'moxfield' ? 'Moxfield' : 'ManaBox';
  const uebernimm = async (modus) => {
    d.zu();
    const r = await versuche(() => mtg.dienst('importCsv', modus));
    if (!r) return;
    await zustand.ladeSammlung();
    melde(modus === 'abgleich'
      ? (r.karten ? tr`${mehrzahl(r.karten, tr('neue Karte'), tr('neue Karten'))} übernommen, ${zahl(r.vorhanden)} hattest du schon.` : tr('Nichts Neues: Alle Karten der Datei hast du schon.'))
      : tr`${zahl(r.karten)} Karten aus ${zahl(r.zeilen)} Zeilen importiert (${name}).`, 'gut');
    zeigeWirkung(r.wirkung);
    if (r.probleme.length) dialog(tr('Nicht übernommene Zeilen'), h('div', { class: 'inhalt' }, h('ul', {}, r.probleme.map((p) => h('li', {}, p)))));
  };
  const d = dialog(tr('Sammlung importieren'), h('div', { class: 'inhalt' },
    h('p', {}, tr`Datei aus ${name}: ${mehrzahl(v.karten, tr('Karte'), tr('Karten'))} in ${zahl(v.zeilen)} Zeilen.`),
    h('div', { class: 'abgleichzahlen' },
      h('div', {}, h('strong', {}, zahl(v.vorhanden)), h('span', {}, tr('hast du schon'))),
      h('div', {}, h('strong', { class: 'gut' }, zahl(v.neu)), h('span', {}, tr('sind neu')))),
    v.probleme > 0 && h('p', { class: 'warn' }, tr`${mehrzahl(v.probleme, tr('Zeile erkennt'), tr('Zeilen erkennt'))} Brewbinder nicht, die Liste kommt nach dem Import.`),
    h('p', {}, tr('Was steht in der Datei?')),
    h('div', { class: 'wahl' },
      h('button', { onclick: () => uebernimm('abgleich') }, h('strong', {}, tr('Alte und neue Karten')), h('span', {}, v.neu ? tr`Abgleichen: Nur die ${mehrzahl(v.neu, tr('neue Karte'), tr('neuen Karten'))} kommen dazu. Was du schon hast, bleibt, wie es ist.` : tr('Abgleichen: Es kommt nichts dazu, du hast schon alles.'))),
      h('button', { onclick: () => uebernimm('hinzu') }, h('strong', {}, tr('Nur neue Karten')), h('span', {}, tr`Alle ${mehrzahl(v.karten, tr('Karte'), tr('Karten'))} kommen zu deiner Sammlung dazu, auch wenn du sie schon hast.`)),
      h('button', { onclick: () => uebernimm('ersetzen') }, h('strong', {}, tr('Meine komplette Sammlung')), h('span', {}, tr('Die Datei ersetzt deine Sammlungsliste. Der bisherige Stand wird vorher gesichert, deine Decks bleiben erhalten.')))),
    h('p', { class: 'leise' }, tr('Verglichen wird je Druck und Foil, mit deiner Sammlung und den Karten in deinen Decks.'))), { breit: true });
}

const PROGRAMME = { manabox: 'ManaBox', moxfield: 'Moxfield' };

async function exportiere(programm = 'manabox') {
  const name = PROGRAMME[programm];
  const stand = await versuche(() => mtg.dienst('exportStand', programm));
  if (!stand) return;
  const speichere = async (aktion, text) => {
    d.zu();
    const ergebnis = await versuche(aktion);
    if (ergebnis) melde(text(ergebnis), 'gut');
  };
  const csv = (nurNeue) => () => speichere(() => mtg.csvExportieren(nurNeue, programm), (datei) => tr`Gespeichert unter ${datei}`);
  const d = dialog(tr('Sammlung exportieren'), h('div', { class: 'inhalt' },
    h('div', { class: 'umschalter', role: 'group', 'aria-label': tr('Ziel') }, Object.entries(PROGRAMME).map(([w, t]) => h('button', { 'aria-pressed': String(w === programm), onclick: () => {
      if (w === programm) return;
      d.zu();
      exportiere(w);
    } }, t))),
    h('p', {}, programm === 'moxfield'
      ? tr('In Moxfield öffnest du unter Collection den Import, wählst als Format „Moxfield“ und lädst die CSV hoch. Decks legst du dort mit „New Deck“ und „Import from file“ an.')
      : tr('Die Dateien lassen sich in ManaBox über den jeweiligen Import einlesen. Schick sie dazu auf dein Handy, zum Beispiel per Mail oder Cloud.')),
    h('div', { class: 'wahl' },
      h('button', { disabled: !stand.neu, onclick: csv(true) }, h('strong', {}, tr('Nur neue Karten (CSV)')), h('span', {}, stand.neu ? tr`${mehrzahl(stand.neu, tr('Karte'), tr('Karten'))} seit dem letzten Abgleich. So landet in ${name} nichts doppelt.` : tr('Seit dem letzten Abgleich ist nichts dazugekommen.'))),
      h('button', { disabled: !stand.alle, onclick: csv(false) }, h('strong', {}, tr('Ganze Sammlung (CSV)')), h('span', {}, tr`${mehrzahl(stand.alle, tr('Karte'), tr('Karten'))}, ohne Karten in Decks. Danach gilt alles als übertragen.`)),
      h('button', { disabled: !stand.decks, onclick: () => speichere(() => mtg.decksExportieren(), (r) => tr`${mehrzahl(r.anzahl, 'Deck', 'Decks')} gespeichert in ${r.ordner}`) }, h('strong', {}, tr('Alle Decks (TXT)')), h('span', {}, stand.decks ? tr`${mehrzahl(stand.decks, 'Deck', 'Decks')}, je Deck eine Datei mit Edition, Nummer und Foil.` : tr('Du hast noch keine Decks gespeichert.')))),
    h('p', { class: 'leise' }, tr`Karten, deren Edition oder Foil du hier geändert hast, zählen als neu. Die alte Fassung löschst du in ${name} von Hand.`)), { breit: true });
}
