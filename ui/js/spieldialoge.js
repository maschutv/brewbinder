// Dialoge des Testspiels: Marken, Tokens, Zonen durchsehen, oberste Karten ansehen.

import { tr } from './sprache.js';
import { mtg, h, setze, kartenbild, regeltext, auswahl, dialog, versuche } from './basis.js';
import { bildseite } from './spielsicht.js';

export const ZONENNAME = { bibliothek: tr('Bibliothek'), hand: tr('Hand'), feld: tr('Spielfeld'), friedhof: tr('Friedhof'), exil: tr('Exil'), kommando: tr('Kommandozone') };
export const MARKEN = ['+1/+1', '-1/-1', 'Loyalty', 'Lore', 'Charge', 'Stun', 'Shield', 'Oil', 'Time', 'Finality'];

/** Kleines Tastensymbol neben einem Knopf. */
export const taste = (text) => h('kbd', { 'aria-hidden': 'true' }, text);

export function tastenDialog() {
  const liste = (eintraege) => h('dl', { class: 'tastenliste' }, eintraege.map(([tasten, text]) => [h('dt', {}, tasten.map((t) => taste(t))), h('dd', {}, text)]));
  dialog(tr('Tasten im Testspiel'), h('div', { class: 'inhalt zweispaltig' },
    h('section', {}, h('h3', {}, tr('Karte unter der Maus')), liste([
      [['T'], tr('Tappen oder enttappen')], [['+', '-'], tr('+1/+1- oder -1/-1-Marke, bei Planeswalkern Loyalty')], [['M'], tr('Marken …')], [['C'], tr('Token-Kopie erzeugen')], [['A'], tr('Ausrüstung oder Aura anlegen')], [['W'], tr('Zur Kreatur machen oder zurück')], [['E'], tr('Clue, Food und andere Tokens einsetzen')],
      [['H'], tr('Auf die Hand')], [['G'], tr('In den Friedhof')], [['X'], tr('Ins Exil')], [['B'], tr('Unter die Bibliothek')],
    ])),
    h('section', {}, h('h3', {}, tr('Ganzes Spiel')), liste([
      [['N', tr('Leertaste')], tr('Nächster Zug, vor dem Spiel: Hand behalten')], [['D'], tr('Karte ziehen')], [['U'], tr('Alles enttappen')], [['K'], tr('Tokens erzeugen')], [['J'], tr('Marken für alle Kreaturen')], [['O'], tr('Spielfeld aufräumen')],
      [['P'], tr('Mana-Pool leeren')], [['F'], tr('Bibliothek durchsuchen')], [['S'], tr('Bibliothek mischen')], [['Z'], tr('Rückgängig')], [['?'], tr('Diese Übersicht')],
    ])),
    h('section', { class: 'ganz' }, h('h3', {}, tr('Mit der Maus')), h('p', {}, tr('Ein Klick spielt eine Handkarte aus oder tappt eine Karte auf dem Spielfeld. Tappst du eine Manaquelle, kommt ihr Mana in den Pool; noch ein Klick nimmt es zurück. Ein Rechtsklick zeigt alle Aktionen, und Karten lassen sich in jede Zone ziehen.')),
      h('p', {}, tr('Handkarten sortierst du, indem du sie auf der Hand nach links oder rechts ziehst. Bleibt die Maus kurz auf einer Karte, erscheint sie groß in der Mitte.')),
      h('p', {}, tr('Auf dem Spielfeld kannst du jede Karte dorthin ziehen, wo du sie haben willst. Ziehst du Ausrüstung oder eine Aura auf eine Kreatur, wird sie angelegt. Treasure, Clue und Ähnliches sammeln sich rechts am Rand; zieh ein Stück aufs Spielfeld, um es als einzelne Karte zu benutzen.')),
      h('p', {}, tr('Beim Ausspielen wird zuerst Mana aus dem Pool genommen, dann werden passende Quellen getappt. Karten, für die dein Mana reicht, leuchten.')))), { breit: true });
}

const ganzzahl = (feld, min, max) => Math.min(max, Math.max(min, Math.trunc(Number(feld.value)) || min));

/** Fragt nach einer Zahl; liefert null beim Abbrechen. */
export function frageZahl(titel, knopf, { wert = 1, min = 1, max = 99 } = {}) {
  return new Promise((antwort) => {
    let zahl = null;
    const feld = h('input', { type: 'number', value: wert, min, max, 'aria-label': titel });
    const d = dialog(titel, h('form', { class: 'inhalt', onsubmit: (e) => {
      e.preventDefault();
      zahl = ganzzahl(feld, min, max);
      d.zu();
    } }, feld, h('div', { class: 'knoepfe' }, h('button', { class: 'haupt' }, knopf))), { beimSchliessen: () => antwort(zahl) });
    feld.select();
  });
}

