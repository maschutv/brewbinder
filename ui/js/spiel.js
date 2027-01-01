// Testspiel: ein Deck allein durchspielen. Der Spielstand steht in spielkern.js, hier geht es um Anzeige und Bedienung.

import { tr } from './sprache.js';
import { mtg, h, setze, kartenbild, symbol, melde, versuche, mehrzahl, bestaetige, dialog } from './basis.js';
import { Testspiel } from './spielkern.js';
import { beschriftung, offeneKarte, ordneFeld, ordneVorrat, zuschauersicht } from './spielsicht.js';
import { MARKEN, ZONENNAME, frageZahl, kartenansicht, platziereGross, markenDialog, kreaturDialog, tokenDialog, zonenDialog, ansehenDialog, tastenDialog, taste } from './spieldialoge.js';
import { zustand } from './zustand.js';

const LEBEN = { commander: 40, predh: 40, paupercommander: 30, brawl: 25, competitivebrawl: 25, standardbrawl: 25, tlr: 25 };
// In diesen Formaten spielt man zu mehreren: Der erste Mulligan ist kostenlos, und auch der Startspieler zieht in Zug 1.
const MEHRSPIELER = ['commander', 'predh', 'paupercommander', 'brawl', 'standardbrawl', 'oathbreaker'];

/** Das letzte Testspiel bleibt erhalten, solange das Deck unverändert ist. */
let letztes = null;

/** Das Fenster für Zuschauer. gemeldet: wird aufgerufen, wenn es auf- oder zugeht */
const stream = { offen: false, gezeigt: false, gemeldet: () => {} };
mtg.beiStream((offen) => {
  const zu = stream.offen && !offen;
  stream.offen = offen;
  stream.gezeigt = false;
  stream.gemeldet();
  if (zu) melde(tr('Das Stream-Fenster ist zu. Zur Sicherheit bleibt dieses Fenster in Aufnahmen unsichtbar, bis du Brewbinder neu startest.'));
});
function zeigeImStream(was) {
  if (!stream.offen || (!was && !stream.gezeigt)) return;
  stream.gezeigt = Boolean(was);
  mtg.stream('zeige', was);
}
async function schalteStream() {
  if (stream.offen) return versuche(() => mtg.stream('schliessen'));
  if (!(await versuche(() => mtg.stream('oeffnen')))) return undefined;
  if (localStorage.getItem('streamhinweis')) return melde(tr('Das Stream-Fenster ist offen. Dieses Fenster hier ist in Aufnahmen jetzt unsichtbar.'), 'gut');
  const d = dialog(tr('Das Stream-Fenster ist offen'), h('div', { class: 'inhalt' },
    h('p', {}, tr('Es zeigt den Zuschauern dein Spiel, aber deine Handkarten nur von hinten. Du spielst hier im Hauptfenster ganz normal weiter.')),
    h('ol', {}, h('li', {}, tr('Füge in OBS eine „Fensteraufnahme“ hinzu und wähle „Brewbinder Stream“.')),
      h('li', {}, tr('Lass das Stream-Fenster offen. Es darf hinter anderen Fenstern liegen.')),
      h('li', {}, tr('Schau vor dem ersten Stream kurz in die OBS-Vorschau, ob wirklich das richtige Fenster zu sehen ist.'))),
    h('p', { class: 'leise' }, tr('Damit deine Karten nicht aus Versehen im Stream landen, ist dieses Hauptfenster jetzt in Aufnahmen und Screenshots unsichtbar. Das bleibt so, bis du Brewbinder neu startest.')),
    h('div', { class: 'knoepfe' }, h('button', { class: 'haupt', onclick: () => d.zu() }, tr('Verstanden')))), { beimSchliessen: () => localStorage.setItem('streamhinweis', '1') });
  return undefined;
}

const kartenzahl = (n) => mehrzahl(n, tr('Karte'), tr('Karten'));
const VERLAUFSTEXT = {
  zug: (e) => tr`Zug ${e.zug}`,
  mulligan: () => 'Mulligan',
  ziehe: (e) => tr`${kartenzahl(e.n)} gezogen`,
  spiele: (e) => tr`${e.name} gespielt`,
  bewege: (e) => (e.ziel ? `${e.name ?? kartenzahl(1)} → ${ZONENNAME[e.ziel]}` : tr`${e.name} entfernt`),
  token: (e) => tr`${e.n}× ${e.name} erzeugt`,
  einsatz: (e) => tr`${e.name} geopfert`,
  mische: () => tr('Bibliothek gemischt'),
  mahle: (e) => tr`${kartenzahl(e.n)} gemillt`,
  angesehen: (e) => tr`${kartenzahl(e.n)} angesehen`,
};

