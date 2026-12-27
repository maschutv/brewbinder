// Karten, Decks und Tokens in Originalgröße drucken oder als PDF speichern: neun Karten je Blatt, mit Schnittmarken.

import { tr } from './sprache.js';
import { mtg, h, setze, dialog, auswahl, kartenbild, bildAdresse, melde, versuche, verzoegert, nurLetzte, mitVorschau, verbergeVorschau, mehrzahl } from './basis.js';

const JE_BLATT = 9;
const PAPIER = { A4: [210, 297], Letter: [215.9, 279.4] };
const BREITE = 63; // Maße in Millimetern
const HOEHE = 88;

const startPapier = () => localStorage.getItem('papier') ?? (/-(US|CA|MX)$/.test(navigator.language) ? 'Letter' : 'A4');

/** Eine druckbare Karte. seiten: Bildseiten; doppelseitige Karten kommen mit beiden Seiten aufs Papier. */
const alsPosten = (k) => ({ name: k.name, druck: k.druck, seiten: k.rueck ? ['front', 'back'] : ['front'], deck: k.anzahl ?? 0, fehlt: k.fehlt ?? 0, standard: k.besitz === null });
const alsToken = (t) => ({ name: t.sta === null ? t.name : `${t.name} ${t.sta}/${t.wid}`, druck: t.druck, seiten: t.zweite ? ['front', 'back'] : [t.rueckseite ? 'back' : 'front'], token: true, deck: 1, fehlt: 1, standard: false });

/** Schnittmarken am Blattrand, damit man gerade durchschneiden kann, und eine Strecke zum Nachmessen. */
function marken([b, hoch]) {
  const links = (b - 3 * BREITE) / 2;
  const oben = (hoch - 3 * HOEHE) / 2;
  const strich = (x, y, breite, hoehe) => h('i', { stil: { left: `${x}mm`, top: `${y}mm`, width: `${breite}mm`, height: `${hoehe}mm` } });
  const reihe = [0, 1, 2, 3];
  return [
    ...reihe.flatMap((n) => [strich(links + n * BREITE - 0.05, oben - 5, 0.1, 4), strich(links + n * BREITE - 0.05, hoch - oben + 1, 0.1, 4)]),
    ...reihe.flatMap((n) => [strich(links - 6, oben + n * HOEHE - 0.05, 5, 0.1), strich(b - links + 1, oben + n * HOEHE - 0.05, 5, 0.1)]),
    strich(b / 2 - 25, hoch - oben + 2, 50, 0.25), h('span', { stil: { top: `${hoch - oben + 2.4}mm` } }, tr('Diese Linie ist 50 mm lang, wenn die Größe stimmt.')),
  ];
}

/** Legt die Druckblätter an und wartet, bis alle Bilder da sind. */
async function baueBlaetter(bilder, papier, melden) {
  const blaetter = [];
  for (let i = 0; i < bilder.length; i += JE_BLATT) {
    blaetter.push(h('div', { class: 'blatt' }, h('div', { class: 'raster' }, bilder.slice(i, i + JE_BLATT).map(({ druck, seite }) => h('div', {}, h('img', { src: bildAdresse(druck, 'large', seite), alt: '' })))), marken(PAPIER[papier])));
  }
  const el = h('div', { id: 'druck', class: papier }, blaetter);
  document.body.append(el);
  const alle = [...el.querySelectorAll('img')];
  let da = 0;
  const ergebnis = await Promise.all(alle.map((img) => img.decode().then(() => melden(++da, alle.length), () => false)));
  if (ergebnis.includes(false)) {
    el.remove();
    throw new Error(tr('Nicht alle Kartenbilder konnten geladen werden. Bitte prüfe deine Internetverbindung und versuche es noch einmal.'));
  }
  return el;
}

/**
 * Druckfenster.
 * karten: Einträge der Deckansicht oder einzelne Karten; tokens: aus der Deckansicht; start: 'deck' | 'fehlt' | 'tokens'
 */