/** Zeigt die große Karte in der Mitte. Die kleine an der Stelle bleibt sichtbar: Von unten aus rückt das Bild nach oben, auf dem Feld zur Seite. */
export function platziereGross(gross, stelle) {
  gross.hidden = false;
  const k = stelle.getBoundingClientRect();
  const [b, hoch] = [gross.offsetWidth, gross.offsetHeight];
  let x = (innerWidth - b) / 2;
  let y = (innerHeight - hoch) / 2;
  const verdeckt = () => x < k.right + 10 && x + b > k.left - 10 && y < k.bottom && y + hoch > k.top - 10;
  if (verdeckt() && k.top - hoch - 12 >= 6) y = k.top - hoch - 12;
  if (verdeckt()) x = k.left + k.width / 2 < innerWidth / 2 ? Math.min(k.right + 14, innerWidth - b - 6) : Math.max(6, k.left - b - 14);
  gross.style.left = `${Math.round(x)}px`;
  gross.style.top = `${Math.round(y)}px`;
}

/** Kartenbilder eines Spiels. Nur Tokens, die es nicht gedruckt gibt, werden gezeichnet. */
export function kartenansicht(spiel) {
  const bildVon = (o, seite = o.seite) => {
    const k = spiel.karte(o);
    if (k.druck) return kartenbild(k.druck, spiel.seite(o, seite).name, { seite: bildseite(k, seite), sofort: true });
    return h('span', { class: `tokenbild ${k.farben?.length > 1 ? 'mehrfarbig' : `farbe-${k.farben || 'C'}`}` }, h('strong', {}, k.name), h('small', {}, k.text || 'Token'));
  };
  const grossbild = (o, seite = o.seite) => {
    const k = spiel.karte(o);
    const f = spiel.seite(o, seite);
    if (k.druck) return kartenbild(k.druck, f.name, { groesse: 'display', seite: bildseite(k, seite), sofort: true });
    return h('div', { class: 'tokentext' }, h('strong', {}, f.name), h('small', {}, f.typ), regeltext(f.text ?? ''), spiel.werte(o) && h('strong', {}, spiel.werte(o).join('/')));
  };
  return { bildVon, grossbild };
}

export function markenDialog(spiel, uid, zeichne) {
  const liste = h('div', { class: 'markenliste' });
  const eigene = h('input', { type: 'text', maxlength: 24, placeholder: tr('Andere Marke, zum Beispiel Quest'), 'aria-label': tr('Name der Marke') });
  const aendere = (m, n) => {
    spiel.marke(uid, m, n);
    fuelle();
    zeichne();
  };
  const fuelle = () => {
    const { o } = spiel.finde(uid);
    setze(liste, [...new Set([...Object.keys(o.marken), ...MARKEN])].map((m) => h('div', {}, h('span', {}, m),
      h('button', { 'aria-label': tr`Eine Marke weniger: ${m}`, disabled: !o.marken[m], onclick: () => aendere(m, -1) }, '−'), h('output', {}, String(o.marken[m] ?? 0)),
      h('button', { 'aria-label': tr`Eine Marke mehr: ${m}`, onclick: () => aendere(m, 1) }, '+'))));
  };
  fuelle();
  dialog(tr`Marken auf ${spiel.seite(spiel.finde(uid).o).name}`, h('div', { class: 'inhalt' }, liste, h('form', { class: 'knoepfe', onsubmit: (e) => {
    e.preventDefault();
    const name = eigene.value.trim();
    if (!name) return;
    eigene.value = '';
    aendere(name, 1);
  } }, eigene, h('button', {}, tr('Dazulegen')))));
}

/** Macht eine Karte zur Kreatur, zum Beispiel einen Treasure, ein Land oder ein Vehicle. */
export function kreaturDialog(spiel, uid, zeichne) {
  const { o } = spiel.finde(uid);
  const { sta, wid, name, typ } = spiel.seite(o);
  const feld = (wert, text) => h('input', { type: 'number', value: /^\d+$/.test(wert ?? '') ? wert : 1, min: 0, max: 99, 'aria-label': text });
  const s = feld(sta, tr('Stärke'));
  const w = feld(wid, tr('Widerstandskraft'));
  const kurz = h('input', { type: 'checkbox', checked: /Vehicle|Land/.test(typ) });
  const d = dialog(tr`${name} wird zur Kreatur`, h('form', { class: 'inhalt', onsubmit: (e) => {
    e.preventDefault();
    spiel.werdeKreatur(uid, { sta: String(ganzzahl(s, 0, 99)), wid: String(ganzzahl(w, 0, 99)), bisZugende: kurz.checked });
    d.zu();
    zeichne();
  } }, h('div', { class: 'knoepfe tokenfrei' }, s, '/', w, h('label', { class: 'haken' }, kurz, tr('Nur bis zum Ende des Zuges'))), h('div', { class: 'knoepfe' }, h('button', { class: 'haupt' }, tr('Zur Kreatur machen')))));
  s.select();
}