export async function zeigeSpiel(ziel, deckId) {
  const daten = await versuche(() => mtg.dienst('testspiel', deckId));
  if (!daten) return zustand.gehe('deck', deckId);
  const kennung = JSON.stringify([daten.id, daten.format, daten.karten.map((k) => [k.id, k.anzahl, k.zone, k.druck])]);
  if (letztes?.kennung !== kennung) {
    letztes = { kennung, spiel: new Testspiel(daten.karten, { leben: LEBEN[daten.format] ?? 20, kommandeurformat: MEHRSPIELER.includes(daten.format) }), autotap: true };
  }
  const { spiel } = letztes;
  const { bildVon, grossbild } = kartenansicht(spiel);
  const knoten = new Map();
  const gewaehlt = new Set(); // Karten, die nach dem Mulligan unter die Bibliothek sollen
  let anlegen = null; // uid der Ausrüstung oder Aura, für die gerade eine Kreatur gesucht wird
  let gezogen = null; // uid der Karte, die gerade gezogen wird
  let menuetasten = new Map(); // Taste → Aktion, solange ein Menü offen ist
  let poolVorher = {};
  let griff = { x: 0, y: 0 }; // Abstand der Maus zur Kartenmitte beim Ziehen
  const vorratsknoten = new Map();

  // ---------- Grundgerüst ----------

  const kopf = h('header', { class: 'spielkopf' });
  const reihen = { Creature: h('div', { class: 'reihe' }), andere: h('div', { class: 'reihe' }), Land: h('div', { class: 'reihe' }) };
  const frei = h('div', { class: 'freie' });
  const flaeche = h('div', { class: 'feldflaeche' }, Object.values(reihen), frei);
  const aufraeumen = h('button', { class: 'aufraeumen', title: tr('Alle Karten zurück in die Reihen legen'), onclick: () => raeumeAuf() }, tr('Aufräumen'), taste('O'));
  const feld = h('section', { class: 'spielfeld', 'aria-label': ZONENNAME.feld }, flaeche);
  const vorrat = h('section', { class: 'vorrat', 'aria-label': tr('Treasure, Clue und andere Tokens') });
  const pool = h('div', { class: 'manapool', role: 'group', 'aria-label': tr('Mana-Pool') });
  const hinweis = h('div', { class: 'spielhinweis', role: 'status' });
  const knoepfe = h('div', { class: 'knoepfe' });
  const hand = h('section', { class: 'spielhand', 'aria-label': ZONENNAME.hand });
  const stapel = h('section', { class: 'spielstapel' });
  const gross = h('div', { class: 'spielvorschau', 'aria-hidden': 'true', hidden: true });
  // Wie groß die Karte erscheint, die beim Darüberfahren in der Mitte aufgeht. Bleibt für alle Spiele gemerkt.
  const GROESSE = { min: 35, max: 100, normal: 70 };
  const gemerkt = Number(localStorage.getItem('spielkartengroesse'));
  const regler = h('input', { type: 'range', min: GROESSE.min, max: GROESSE.max, step: 5, value: gemerkt >= GROESSE.min && gemerkt <= GROESSE.max ? gemerkt : GROESSE.normal, oninput: () => {
    localStorage.setItem('spielkartengroesse', regler.value);
    stelleGroesse();
    const o = spiel.stand.hand[0] ?? spiel.stand.feld[0] ?? spiel.stand.kommando?.[0];
    if (!o) return;
    clearTimeout(warten);
    zeigeGross({ stelle: regler, o });
    warten = setTimeout(versteckeGross, 1500);
  } });
  const prozent = h('output', {});
  const stelleGroesse = () => {
    gross.style.setProperty('--gross', regler.value / 100);
    setze(prozent, `${regler.value} %`);
  };
  stelleGroesse();
  const groessenwahl = h('label', { class: 'groessenwahl', title: tr('So groß erscheint eine Karte, wenn du mit der Maus auf ihr stehen bleibst.') }, h('span', {}, tr('Große Karte'), prozent), regler);
  const verlauf = h('ol', { class: 'spielverlauf' });
  const menue = h('div', { class: 'spielmenue', popover: 'auto', role: 'menu' });
  const el = h('div', { class: 'testspiel' }, kopf,
    h('div', { class: 'tisch' }, h('div', { class: 'feldrahmen' }, feld, aufraeumen, vorrat), h('div', { class: 'spielleiste' }, pool, hinweis, knoepfe), h('div', { class: 'unten' }, stapel, hand)),
    h('aside', { class: 'spielseite' }, groessenwahl, h('h3', {}, tr('Verlauf')), verlauf), gross, menue);

  // ---------- Aktionen ----------

  const zurueck = () => {
    anlegen = null;
    gewaehlt.clear();
    if (!spiel.zurueck()) melde(tr('Es gibt nichts zum Zurücknehmen.'));
    zeichne();
  };
  const ziehe = (n = 1) => {
    if (spiel.ziehe(n) < n) melde(tr('Deine Bibliothek ist leer.'));
    zeichne();
  };
  const naechsterZug = () => {
    anlegen = null;
    if (!spiel.naechsterZug()) melde(tr('Deine Bibliothek ist leer.'));
    zeichne();
  };
  const neu = async () => {
    if (spiel.stand.phase === 'spiel' && !(await bestaetige(tr('Neues Testspiel'), tr('Das laufende Testspiel wird beendet und das Deck neu gemischt.'), tr('Neu starten'), 'haupt'))) return;
    spiel.neu();
    gewaehlt.clear();
    anlegen = null;
    knoten.clear();
    vorratsknoten.clear();
    zeichne();
  };

  /** ort: { pos, an } – wohin die Karte gezogen wurde */
  async function spiele(uid, seite = 0, zahlen = letztes.autotap, ort = {}) {
    const { o } = spiel.finde(uid);
    const f = spiel.seite(o, seite);
    let x = 0;
    if (zahlen && f.kosten?.includes('{X}')) {
      x = await frageZahl(tr`Wie groß ist X bei ${f.name}?`, tr('Spielen'), { wert: 0, min: 0 });
      if (x === null) return;
    }
    const weiteresLand = /\bLand\b/.test(f.typ) && spiel.stand.laender > 0;
    if (!spiel.spiele(uid, { seite, zahlen, x, ...ort })) {
      if (!(await bestaetige(tr('Nicht genug passendes Mana'), tr`Für ${f.name} reicht dein ungetapptes Mana nicht. Wenn du die Karte trotzdem spielst, wird nichts getappt.`, tr('Trotzdem spielen'), 'haupt'))) return;
      spiel.spiele(uid, { seite, zahlen: false, ...ort });
    }
    if (f.ritual) fliege(f.ritual, hand);
    if (weiteresLand) melde(tr('Das ist nicht dein erstes Land in diesem Zug.'));
    zeichne();
  }
  const spieleAus = (uid, anker, ort) => {
    const { o } = spiel.finde(uid);
    const wahl = spiel.spielbar(o);
    if (wahl.length < 2) return spiele(uid, 0, undefined, ort);
    return zeigeMenue(anker, wahl.map((i) => [spiel.seite(o, i).name, () => spiele(uid, i, undefined, ort)]));
  };
  const bewege = (uid, zone, optionen) => {
    const { o } = spiel.finde(uid);
    const gelandet = spiel.bewege(uid, zone, optionen);
    if (gelandet === 'kommando' && zone !== 'kommando') melde(tr`${spiel.seite(o).name} geht in die Kommandozone.`);
    zeichne();
  };
  const tue = (aktion) => () => {
    aktion();
    zeichne();
  };
  const raeumeAuf = tue(() => spiel.frei && spiel.raeumeAuf());
  const macheKreatur = (uid) => (spiel.finde(uid).o.kreatur ? tue(() => spiel.werdeKreatur(uid, null))() : kreaturDialog(spiel, uid, zeichne));

  /** Setzt ein Token ein: Treasure gibt Mana, Clue zieht eine Karte, Food gibt Leben. */
  async function setzeEin(uid) {
    const { o } = spiel.finde(uid);
    const { name, einsatz } = spiel.seite(o);
    if (!einsatz) return tappe(uid);
    if (!spiel.setzeEin(uid, letztes.autotap)) {
      if (!(await bestaetige(tr('Nicht genug passendes Mana'), tr`Für ${name} reicht dein ungetapptes Mana nicht. Wenn du das Token trotzdem einsetzt, wird nichts getappt.`, tr('Trotzdem einsetzen'), 'haupt'))) return undefined;
      spiel.setzeEin(uid, false);
    }
    if (einsatz.rest) melde(tr`Führe noch selbst aus: ${einsatz.rest}`);
    return zeichne();
  }
  const behalte = () => {
    if (!spiel.behalte([...gewaehlt])) return;
    gewaehlt.clear();
    zeichne();
  };
  const mulligan = () => {
    if (spiel.abzulegen >= 7) return;
    gewaehlt.clear();
    spiel.mulligan();
    zeichne();
  };

  /** Lässt Manasymbole von einem Element in den Pool fliegen. */
  function fliege(mana, von) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const a = von.getBoundingClientRect();
    [...mana].slice(0, 12).forEach((f, i) => {
      const ziel = pool.querySelector(`[data-farbe="${f}"] .symbol`)?.getBoundingClientRect();
      if (!ziel) return;
      const bild = symbol(f);
      bild.classList.add('flug');
      el.append(bild);
      const start = `translate(${a.left + a.width / 2 - 14}px, ${a.top + a.height / 2 - 14}px)`;
      bild.animate([{ transform: `${start} scale(0.5)`, opacity: 0 }, { transform: `${start} scale(1.4)`, opacity: 1, offset: 0.25 }, { transform: `translate(${ziel.left}px, ${ziel.top}px) scale(0.9)`, opacity: 1 }],
        { duration: 420, delay: i * 45, easing: 'cubic-bezier(0.3, 0, 0.2, 1)', fill: 'backwards' }).finished.finally(() => bild.remove());
    });
  }

  /** Tappt eine Karte. Liefert sie Mana, kommt es in den Pool; bei mehreren Farben fragt ein kleines Menü. */
  async function tappe(uid, ohneMana = false) {
    const { o } = spiel.finde(uid);
    const quelle = !o.getappt && !ohneMana && spiel.quelle(o);
    if (!quelle) return tue(() => spiel.tappe(uid))();
    const knopf = knopfVon(uid);
    const nimm = (ertrag) => {
      const krank = spiel.istKrank(o);
      fliege(ertrag, knopf);
      tue(() => spiel.tappe(uid, ertrag))();
      if (krank) melde(tr`${spiel.seite(o).name} ist erst seit diesem Zug im Spiel (Summoning Sickness).`);
    };
    if (quelle.variabel) {
      const n = await frageZahl(tr`Wie viel Mana gibt ${spiel.seite(o).name}?`, tr('Tappen'), { wert: spiel.werte(o)?.[0] ?? 1, min: 0 });
      if (n === null) return undefined;
      quelle.wahl = quelle.wahl.map((w) => w[0].repeat(n));
    }
    if (quelle.wahl.length === 1) return nimm(quelle.wahl[0]);
    return zeigeMenue(knopf, quelle.wahl.map((w, i) => [h('span', { class: 'mana' }, [...w].map(symbol)), () => nimm(w), String(i + 1)]), 'farbwahl');
  }

  // ---------- Menüs ----------

  /** eintraege: [Text, Aktion, Taste?], null für eine Trennlinie, false wird übergangen */
  function zeigeMenue(anker, eintraege, art = '') {
    const liste = eintraege.filter((e) => e !== false).map((e) => e && [e[0], () => {
      menue.hidePopover();
      e[1]();
    }, e[2]]);
    menuetasten = new Map(liste.filter((e) => e?.[2]).map((e) => [e[2].toLowerCase(), e[1]]));
    menue.className = `spielmenue ${art}`;
    setze(menue, liste.map((e) => (e ? h('button', { role: 'menuitem', onclick: e[1] }, h('span', {}, e[0]), e[2] && taste(e[2])) : h('hr'))));
    menue.showPopover();
    const a = anker.getBoundingClientRect();
    const m = menue.getBoundingClientRect();
    menue.style.left = `${Math.max(8, Math.min(innerWidth - m.width - 8, a.left))}px`;
    menue.style.top = `${a.bottom + m.height + 8 < innerHeight ? a.bottom + 4 : Math.max(8, Math.min(a.top - m.height - 4, innerHeight - m.height - 8))}px`;
    menue.querySelector('button')?.focus();
  }
  const wege = (uid, ausser) => [
    ausser !== 'hand' && [tr('Auf die Hand'), () => bewege(uid, 'hand'), 'H'],
    ausser !== 'feld' && [tr('Aufs Spielfeld'), () => bewege(uid, 'feld')],
    ausser !== 'feld' && [tr('Getappt aufs Spielfeld'), () => bewege(uid, 'feld', { getappt: true })],
    ausser !== 'feld' && [tr('Verdeckt aufs Spielfeld'), () => bewege(uid, 'feld', { verdeckt: true })],
    ausser !== 'friedhof' && [tr('In den Friedhof'), () => bewege(uid, 'friedhof'), 'G'],
    ausser !== 'exil' && [tr('Ins Exil'), () => bewege(uid, 'exil'), 'X'],
    [tr('Oben auf die Bibliothek'), () => bewege(uid, 'bibliothek')],
    [tr('Unter die Bibliothek'), () => bewege(uid, 'bibliothek', { unten: true }), 'B'],
    ausser !== 'kommando' && Boolean(spiel.finde(uid).o.kommandeur) && [tr('In die Kommandozone'), () => bewege(uid, 'kommando')],
  ];
  function kartenmenue(uid, anker) {
    const { o, zone } = spiel.finde(uid);
    const wahl = spiel.spielbar(o);
    if (zone !== 'feld') {
      const spielen = wahl.flatMap((i) => {
        const f = spiel.seite(o, i);
        const name = wahl.length > 1 ? ` (${f.name})` : '';
        return [[tr('Spielen') + name, () => spiele(uid, i)], !/\bLand\b/.test(f.typ) && [tr('Spielen, ohne Mana zu zahlen') + name, () => spiele(uid, i, false)]];
      });
      return zeigeMenue(anker, [...spielen, null, ...wege(uid, zone)]);
    }
    const { typ } = spiel.seite(o);
    const k = spiel.karte(o);
    const marke = (text, art, n, knopf) => [text, tue(() => spiel.marke(uid, art, n)), knopf];
    return zeigeMenue(anker, [
      [o.getappt ? tr('Enttappen') : tr('Tappen'), () => tappe(uid), 'T'],
      !o.getappt && spiel.quelle(o) !== null && [tr('Tappen ohne Mana'), () => tappe(uid, true)],
      /Creature|Vehicle/.test(typ) && marke(tr('+1/+1-Marke dazulegen'), '+1/+1', 1, '+'),
      /Creature|Vehicle/.test(typ) && marke(tr('-1/-1-Marke dazulegen'), '-1/-1', 1, '-'),
      /Planeswalker/.test(typ) && marke('Loyalty +1', 'Loyalty', 1, '+'),
      /Planeswalker/.test(typ) && marke('Loyalty −1', 'Loyalty', -1, '-'),
      [tr('Marken …'), () => markenDialog(spiel, uid, zeichne), 'M'],
      Boolean(spiel.seite(o).einsatz) && [tr('Opfern und einsetzen'), () => setzeEin(uid), 'E'],
      (Boolean(o.kreatur) || !/Creature/.test(typ)) && [o.kreatur ? tr('Keine Kreatur mehr') : tr('Wird zur Kreatur …'), () => macheKreatur(uid), 'W'],
      spiel.imVorrat(o) && [tr('Einzeln hinlegen'), tue(() => spiel.vereinzle([uid]))],
      spiel.imVorrat(o) && [tr('Alle einzeln hinlegen'), tue(() => spiel.vereinzle(spiel.vorrat().find((g) => g.alle.includes(o)).alle.map((x) => x.uid)))],
      /\b(Equipment|Aura|Fortification)\b/.test(typ) && [tr('Anlegen an …'), tue(() => (anlegen = uid)), 'A'],
      Boolean(o.an) && [tr('Lösen'), tue(() => spiel.legeAn(uid, null))],
      k.rueck && (Boolean(k.zweite) || k.seiten?.length > 1) && [tr('Umdrehen'), tue(() => spiel.wende(uid))],
      !o.token && [o.verdeckt ? tr('Aufdecken') : tr('Verdeckt hinlegen'), tue(() => spiel.verdecke(uid))],
      [tr('Token-Kopie erzeugen'), tue(() => spiel.kopiere(uid)), 'C'],
      null,
      ...(o.token ? [[tr('Token entfernen'), () => bewege(uid, 'friedhof'), 'G']] : wege(uid, 'feld')),
    ]);
  }
  const bibliotheksmenue = (anker) => zeigeMenue(anker, [
    [tr('Karte ziehen'), () => ziehe(), 'D'],
    [tr('Mehrere Karten ziehen …'), async () => {
      const n = await frageZahl(tr('Wie viele Karten ziehen?'), tr('Ziehen'), { wert: 2 });
      if (n) ziehe(n);
    }],
    [tr('Oberste Karten ansehen (Scry, Surveil) …'), async () => {
      const da = spiel.stand.bibliothek.length;
      if (!da) return melde(tr('Deine Bibliothek ist leer.'));
      const n = await frageZahl(tr('Wie viele Karten ansehen?'), tr('Ansehen'), { max: da });
      if (n) ansehenDialog(spiel, n, zeichne);
    }],
    [tr('Durchsuchen …'), () => oeffneZone('bibliothek'), 'F'],
    [tr('Karten millen …'), async () => {
      const n = await frageZahl(tr('Wie viele Karten millen?'), tr('Millen'));
      if (n) tue(() => spiel.mahle(n))();
    }],
    [tr('Mischen'), tue(() => spiel.mische()), 'S'],
  ]);
  const oeffneZone = (zone) => zonenDialog(spiel, zone, { bewege, spiele, zeichne });

  // ---------- Anzeige ----------

  // Große Karte in der Mitte, sobald die Maus kurz auf einer Karte ruht. Nach einem Klick oder einer Taste bleibt sie weg,
  // bis die Maus auf eine andere Karte kommt, sonst läge sie beim Spielen im Weg.
  let unterMaus = null; // Element der Karte unter der Maus
  let warten = 0;
  const versteckeGross = () => {
    clearTimeout(warten);
    gross.hidden = true;
    zeigeImStream(null);
  };
  function kartenstelle(ziel) {
    const stelle = ziel.closest?.('[data-uid], .ablage[data-zone]');
    if (!stelle) return null;
    if (stelle.dataset.zone) {
      const o = ['friedhof', 'exil'].includes(stelle.dataset.zone) && spiel.stand[stelle.dataset.zone].at(-1);
      return o ? { stelle, o, name: stelle.dataset.zone } : null;
    }
    const o = spiel.finde(Number(stelle.dataset.uid))?.o ?? (stelle.dataset.token && { token: daten.tokens.find((t) => t.name === stelle.dataset.token), seite: 0, marken: {} });
    return o && spiel.karte(o) ? { stelle, o, name: stelle.dataset.uid || stelle.dataset.token } : null;
  }
  function zeigeGross({ stelle, o }) {
    if (!stelle.isConnected) return;
    const gedruckt = Boolean(spiel.karte(o).druck);
    setze(gross, gedruckt && bildVon(o), grossbild(o)); // Das kleine Bild ist schon da und füllt die Zeit, bis das große geladen ist.
    platziereGross(gross, stelle);
    if (!stream.offen || stelle === regler) return;
    const karte = offeneKarte(spiel, o);
    zeigeImStream(karte && { karte, uid: o.uid ?? null, stelle: stelle.dataset.zone ?? stelle.dataset.token ?? null, groesse: regler.value / 100 });
  }
  el.addEventListener('mousemove', (e) => {
    // Beim Neuzeichnen meldet der Browser Bewegungen, obwohl die Maus steht.
    if (!e.movementX && !e.movementY) return;
    const fund = kartenstelle(e.target);
    if ((fund?.name ?? null) === unterMaus) return;
    unterMaus = fund?.name ?? null;
    clearTimeout(warten);
    if (!fund) warten = setTimeout(versteckeGross, 90);
    else if (gross.hidden) warten = setTimeout(zeigeGross, 260, fund);
    else zeigeGross(fund);
  });
  el.addEventListener('mouseleave', () => {
    unterMaus = null;
    versteckeGross();
  });
  el.addEventListener('pointerdown', versteckeGross);
  el.addEventListener('focusin', (e) => {
    if (e.target === regler) return;
    const fund = e.target.matches(':focus-visible') && kartenstelle(e.target);
    if (fund) zeigeGross(fund);
    else versteckeGross();
  });
  el.addEventListener('focusout', (e) => e.relatedTarget === regler || versteckeGross());

  function beiKlick(uid, knopf) {
    const { zone } = spiel.finde(uid);
    if (spiel.stand.phase === 'mulligan') {
      if (zone !== 'hand' || !spiel.abzulegen) return undefined;
      if (!gewaehlt.delete(uid) && gewaehlt.size < spiel.abzulegen) gewaehlt.add(uid);
      return zeichne();
    }
    if (anlegen) {
      if (zone === 'feld' && uid !== anlegen) spiel.legeAn(anlegen, uid);
      anlegen = null;
      return zeichne();
    }
    return zone === 'feld' ? tappe(uid) : spieleAus(uid, knopf);
  }

  /** Leuchtet auf der Hand, wenn das Mana reicht; Länder, solange noch keines gelegt ist. */
  function kannSpielen(o) {
    if (spiel.stand.phase !== 'spiel' || !(spiel.stand.hand.includes(o) || spiel.stand.kommando.includes(o))) return false;
    return spiel.spielbar(o).some((i) => (/\bLand\b/.test(spiel.seite(o, i).typ) ? !spiel.stand.laender : spiel.bezahlbar(o, i)));
  }

  function ziehen(ev, uid) {
    versteckeGross();
    gezogen = uid;
    const r = ev.currentTarget.getBoundingClientRect();
    griff = { x: ev.clientX - r.left - r.width / 2, y: ev.clientY - r.top - r.height / 2 };
    ev.dataTransfer.setData('text/plain', `karte:${uid}`);
    ev.dataTransfer.effectAllowed = 'move';
    // Das Bild am Mauszeiger ist ein eigenes Fenster von Windows und wäre in einer Bildschirmaufnahme zu sehen.
    const ruecken = stream.offen && !offeneKarte(spiel, spiel.finde(uid).o) && stapel.querySelector('.ruecken');
    if (ruecken) ev.dataTransfer.setDragImage(ruecken, ruecken.offsetWidth / 2, ruecken.offsetHeight / 2);
  }
  const knopfVon = (uid) => {
    const { o } = spiel.finde(uid);
    return (spiel.imVorrat(o) && vorratsknoten.get(o.token.name)?.knopf) || knoten.get(uid)?.knopf || vorrat;
  };

  /** Ein Element je Karte, damit Bilder beim Neuzeichnen nicht flackern. */
  function kartenknopf(o) {
    const f = spiel.seite(o);
    const schluessel = `${o.seite}|${Boolean(o.verdeckt)}`;
    let e = knoten.get(o.uid);
    if (e?.schluessel !== schluessel) {
      const { uid } = o;
      const marken = h('span', { class: 'marken' });
      const knopf = h('button', { class: 'spielkarte', draggable: 'true', daten: { uid }, onclick: () => beiKlick(uid, knopf), oncontextmenu: (ev) => {
        ev.preventDefault();
        if (spiel.stand.phase === 'spiel') kartenmenue(uid, knopf);
      }, ondragstart: (ev) => {
        // Vor dem Spiel lässt sich nur die Hand sortieren.
        if (spiel.stand.phase !== 'spiel' && spiel.finde(uid).zone !== 'hand') return ev.preventDefault();
        return ziehen(ev, uid);
      } }, h('span', { class: 'bild' }, o.verdeckt ? h('span', { class: 'ruecken' }) : bildVon(o)), marken);
      e = { schluessel, knopf, marken };
      knoten.set(uid, e);
    }
    e.knopf.classList.toggle('getappt', Boolean(o.getappt));
    e.knopf.classList.toggle('spielbar', kannSpielen(o));
    e.knopf.classList.toggle('gewaehlt', gewaehlt.has(o.uid) || anlegen === o.uid);
    const marken = Object.entries(o.marken);
    e.knopf.setAttribute('aria-label', [f.name, o.getappt && tr('getappt'), ...marken.map(([m, n]) => `${n}× ${m}`)].filter(Boolean).join(', '));
    const text = beschriftung(spiel, o);
    setze(e.marken, text.marken.map((m) => h('span', {}, m)), text.werte && h('span', { class: 'werte' }, text.werte));
    return e.knopf;
  }

  function zeichneFeld() {
    // Angelegte Karten schauen oben unter ihrer Kreatur hervor.
    const platz = ({ o, zusatz }) => {
      const p = h('div', { class: 'platz' }, zusatz.toReversed().map(kartenknopf), kartenknopf(o));
      p.classList.toggle('quer', Boolean(o.getappt));
      p.style.setProperty('--angelegt', zusatz.length);
      if (o.pos) {
        p.style.setProperty('--x', `${o.pos.x * 100}%`);
        p.style.setProperty('--y', `${o.pos.y * 100}%`);
      }
      return p;
    };
    const { frei: freie, ...plaetze } = ordneFeld(spiel);
    for (const [art, liste] of Object.entries(plaetze)) setze(reihen[art], liste.map(platz));
    setze(frei, freie.map(platz));
    aufraeumen.hidden = !spiel.frei;
  }

  /** Rechts am Rand: je Sorte ein Symbol mit Anzahl. Es zeigt, was das Deck erzeugt und was gerade da ist. */
  function zeichneVorrat() {
    const sorten = ordneVorrat(spiel, daten.tokens);
    vorrat.hidden = !sorten.length || spiel.stand.phase !== 'spiel';
    setze(vorrat, sorten.map(({ token: t, alle, bereit }) => {
      let e = vorratsknoten.get(t.name);
      if (!e) {
        const uid = () => Number(e.knopf.dataset.uid);
        const knopf = h('button', { class: 'bild', draggable: 'true', daten: { token: t.name }, onclick: () => setzeEin(uid()), oncontextmenu: (ev) => {
          ev.preventDefault();
          if (uid()) kartenmenue(uid(), knopf);
        }, ondragstart: (ev) => (uid() ? ziehen(ev, uid()) : ev.preventDefault()) }, t.druck ? kartenbild(t.druck, t.name, { groesse: 'art', seite: t.rueckseite ? 'back' : 'front', sofort: true }) : h('span', {}, t.name));
        e = { knopf, zahl: h('output'), zusatz: h('small') };
        e.weniger = h('button', { 'aria-label': tr`Ein Token weniger: ${t.name}`, onclick: () => bewege(uid(), 'friedhof') }, '−');
        e.el = h('div', { class: 'vorratsstueck' }, knopf, e.zahl, h('span', {}, e.weniger, h('strong', {}, t.name), h('button', { 'aria-label': tr`Ein Token mehr: ${t.name}`, onclick: tue(() => spiel.erzeugeToken(t)) }, '+')), e.zusatz);
        vorratsknoten.set(t.name, e);
      }
      // Ungetappte zuerst einsetzen.
      e.knopf.dataset.uid = (bereit[0] ?? alle[0])?.uid ?? '';
      e.knopf.disabled = !alle.length;
      e.weniger.disabled = !alle.length;
      e.knopf.setAttribute('aria-label', `${t.name}: ${alle.length}`);
      e.knopf.title = tr('Klick: einsetzen. Ziehen: als einzelne Karte hinlegen. Rechtsklick: alle Aktionen.');
      e.zahl.textContent = String(alle.length);
      e.zusatz.textContent = alle.length > bereit.length ? tr`${alle.length - bereit.length} getappt` : '';
      e.el.classList.toggle('leer', !alle.length);
      return e.el;
    }));
  }

  function zeichneHinweis() {
    const s = spiel.stand;
    if (s.phase === 'mulligan') {
      const laender = s.hand.filter((o) => spiel.karte(o).land).length;
      const n = spiel.abzulegen;
      return setze(hinweis, h('span', {}, h('strong', {}, tr('Starthand')), ` · ${mehrzahl(laender, tr('Land'), tr('Länder'))}`, n > 0 && ` · ${tr`Klicke ${kartenzahl(n)} an, die unter die Bibliothek sollen (${gewaehlt.size} von ${n})`}`),
        h('button', { class: 'haupt', disabled: gewaehlt.size !== n, onclick: behalte }, tr('Behalten'), taste('N')),
        h('button', { disabled: n >= 7, onclick: mulligan }, 'Mulligan', taste('M')));
    }
    if (anlegen) return setze(hinweis, h('span', {}, tr`Klicke auf die Karte, an die du ${spiel.seite(spiel.finde(anlegen).o).name} anlegen willst.`), h('button', { onclick: tue(() => (anlegen = null)) }, tr('Abbrechen')));
    return setze(hinweis, h('span', {}, tr`Mana verfügbar: ${spiel.freiesMana}`), h('span', { class: s.laender ? 'leise' : '' }, s.laender ? tr('Land gelegt') : tr('Noch kein Land gelegt')));
  }

  const zaehler = (art, name) => h('div', { class: 'zaehler' }, h('span', {}, name), h('button', { 'aria-label': tr`${name}: eins weniger`, title: tr('Mit Umschalttaste: 5'), onclick: (e) => tue(() => spiel.zaehler(art, e.shiftKey ? -5 : -1))() }, '−'), h('output', {}, String(spiel.stand[art])),
    h('button', { 'aria-label': tr`${name}: eins mehr`, title: tr('Mit Umschalttaste: 5'), onclick: (e) => tue(() => spiel.zaehler(art, e.shiftKey ? 5 : 1))() }, '+'));

  /** Je Farbe des Decks ein Feld mit − und +; andere Farben erscheinen, sobald Mana davon da ist. */
  function zeichnePool() {
    const { pool: mana, phase } = spiel.stand;
    const summe = Object.values(mana).reduce((a, b) => a + b, 0);
    setze(pool, [...'WUBRGC'].filter((f) => spiel.farben.includes(f) || mana[f]).map((f) => h('div', { class: `manafeld ${mana[f] ? 'voll' : ''} ${mana[f] > (poolVorher[f] ?? 0) ? 'neu' : ''}`, daten: { farbe: f } },
      h('button', { disabled: !mana[f], 'aria-label': tr`Ein Mana weniger: ${f}`, onclick: tue(() => spiel.aenderePool(f, -1)) }, '−'),
      h('span', { class: 'menge' }, symbol(f), h('output', {}, String(mana[f]))),
      h('button', { disabled: phase !== 'spiel', 'aria-label': tr`Ein Mana mehr: ${f}`, onclick: tue(() => spiel.aenderePool(f, 1)) }, '+'))),
    h('button', { class: 'leise', disabled: !summe, title: tr('Mana-Pool leeren'), onclick: tue(() => spiel.leerePool()) }, tr('Leeren'), taste('P')));
    poolVorher = { ...mana };
  }

  function zeichneKopf() {
    const s = spiel.stand;
    const laeuft = s.phase === 'spiel';
    setze(kopf,
      h('button', { class: 'leise', onclick: () => zustand.gehe('deck', deckId) }, tr('← Zum Deck')),
      h('strong', { class: 'spieltitel', title: daten.name }, daten.name),
      zaehler('leben', tr('Leben')), zaehler('gegner', tr('Gegner')), zaehler('gift', tr('Gift')), zaehler('energie', tr('Energie')), zaehler('erfahrung', tr('Erfahrung')),
      h('div', { class: 'knoepfe' },
        h('label', { class: 'haken', title: tr('Tappt beim Ausspielen von selbst passende Länder und andere Manaquellen.') }, h('input', { type: 'checkbox', checked: letztes.autotap, onchange: (e) => (letztes.autotap = e.target.checked) }), tr('Mana automatisch tappen')),
        h('button', { class: stream.offen ? 'an' : '', title: tr('Zweites Fenster für OBS: Zuschauer sehen dein Spiel, aber nicht deine Handkarten.'), onclick: schalteStream }, stream.offen ? tr('Stream-Fenster schließen') : tr('Stream-Fenster')),
        h('button', { onclick: neu }, tr('Neu starten')), h('button', { onclick: tastenDialog }, tr('Tasten'), taste('?'))));
    setze(knoepfe, h('span', { class: 'zug' }, laeuft ? tr`Zug ${s.zug}` : tr('Vor dem Spiel')),
      h('button', { disabled: !spiel.alt.length, onclick: zurueck }, tr('Rückgängig'), taste('Z')),
      h('button', { disabled: !laeuft, onclick: () => ziehe() }, tr('Ziehen'), taste('D')),
      h('button', { disabled: !laeuft, onclick: oeffneTokens }, 'Tokens', taste('K')),
      h('button', { disabled: !laeuft || !s.feld.some((o) => spiel.istTyp(o, 'Creature')), onclick: (e) => markenFuerAlle(e.currentTarget) }, tr('Marken für alle'), taste('J')),
      h('button', { disabled: !laeuft, onclick: tue(() => spiel.enttappeAlles()) }, tr('Alles enttappen'), taste('U')),
      h('button', { class: 'haupt', disabled: !laeuft, onclick: naechsterZug }, tr('Nächster Zug'), taste('N')));
  }
  const oeffneTokens = () => tokenDialog(spiel, daten.tokens, zeichne);
  const markenFuerAlle = (anker) => zeigeMenue(anker, MARKEN.slice(0, 2).map((m, i) => [tr`${m} auf alle Kreaturen`, tue(() => spiel.markeAlle(m, 1)), '+-'[i]]));

  /** Ablagestapel; Karten lassen sich darauf ziehen. */
  function zeichneStapel() {
    const s = spiel.stand;
    const laeuft = s.phase === 'spiel';
    const ablage = (zone, inhalt, klick, rechts = klick) => h('button', { class: 'ablage', daten: { zone }, disabled: !laeuft, onclick: (e) => klick(e.currentTarget), oncontextmenu: (e) => {
      e.preventDefault();
      rechts(e.currentTarget);
    } }, h('span', { class: 'bild' }, inhalt), h('span', {}, `${ZONENNAME[zone]} ${s[zone].length}`));
    const oberste = (zone) => s[zone].length > 0 && bildVon(s[zone].at(-1));
    setze(stapel,
      daten.karten.some((k) => k.zone === 'kommandeur') && h('div', { class: 'ablage kommando', daten: { zone: 'kommando' } }, h('div', { class: 'kommandokarten' }, s.kommando.map(kartenknopf)),
        h('span', {}, s.kommando.length ? `Commander Tax ${s.kommando.map((o) => 2 * o.gewirkt).join(' / ')}` : ZONENNAME.kommando)),
      h('div', { class: 'ablageplatz' }, ablage('bibliothek', s.bibliothek.length > 0 && h('span', { class: 'ruecken' }), () => ziehe(), bibliotheksmenue),
        h('button', { class: 'mehr', disabled: !laeuft, 'aria-label': tr('Bibliothek: alle Aktionen'), title: tr('Bibliothek: alle Aktionen'), onclick: (e) => bibliotheksmenue(e.currentTarget) }, '⋯')),
      ablage('friedhof', oberste('friedhof'), () => oeffneZone('friedhof')), ablage('exil', oberste('exil'), () => oeffneZone('exil')));
  }

  function zeichne() {
    const aktiv = Number(document.activeElement?.dataset?.uid);
    for (const uid of knoten.keys()) if (!spiel.finde(uid)) knoten.delete(uid);
    zeichneKopf();
    zeichnePool();
    zeichneFeld();
    zeichneVorrat();
    zeichneHinweis();
    zeichneStapel();
    setze(hand, spiel.stand.hand.map((o) => h('div', { class: 'platz' }, kartenknopf(o))));
    setze(verlauf, spiel.stand.verlauf.toReversed().map((e) => h('li', { class: e.art === 'zug' ? 'zug' : '' }, VERLAUFSTEXT[e.art](e))));
    if (aktiv) knoten.get(aktiv)?.knopf.focus({ preventScroll: true });
    versteckeGross();
    if (stream.offen) mtg.stream('stand', zuschauersicht(spiel, { name: daten.name, tokens: daten.tokens, verlaufstext: (e) => VERLAUFSTEXT[e.art](e) }));
  }
  stream.gemeldet = () => el.isConnected && zeichne();

  // ---------- Ziehen und Ablegen, Tastatur ----------

  const zoneVon = (e) => (hand.contains(e.target) ? 'hand' : feld.contains(e.target) || e.target === aufraeumen ? 'feld' : vorrat.contains(e.target) ? 'vorrat' : e.target.closest('[data-zone]')?.dataset.zone);
  /** Handkarte, vor der die gezogene Karte landet; null = ganz rechts. */
  const handstelle = (x) => {
    const plaetze = [...hand.children].map((p) => ({ uid: Number(p.firstChild.dataset.uid), r: p.getBoundingClientRect() }));
    return plaetze.find((p) => x < p.r.left + p.r.width / 2)?.uid ?? null;
  };
  const markiere = (vor) => [...hand.children].forEach((p, i, alle) => {
    p.classList.toggle('davor', vor !== undefined && Number(p.firstChild.dataset.uid) === vor);
    p.classList.toggle('dahinter', vor === null && i === alle.length - 1);
  });
  el.addEventListener('dragover', (e) => {
    const zone = zoneVon(e);
    markiere(gezogen && zone === 'hand' ? handstelle(e.clientX) : undefined);
    if (zone === 'hand' || (zone && spiel.stand.phase === 'spiel')) e.preventDefault();
  });
  el.addEventListener('dragleave', (e) => {
    if (!el.contains(e.relatedTarget)) markiere(undefined);
  });
  el.addEventListener('dragend', () => {
    gezogen = null;
    markiere(undefined);
  });
  el.addEventListener('drop', (e) => {
    const zone = zoneVon(e);
    const fund = spiel.finde(Number(e.dataTransfer.getData('text/plain').match(/^karte:(\d+)$/)?.[1]));
    if (!zone || !fund || (spiel.stand.phase !== 'spiel' && (zone !== 'hand' || fund.zone !== 'hand'))) return;
    e.preventDefault();
    const { uid } = fund.o;
    const { typ } = spiel.seite(fund.o);
    if (zone === 'vorrat') {
      if (fund.zone === 'feld' && fund.o.token?.vorrat) tue(() => spiel.legeZurueck(uid))();
      return;
    }
    if (zone === 'feld') {
      const r = flaeche.getBoundingClientRect();
      const pos = { x: (e.clientX - griff.x - r.left) / r.width, y: (e.clientY - griff.y - r.top) / r.height };
      const ziel = Number(e.target.closest('.spielkarte')?.dataset.uid);
      const an = ziel && ziel !== uid ? ziel : null;
      if (fund.zone === 'feld') {
        if (an && /\b(Equipment|Aura|Fortification)\b/.test(typ)) tue(() => spiel.legeAn(uid, an))();
        else tue(() => spiel.stelle(uid, pos))();
      } else if (fund.zone === 'hand' || fund.zone === 'kommando') spieleAus(uid, knoten.get(uid).knopf, an && /\bAura\b/.test(typ) ? { an } : { pos });
      else bewege(uid, 'feld', { pos });
      return;
    }
    if (zone === 'hand') {
      const vor = handstelle(e.clientX);
      markiere(undefined);
      if (fund.zone !== 'hand') bewege(uid, 'hand', { vor });
      else if (spiel.ordneHand(uid, vor)) zeichne();
      return;
    }
    if (zone === fund.zone || (zone === 'kommando' && !fund.o.kommandeur)) return;
    bewege(uid, zone);
  });
  /** Karte unter der Maus, sonst die mit dem Tastaturfokus. */
  const gemeint = () => {
    const uid = Number((el.querySelector('[data-uid]:hover') ?? document.activeElement?.closest?.('[data-uid]'))?.dataset.uid);
    return spiel.finde(uid);
  };
  /** Tasten für eine einzelne Karte; liefert false, wenn die Taste hier nichts bedeutet. */
  function kartentaste(k) {
    const fund = gemeint();
    if (!fund) return false;
    const { o: { uid, token }, zone } = fund;
    const aufFeld = zone === 'feld';
    const { typ } = spiel.seite(fund.o);
    const wege = { h: 'hand', g: 'friedhof', x: 'exil', b: 'bibliothek' };
    if (wege[k]) {
      if (wege[k] !== zone) bewege(uid, wege[k], { unten: k === 'b' });
    } else if (k === 't' && aufFeld) tappe(uid);
    else if ((k === '+' || k === '-') && aufFeld) {
      if (/Planeswalker/.test(typ)) tue(() => spiel.marke(uid, 'Loyalty', k === '+' ? 1 : -1))();
      else tue(() => spiel.marke(uid, k === '+' ? '+1/+1' : '-1/-1', 1))();
    } else if (k === 'm' && aufFeld) markenDialog(spiel, uid, zeichne);
    else if (k === 'e' && aufFeld) setzeEin(uid);
    else if (k === 'w' && aufFeld && (fund.o.kreatur || !/Creature/.test(typ))) macheKreatur(uid);
    else if (k === 'c' && aufFeld) tue(() => spiel.kopiere(uid))();
    else if (k === 'a' && aufFeld && !token && /\b(Equipment|Aura|Fortification)\b/.test(typ)) tue(() => (anlegen = uid))();
    else return false;
    return true;
  }
  const spieltasten = {
    n: naechsterZug, ' ': naechsterZug, d: () => ziehe(), u: tue(() => spiel.enttappeAlles()), k: oeffneTokens, p: tue(() => spiel.leerePool()), s: tue(() => spiel.mische()), f: () => oeffneZone('bibliothek'), o: raeumeAuf,
    j: () => {
      if (spiel.stand.feld.some((o) => spiel.istTyp(o, 'Creature'))) markenFuerAlle(knoepfe.children[4]);
    },
  };
  const beiTaste = (e) => {
    if (!el.isConnected) return document.removeEventListener('keydown', beiTaste);
    if (document.querySelector('dialog[open]') || e.target.closest?.('input:not([type=checkbox], [type=range]), select, textarea')) return undefined;
    const k = e.key.toLowerCase();
    const strg = e.ctrlKey || e.metaKey;
    if (menue.matches(':popover-open')) {
      if (strg || !menuetasten.has(k)) return undefined;
      menuetasten.get(k)();
      return e.preventDefault();
    }
    if (k === 'escape' && anlegen) tue(() => (anlegen = null))();
    else if (k === 'z' && !e.altKey) zurueck();
    else if (strg || e.altKey || e.repeat) return undefined;
    else if (k === '?') tastenDialog();
    else if (spiel.stand.phase === 'mulligan') {
      if (k === 'n' || k === ' ') behalte();
      else if (k === 'm') mulligan();
      else return undefined;
    } else if (!kartentaste(k)) {
      if (!spieltasten[k]) return undefined;
      spieltasten[k]();
    }
    return e.preventDefault();
  };
  document.addEventListener('keydown', beiTaste);

  setze(ziel, el);
  zeichne();
  return undefined;
}