export function zeigeDruck({ titel, karten = [], tokens = [], start = 'deck' }) {
  const posten = [...karten.filter((k) => k.zone !== 'vielleicht').map(alsPosten), ...tokens.filter((t) => t.druck).map(alsToken)];
  const istDeck = posten.length > 1 || tokens.length > 0;
  let art = start;
  let mitTokens = start === 'tokens';
  let mitLaendern = true;
  let papier = startPapier();
  let laeuft = false;

  const verteile = () => {
    for (const p of posten) {
      if (p.dazu) continue; // selbst dazugesuchte Karten behalten ihre Anzahl
      p.anzahl = p.token ? (art === 'tokens' || mitTokens ? 1 : 0) : art === 'tokens' || (p.standard && !mitLaendern) ? 0 : art === 'fehlt' ? p.fehlt : p.deck;
    }
  };
  const bilder = () => posten.flatMap((p) => Array.from({ length: p.anzahl }, () => p.seiten.map((seite) => ({ druck: p.druck, seite }))).flat());

  const wahl = h('div', { class: 'druckwahlzeile' });
  const gitter = h('div', { class: 'druckauswahl' });
  const stand = h('p', { role: 'status' });
  const pdf = h('button', { onclick: () => los('pdf') }, tr('Als PDF speichern'));
  const drucker = h('button', { class: 'haupt', onclick: () => los('drucker') }, tr('Drucken'));

  const zeigeStand = (text = null) => {
    const n = bilder().length;
    stand.textContent = text ?? (n ? tr`${mehrzahl(n, tr('Karte'), tr('Karten'))} auf ${mehrzahl(Math.ceil(n / JE_BLATT), tr('Blatt'), tr('Blättern'))}` : tr('Noch nichts ausgewählt'));
    pdf.disabled = drucker.disabled = laeuft || !n;
  };
  const kachel = (p) => {
    const zahl = h('span', {}, p.anzahl);
    const el = h('div', { class: `druckkachel ${p.anzahl ? '' : 'ohne'}` },
      mitVorschau(h('span', { class: 'bild' }, kartenbild(p.druck, p.name, { seite: p.seiten[0] })), p.druck, p.seiten[0]),
      h('strong', { title: p.name }, p.name), p.seiten.length > 1 && h('small', {}, tr('Vorder- und Rückseite')));
    const aendere = (d) => {
      p.anzahl = Math.max(0, Math.min(99, p.anzahl + d));
      zahl.textContent = p.anzahl;
      el.classList.toggle('ohne', !p.anzahl);
      zeigeStand();
    };
    el.append(h('span', { class: 'zaehler' }, h('button', { 'aria-label': tr`${p.name}: eine weniger`, onclick: () => aendere(-1) }, '−'), zahl, h('button', { 'aria-label': tr`${p.name}: eine mehr`, onclick: () => aendere(1) }, '+')));
    return el;
  };
  const zeichne = () => {
    const gruppe = (t, l) => l.length > 0 && [istDeck && h('h3', {}, t), h('div', { class: 'druckkacheln' }, l.map(kachel))];
    const tokenteil = gruppe(tr('Tokens und Emblems'), posten.filter((p) => p.token));
    const kartenteil = gruppe(tr('Karten im Deck'), posten.filter((p) => !p.token).sort((a, b) => (art === 'fehlt' ? (b.anzahl > 0) - (a.anzahl > 0) : 0)));
    setze(gitter, ...(art === 'tokens' ? [tokenteil, kartenteil] : [kartenteil, tokenteil]).filter(Boolean).flat());
    setze(wahl, istDeck && karten.length > 0 && h('div', { class: 'umschalter', role: 'group', 'aria-label': tr('Was soll gedruckt werden?') },
      [['deck', tr('Ganzes Deck')], karten.some((k) => k.fehlt && k.zone !== 'vielleicht') && ['fehlt', tr('Nur fehlende Karten')], tokens.length > 0 && ['tokens', tr('Nur Tokens')]].filter(Boolean).map(([w, t]) => h('button', { 'aria-pressed': String(art === w), onclick: () => {
        art = w;
        verteile();
        zeichne();
      } }, t))),
    istDeck && art !== 'tokens' && tokens.length > 0 && haken(tr('Tokens dazu'), mitTokens, (an) => (mitTokens = an)),
    art === 'deck' && posten.some((p) => p.standard) && haken(tr('mit Standardländern'), mitLaendern, (an) => (mitLaendern = an)));
    zeigeStand();
  };
  const haken = (text, an, setzeWert) => h('label', { class: 'haken' }, h('input', { type: 'checkbox', checked: an, onchange: (e) => {
    setzeWert(e.target.checked);
    verteile();
    zeichne();
  } }), text);

  // Ein Blatt fasst neun Karten: So lassen sich freie Plätze mit anderen Karten füllen.
  const treffer = h('div', { class: 'vorschlagsliste', tabindex: -1, hidden: true });
  const suche = nurLetzte();
  const sucheLos = (text) => {
    if (text.trim().length < 2) return (treffer.hidden = true);
    suche(() => mtg.dienst('suche', text, {}), (liste) => {
      setze(treffer, ...(liste.length ? liste.map((k) => mitVorschau(h('button', { class: 'zeile', onclick: () => {
        const da = posten.find((p) => !p.token && p.druck === k.druck);
        if (da) da.anzahl += 1;
        else posten.unshift({ ...alsPosten(k), anzahl: 1, dazu: true });
        verbergeVorschau();
        treffer.hidden = true;
        feld.value = '';
        zeichne();
      } }, h('span', {}, h('strong', {}, k.deutsch ?? k.name), h('small', {}, k.deutsch ? k.name : k.typ))), k.druck)) : [h('p', { class: 'leise' }, tr('Keine Karte gefunden.'))]));
      treffer.hidden = !sucheEl.contains(document.activeElement);
    });
  };
  const feld = h('input', { type: 'search', placeholder: tr('Weitere Karte dazu'), 'aria-label': tr('Weitere Karte dazu'), onfocus: () => sucheLos(feld.value), oninput: verzoegert(() => sucheLos(feld.value)) });
  const sucheEl = h('div', { class: 'decksuche', onfocusout: (e) => { if (!sucheEl.contains(e.relatedTarget)) treffer.hidden = true; } }, feld, treffer);

  async function los(ziel) {
    laeuft = true;
    zeigeStand(tr('Bilder werden geladen …'));
    let blaetter = null;
    await versuche(async () => {
      blaetter = await baueBlaetter(bilder(), papier, (da, alle) => el.isConnected && zeigeStand(tr`Bilder werden geladen: ${da} von ${alle}`));
      if (!el.isConnected) return; // inzwischen geschlossen
      zeigeStand(ziel === 'pdf' ? tr('PDF wird erstellt …') : tr('Das Druckfenster ist offen …'));
      const r = await mtg.drucken(ziel, papier, titel);
      if (r) melde(ziel === 'pdf' ? tr`Gespeichert unter ${r}` : tr('An den Drucker geschickt.'), 'gut');
    });
    blaetter?.remove();
    laeuft = false;
    zeigeStand();
  }

  verteile();
  const { el } = dialog(tr`Drucken: ${titel}`, h('div', { class: 'inhalt druckinhalt' },
    h('div', { class: 'druckkopf' }, wahl, sucheEl), gitter,
    h('p', { class: 'leise' }, tr('Jede Karte wird 63 × 88 mm groß, genau wie das Original. Stell im Druckfenster keine Anpassung an die Seite ein. Gedruckte Karten sind zum Ausprobieren zu Hause gedacht, auf offiziellen Turnieren sind sie nicht erlaubt.')),
    h('div', { class: 'druckfuss' }, stand, auswahl([['A4', 'A4'], ['Letter', 'US Letter']], papier, (w) => {
      papier = w;
      localStorage.setItem('papier', w);
    }, tr('Papier')), pdf, drucker)), { breit: true, beimSchliessen: verbergeVorschau });
  zeichne();
}