export function tokenDialog(spiel, vorlagen, zeichne) {
  const anzahl = h('input', { type: 'number', value: 1, min: 1, max: 99, 'aria-label': tr('Anzahl') });
  const name = h('input', { type: 'text', maxlength: 40, placeholder: 'Goblin', 'aria-label': 'Name' });
  const sta = h('input', { type: 'number', value: 1, min: 0, max: 99, 'aria-label': tr('Stärke') });
  const wid = h('input', { type: 'number', value: 1, min: 0, max: 99, 'aria-label': tr('Widerstandskraft') });
  const text = h('input', { type: 'text', maxlength: 120, placeholder: 'Flying, haste', 'aria-label': tr('Fähigkeiten') });
  let farbe = '';
  const farben = auswahl([['', tr('Farblos')], ['W', tr('Weiß')], ['U', tr('Blau')], ['B', tr('Schwarz')], ['R', tr('Rot')], ['G', tr('Grün')], ['WUBRG', tr('Mehrfarbig')]], '', (w) => (farbe = w), tr('Farbe'));
  const getappt = h('input', { type: 'checkbox' });
  const { bildVon } = kartenansicht(spiel);
  const erzeuge = (t) => {
    // Tokens mit X als Stärke kommen als 0/0; ihre Größe legt man mit Marken fest.
    const fest = (w) => (w === null || /^\d+$/.test(w) ? w : '0');
    spiel.erzeugeToken({ ...t, sta: fest(t.sta), wid: fest(t.wid) }, ganzzahl(anzahl, 1, 99), getappt.checked);
    d.zu();
    zeichne();
  };
  const knopf = (t) => h('button', { title: [t.typ, t.text].filter(Boolean).join('\n'), onclick: () => erzeuge(t) }, h('span', { class: 'bild' }, bildVon({ token: t, seite: 0 })), h('span', {}, t.sta === null ? t.name : `${t.sta}/${t.wid} ${t.name}`));
  const wahl = (liste) => h('div', { class: 'tokenwahl' }, liste.map(knopf));
  const treffer = h('div');
  let frage = 0;
  const suche = h('input', { type: 'search', placeholder: tr('Alle Tokens durchsuchen, zum Beispiel Zombie 2/2'), 'aria-label': tr('Alle Tokens durchsuchen'), oninput: async () => {
    const nr = ++frage;
    const liste = suche.value.trim().length > 1 ? await versuche(() => mtg.dienst('tokensuche', suche.value)) : null;
    if (nr === frage) setze(treffer, liste && (liste.length ? wahl(liste) : h('p', { class: 'leise' }, tr('Kein passendes Token gefunden. Unten kannst du ein eigenes erstellen.'))));
  } });
  const ausDeck = vorlagen.filter((t) => t.deck);
  const d = dialog(tr('Tokens erzeugen'), h('div', { class: 'inhalt tokendialog' },
    h('div', { class: 'knoepfe tokenfrei' }, h('label', { class: 'haken' }, tr('Anzahl'), anzahl), h('label', { class: 'haken' }, getappt, tr('getappt')), suche),
    treffer,
    ausDeck.length > 0 && [h('h3', {}, tr('Tokens aus diesem Deck')), wahl(ausDeck)],
    h('h3', {}, tr('Weitere Tokens')), wahl(vorlagen.filter((t) => !t.deck)),
    h('h3', {}, tr('Eigenes Kreaturentoken')),
    h('form', { class: 'knoepfe tokenfrei', onsubmit: async (e) => {
      e.preventDefault();
      const n = name.value.trim() || 'Token';
      const t = await versuche(() => mtg.dienst('eigenesToken', { name: n, typ: `Creature — ${n}`, sta: String(ganzzahl(sta, 0, 99)), wid: String(ganzzahl(wid, 0, 99)), farben: farbe, text: text.value.trim() }));
      if (t) erzeuge(t);
    } }, name, sta, '/', wid, farben, text, h('button', {}, tr('Erzeugen')))), { breit: true });
}

/** Durchsucht Bibliothek, Friedhof oder Exil. aktionen: { bewege, spiele, zeichne } */
export function zonenDialog(spiel, zone, { bewege, spiele, zeichne }) {
  const { bildVon } = kartenansicht(spiel);
  const inBibliothek = zone === 'bibliothek';
  const suche = h('input', { type: 'search', placeholder: tr('Name oder Kartentyp'), 'aria-label': tr('Karten filtern') });
  const gitter = h('div', { class: 'gitter klein' });
  const mischen = h('input', { type: 'checkbox', checked: true });
  const menue = h('div', { class: 'spielmenue', popover: 'auto', role: 'menu' });
  const fuelle = () => {
    const text = suche.value.trim().toLowerCase();
    const liste = spiel.stand[zone].filter((o) => `${spiel.karte(o).name} ${spiel.karte(o).englisch ?? ''} ${spiel.seite(o, 0).typ}`.toLowerCase().includes(text));
    // Die Reihenfolge der Bibliothek bleibt geheim; in Friedhof und Exil liegt die neueste Karte vorn.
    const sortiert = inBibliothek ? liste.toSorted((a, b) => spiel.karte(a).name.localeCompare(spiel.karte(b).name)) : liste.toReversed();
    setze(gitter, sortiert.length ? sortiert.map((o) => h('button', { class: 'karte', title: spiel.karte(o).name, onclick: (e) => zeigeMenue(o, e.currentTarget) }, h('span', { class: 'bild' }, bildVon(o)))) : h('p', { class: 'leer' }, tr('Keine Karten')));
  };
  const zeigeMenue = (o, anker) => {
    const eintrag = (text, aktion) => h('button', { role: 'menuitem', onclick: () => {
      menue.hidePopover();
      aktion();
    } }, text);
    const nach = (ziel, optionen) => () => {
      bewege(o.uid, ziel, optionen);
      fuelle();
    };
    setze(menue,
      !inBibliothek && spiel.spielbar(o).map((i) => eintrag(tr`${spiel.seite(o, i).name} spielen`, () => {
        d.zu();
        spiele(o.uid, i);
      })),
      eintrag(tr('Auf die Hand'), nach('hand')), eintrag(tr('Aufs Spielfeld'), nach('feld')), eintrag(tr('Getappt aufs Spielfeld'), nach('feld', { getappt: true })),
      zone !== 'friedhof' && eintrag(tr('In den Friedhof'), nach('friedhof')), zone !== 'exil' && eintrag(tr('Ins Exil'), nach('exil')),
      eintrag(tr('Oben auf die Bibliothek'), inBibliothek ? () => {
        // Erst mischen, dann die gesuchte Karte nach oben legen.
        mischen.checked = false;
        spiel.mische();
        bewege(o.uid, 'bibliothek');
        d.zu();
      } : nach('bibliothek')),
      !inBibliothek && eintrag(tr('Unter die Bibliothek'), nach('bibliothek', { unten: true })));
    menue.showPopover();
    const a = anker.getBoundingClientRect();
    const m = menue.getBoundingClientRect();
    menue.style.left = `${Math.min(innerWidth - m.width - 8, a.left + 12)}px`;
    menue.style.top = `${Math.max(8, Math.min(innerHeight - m.height - 8, a.top + 30))}px`;
  };
  suche.addEventListener('input', fuelle);
  fuelle();
  const d = dialog(ZONENNAME[zone], h('div', { class: 'inhalt zonenansicht' }, h('div', { class: 'filter' }, suche, inBibliothek && h('label', { class: 'haken' }, mischen, tr('Beim Schließen mischen'))), gitter, menue), { breit: true, beimSchliessen: () => {
    if (inBibliothek && mischen.checked) spiel.mische();
    zeichne();
  } });
}

export function ansehenDialog(spiel, n, zeichne) {
  const { bildVon } = kartenansicht(spiel);
  const plan = spiel.stand.bibliothek.slice(0, n).map((o) => ({ uid: o.uid, ziel: 'oben' }));
  const reihe = h('div', { class: 'ansehen' });
  const ziele = [['oben', tr('Oben lassen')], ['unten', tr('Nach unten')], ['hand', ZONENNAME.hand], ['friedhof', ZONENNAME.friedhof], ['exil', ZONENNAME.exil], ['feld', ZONENNAME.feld]];
  const fuelle = () => setze(reihe, plan.map((p, i) => h('div', {}, bildVon(spiel.finde(p.uid).o), auswahl(ziele, p.ziel, (w) => (p.ziel = w), tr('Wohin mit der Karte?')),
    i > 0 && h('button', { onclick: () => {
      plan.splice(i - 1, 2, p, plan[i - 1]);
      fuelle();
    } }, tr('← weiter nach oben')))));
  fuelle();
  const d = dialog(tr('Oberste Karten der Bibliothek'), h('div', { class: 'inhalt' }, h('p', { class: 'leise' }, tr('Ganz links liegt die oberste Karte.')), reihe, h('div', { class: 'knoepfe' }, h('button', { class: 'haupt', onclick: () => {
    spiel.ordne(plan);
    d.zu();
    zeichne();
  } }, tr('Fertig')))), { breit: true });
}
