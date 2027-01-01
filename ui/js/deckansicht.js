// Die Arbeitsfläche für ein Deck. Wird für gespeicherte Decks und für frische Entwürfe aus dem Deckbauer benutzt.

import { tr, GEBIET } from './sprache.js';
import { mtg, h, setze, euro, zahl, prozent, kartenbild, mana, regeltext, symbol, melde, versuche, verzoegert, nurLetzte, mitVorschau, verbergeVorschau, warteAnzeige, mehrzahl, bestaetige, dialog } from './basis.js';
import { zustand, deckEintraege, GRUPPEN, gruppe } from './zustand.js';
import { zeigeDetail } from './detail.js';
import { oeffneAusgabewechsel } from './druckwahl.js';
import { kartenwahl } from './kartenwahl.js';
import { zeigeDruck } from './drucken.js';

const summe = (l) => l.reduce((s, k) => s + k.anzahl, 0);
let darstellung = 'liste';
let auswertungOffen = localStorage.getItem('auswertung') !== 'zu';

/**
 * deck: Ansicht aus dem Dienst; beiAenderung(deck): wird nach jeder Änderung aufgerufen und liefert die neu berechnete Ansicht.
 * vorschlaege: { kaufen, ausSammlung } aus dem Deckbauer oder null (dann auf Knopfdruck berechenbar)
 */
export function deckFlaeche(deck, { beiAenderung, vorschlaege = null, zusatz = null }) {
  const gruende = new Map((zusatz?.karten ?? []).filter((k) => k.grund).map((k) => [k.karte, k.grund]));
  const huelle = h('div', { class: 'deckflaeche' });
  const links = h('section', { class: 'deckliste', 'aria-label': tr('Deckliste') });
  const rechts = h('section', { class: 'deckseite', 'aria-label': tr('Auswertung') });
  let reiter = vorschlaege ? 'vorschlaege' : 'analyse';
  let kombos = zusatz?.kombos ?? null;
  let komboBracket = null; // Einstufung samt Combos; die Analyse allein kennt sie nicht.
  let komboFehler = null;
  let simulation = deck.analyse;

  // Jede Änderung merkt sich den Stand davor. Rückgängig machen ist selbst eine Änderung und füllt den anderen Stapel.
  const davor = [];
  const danach = [];
  const uebernimm = async (karten, { nach = davor } = {}) => {
    verbergeVorschau();
    const alt = deckEintraege(deck.karten);
    const neu = await versuche(() => beiAenderung({ ...deck, karten: deckEintraege(karten) }));
    if (!neu) return false;
    nach.push(alt);
    if (nach.length > 100) nach.shift();
    if (nach === davor && !springt) danach.length = 0;
    deck = neu;
    simulation = neu.analyse;
    zeichne();
    ladeKombosBald();
    return true;
  };
  let springt = false;
  const springe = async (von, nach) => {
    if (springt || !von.length) return;
    springt = true;
    const stand = von.pop();
    if (!(await uebernimm(stand, { nach }))) von.push(stand);
    springt = false;
    zeichneLinks();
  };
  const taste = (e) => {
    if (!huelle.isConnected) return document.removeEventListener('keydown', taste);
    const z = e.key.toLowerCase();
    if (!e.ctrlKey || e.altKey || !['z', 'y'].includes(z) || document.querySelector('dialog[open]') || e.target.closest('input:not([type="checkbox"]), textarea')) return;
    e.preventDefault();
    if (z === 'y' || e.shiftKey) springe(danach, davor);
    else springe(davor, danach);
  };
  const aendere = async (k, d) => {
    if (k.zone === 'kommandeur' && k.anzahl + d < 1 && !(await bestaetige(tr('Commander entfernen?'), tr`${k.name} wird aus diesem Deck entfernt. Deine Sammlung bleibt unverändert.`, tr('Entfernen')))) return false;
    return uebernimm(deck.karten.map((x) => (x === k ? { ...x, anzahl: x.anzahl + d } : x)).filter((x) => x.anzahl > 0));
  };
  const fuegeEin = (karte) => {
    const da = deck.karten.find((k) => k.karte === karte && k.zone === 'haupt');
    return da ? aendere(da, 1) : uebernimm([...deck.karten, { karte, zone: 'haupt', anzahl: 1 }]);
  };
  const verschiebe = (k, zone) => uebernimm(deck.karten.map((x) => (x === k ? { ...x, zone } : x))); // Gleiche Einträge fasst der Dienst zusammen.

  /** Macht eine Karte zum Commander. Steckt sie schon im Deck, wechselt ein Exemplar den Platz, sonst kommt sie dazu. */
  const setzeCommander = (karte) => {
    const da = ['haupt', 'side', 'vielleicht'].map((z) => deck.karten.find((k) => k.karte === karte && k.zone === z)).find(Boolean);
    return uebernimm([...deck.karten.map((k) => (k === da ? { ...k, anzahl: k.anzahl - 1 } : k)).filter((k) => k.anzahl > 0), { ...(da ?? { karte }), zone: 'kommandeur', anzahl: 1 }]);
  };
  const waehleCommander = () => {
    const passend = (k) => deck.karten.filter((x) => [...x.ident].every((f) => k.ident.includes(f))).length;
    // Zuerst die Karten, zu deren Farben das Deck am besten passt.
    const imDeck = [...new Map(deck.karten.filter((k) => k.kannFuehren).map((k) => [k.karte, k])).values()].map((k) => [k, passend(k)]).sort((a, b) => b[1] - a[1]).map(([k]) => k);
    const nimm = async (k) => {
      if (!(await setzeCommander(k.karte))) return;
      d.zu();
      melde(tr`${k.name} ist jetzt der Commander.`, 'gut');
    };
    const d = dialog(tr('Commander wählen'), h('div', { class: 'inhalt' },
      imDeck.length > 0 && [h('h3', {}, tr('Aus diesem Deck')), h('div', { class: 'gitter klein' }, imDeck.map((k) => h('button', { class: 'karte', title: k.name, onclick: () => nimm(k) }, h('span', { class: 'bild' }, kartenbild(k.druck, k.name)))))],
      kartenwahl({ titel: tr('Alle möglichen Commander'), laden: (text, nurSammlung) => mtg.dienst('kommandeure', { format: deck.format, nurSammlung, text }), beiWahl: nimm })), { breit: true });
  };

  /** danachZeige: Die Karte ist rechts geöffnet und soll dort gleich in der neuen Ausgabe erscheinen. */
  const wechsleAusgabe = (k, danachZeige = false) => {
    const auchBesitz = h('input', { type: 'checkbox' });
    const zeigeNeu = (neu) => danachZeige && zeigeImDeck({ ...k, druck: neu.druck, foil: neu.foil });
    return oeffneAusgabewechsel({
      karte: k.karte, name: k.name, start: k, felder: 'ausgabe', titel: tr('Artwork im Deck ändern'),
      zusatz: deck.id && deck.eigen > 0
        ? h('label', { class: 'haken' }, auchBesitz, tr('Diese Ausgabe besitze ich, auch in der Sammlung ändern'))
        : null,
      beiWahl: async (neu) => {
        if (!deck.id) {
          const n = Math.min(k.anzahl, Math.max(1, neu.anzahl));
          const jetzt = deck.karten.find((x) => x === k) ?? deck.karten.find((x) => x.karte === k.karte && x.zone === k.zone && x.druck === k.druck && x.foil === k.foil);
          const gut = await uebernimm(deck.karten.flatMap((x) => (x !== jetzt ? [x] : [{ ...x, anzahl: x.anzahl - n }, { ...x, anzahl: n, druck: neu.druck, foil: neu.foil, gewaehlt: true }])).filter((x) => x.anzahl > 0));
          if (gut) zeigeNeu(neu);
          return gut;
        }
        const r = await versuche(() => mtg.dienst('deckAusgabe', deck.id, { karte: k.karte, druck: k.druck, foil: k.foil, zone: k.zone }, neu, auchBesitz.checked));
        if (!r) return false;
        deck = r;
        davor.length = danach.length = 0; // Die neue Ausgabe ist schon gespeichert, das lässt sich hier nicht zurückdrehen.
        zeichne();
        if (deck.eigen && auchBesitz.checked) await zustand.ladeSammlung();
        zeigeNeu(neu);
        return true;
      },
    });
  };
  const zeigeImDeck = (k) => zeigeDetail(k.karte, { druck: k.druck, foil: k.foil, wechsleArtwork: () => wechsleAusgabe(k, true) });

  // ---------- linke Seite: Karten ----------

  const zaehler = (k) => h('span', { class: 'zaehler' }, h('button', { 'aria-label': tr`${k.name}: eine weniger`, onclick: () => aendere(k, -1) }, '−'), h('span', {}, k.anzahl), h('button', { 'aria-label': tr`${k.name}: eine mehr`, onclick: () => aendere(k, 1) }, '+'));
  const zonenwahl = (k) => h('select', { class: 'zone', title: tr('Verschieben'), 'aria-label': tr`${k.name} verschieben`, onchange: (e) => verschiebe(k, e.target.value) }, zonen().map(([z, t]) => h('option', { value: z, selected: z === k.zone }, t)));
  const zeile = (k) => {
    const el = h('div', { class: `deckzeile ${k.fehlt ? 'fehlt' : ''}` },
      zaehler(k),
      mitVorschau(h('button', { class: 'kartenname', onclick: () => zeigeImDeck(k) }, h('span', {}, k.name), gruende.has(k.karte) && h('small', {}, gruende.get(k.karte))), k.druck),
      k.fehlt > 0 ? h('span', { class: 'marke warn', title: tr`Davon besitzt du ${k.besitz}` }, tr`fehlt ${k.fehlt}× · ${euro(k.preis)}`) : k.woanders > 0 && k.besitz - k.woanders < k.anzahl ? h('span', { class: 'marke', title: tr`Steckt in: ${k.orte.join(', ')}` }, k.orte.length === 1 ? tr`in „${k.orte[0]}“` : tr`in ${k.orte.length} Decks`) : null,
      h('button', { class: `ausgabe ${k.foil !== 'normal' ? 'foiltext' : ''}`, title: tr`${k.setName}, Nr. ${k.nr}\nEdition, Artwork oder Foil ändern`, onclick: () => wechsleAusgabe(k) }, `${k.set.toUpperCase()}${k.foil === 'normal' ? '' : k.foil === 'foil' ? ' Foil' : ' Etched'}`),
      mana(k.kosten),
      zonenwahl(k));
    return el;
  };
  const kachel = (k) => h('div', { class: 'deckkachel' }, mitVorschau(h('button', { class: `karte ${k.fehlt ? 'fehlt' : ''} ${k.foil !== 'normal' ? 'foil' : ''}`, 'aria-label': k.name, onclick: () => { verbergeVorschau(); zeigeImDeck(k); } },
    h('span', { class: 'bild' }, kartenbild(k.druck, k.name),
      k.fehlt > 0 ? h('span', { class: 'foilmarke warn' }, tr('fehlt')) : k.foil !== 'normal' && h('span', { class: 'foilmarke' }, k.foil === 'foil' ? 'Foil' : 'Etched'))), k.druck), h('div', { class: 'unterbild' }, zaehler(k), zonenwahl(k)));
  const zonen = () => {
    const f = zustand.format(deck.format);
    return [f.kommandeur && ['kommandeur', 'Commander'], ['haupt', tr('Maindeck')], f.side !== 0 && ['side', 'Sideboard'], ['vielleicht', 'Maybeboard']].filter(Boolean);
  };
  const block = (titel, karten) => karten.length > 0 && h('div', { class: 'block' }, h('h3', {}, titel, h('span', {}, summe(karten))),
    h('div', { class: darstellung === 'bilder' ? 'gitter klein' : '' }, karten.sort((a, b) => a.mw - b.mw || a.name.localeCompare(b.name)).map(darstellung === 'bilder' ? kachel : zeile)));

  function sucheFeld() {
    const liste = h('div', { class: 'vorschlagsliste', tabindex: -1, hidden: true });
    const suche = nurLetzte();
    let nurSammlung = true;
    const los = (text) => {
      if (text.trim().length < 2) return (liste.hidden = true);
      suche(() => mtg.dienst('suche', text, { format: deck.format, nurSammlung }), (treffer) => {
        setze(liste, ...(treffer.length ? treffer.map((k) => mitVorschau(h('button', { class: 'zeile', onclick: async () => {
          if (await fuegeEin(k.karte)) melde(tr`${k.name} hinzugefügt.`, 'gut');
        } }, h('span', {}, h('strong', {}, k.deutsch ?? k.name), h('small', {}, k.deutsch ? k.name : k.typ)), h('span', { class: 'hat' }, k.besitz === null ? '' : k.besitz ? `${k.besitz}×` : euro(k.preis))), k.druck)) : [h('p', { class: 'leise' }, nurSammlung ? tr('Nicht in deiner Sammlung. Haken entfernen, um alle Karten zu durchsuchen.') : tr('Keine legale Karte gefunden.'))]));
        liste.hidden = !el.contains(document.activeElement);
      });
    };
    const feld = h('input', { type: 'search', placeholder: tr('Karte zum Deck hinzufügen'), 'aria-label': tr('Karte zum Deck hinzufügen'), onfocus: () => los(feld.value), oninput: verzoegert(() => los(feld.value)) });
    // Die Treffer verdecken die Deckliste, deshalb verschwinden sie, sobald man woanders hinklickt.
    const el = h('div', { class: 'decksuche', onfocusout: (e) => { if (!el.contains(e.relatedTarget)) liste.hidden = true; } }, feld, h('label', { class: 'haken' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { nurSammlung = e.target.checked; los(feld.value); } }), tr('nur aus meiner Sammlung')), liste);
    return el;
  }

  /** Zählt Maindeck samt Commander. Commander-Formate brauchen genau diese Zahl, alle anderen mindestens. */
  const kartenzahl = () => {
    const { groesse, kommandeur } = zustand.format(deck.format);
    const n = summe(deck.karten.filter((k) => k.zone === 'haupt' || k.zone === 'kommandeur'));
    return { n, groesse, fehlen: Math.max(0, groesse - n), zuViel: kommandeur ? Math.max(0, n - groesse) : 0 };
  };
  const zaehlleiste = () => {
    const { n, groesse, fehlen, zuViel } = kartenzahl();
    const neben = [['side', 'Sideboard'], ['vielleicht', 'Maybeboard']].map(([z, t]) => [summe(deck.karten.filter((k) => k.zone === z)), t]).filter(([m]) => m);
    return h('div', { class: 'zaehlleiste' },
      h('p', { role: 'status' }, h('strong', {}, n > groesse && !zuViel ? mehrzahl(n, tr('Karte'), tr('Karten')) : tr`${n} von ${groesse} Karten`),
        fehlen > 0 && h('span', { class: 'warn' }, fehlen === 1 ? tr('Es fehlt noch 1 Karte') : tr`Es fehlen noch ${fehlen} Karten`), zuViel > 0 && h('span', { class: 'warn' }, zuViel === 1 ? tr('1 Karte zu viel') : tr`${zuViel} Karten zu viel`),
        neben.map(([m, t]) => h('span', { class: 'leise' }, `${t}: ${m}`))),
      h('div', { class: 'zaehlknoepfe' },
        h('div', { class: 'umschalter' }, h('button', { disabled: !davor.length || springt, title: tr('Rückgängig (Strg+Z)'), 'aria-label': tr('Rückgängig'), onclick: () => springe(davor, danach) }, '↶'), h('button', { disabled: !danach.length || springt, title: tr('Wiederholen (Strg+Y)'), 'aria-label': tr('Wiederholen'), onclick: () => springe(danach, davor) }, '↷')),
        h('div', { class: 'umschalter', role: 'group', 'aria-label': tr('Darstellung') }, [['liste', tr('Liste')], ['bilder', tr('Bilder')]].map(([w, t]) => h('button', { 'aria-pressed': String(darstellung === w), onclick: () => { darstellung = w; zeichneLinks(); } }, t)))));
  };

  // Was man außer dem Deck noch auf dem Tisch braucht. Bei vielen Tokens stehen erst die da, die am meisten Karten erzeugen.
  let alleTokens = false;
  const tokenleiste = () => {
    if (!deck.tokens.length) return '';
    const viele = deck.tokens.length > 7 && !alleTokens;
    return h('div', { class: 'tokenleiste' },
      h('h3', {}, tr('Diese Tokens brauchst du'), h('span', {}, deck.tokens.length), h('button', { class: 'link', onclick: () => zeigeDruck({ titel: deck.name, karten: deck.karten, tokens: deck.tokens, start: 'tokens' }) }, tr('Tokens drucken'))),
      h('div', {}, (viele ? deck.tokens.slice(0, 6) : deck.tokens).map((t) => {
        const chip = h('span', { class: 'tokenchip' }, t.druck && kartenbild(t.druck, '', { groesse: 'art', seite: t.rueckseite ? 'back' : 'front' }),
          h('span', {}, h('strong', {}, t.sta === null ? t.name : `${t.name} ${t.sta}/${t.wid}`), h('small', { title: t.durch.join(', ') }, t.durch.join(', '))));
        return t.druck ? mitVorschau(chip, t.druck, t.rueckseite ? 'back' : 'front') : chip;
      }), viele && h('button', { onclick: () => {
        alleTokens = true;
        zeichneLinks();
      } }, tr`${deck.tokens.length - 6} weitere`)));
  };

  const inhaltLinks = h('div');
  function zeichneLinks() {
    const zone = (z) => deck.karten.filter((k) => k.zone === z);
    const haupt = zone('haupt');
    const nachGruppe = Map.groupBy(haupt, gruppe);
    const fehlend = deck.karten.filter((k) => k.fehlt && k.zone !== 'vielleicht');
    const kosten = fehlend.reduce((s, k) => s + (k.preis ?? 0) * k.fehlt, 0);
    const { fehlen, zuViel } = kartenzahl();
    const fehler = fehlen || zuViel ? deck.fehler.slice(1) : deck.fehler; // Die Kartenzahl ist immer der erste Punkt und steht schon in der Zählleiste.
    const legal = !deck.fehler.length;
    setze(inhaltLinks, zaehlleiste(),
      (legal || fehler.length > 0 || fehlend.length > 0) && h('div', { class: `pruefung ${legal ? 'gut' : 'warn'}` }, fehler.length
        ? [h('strong', {}, tr('Noch nicht spielbereit')), h('ul', {}, fehler.slice(0, 8).map((f) => h('li', {}, f)), fehler.length > 8 && h('li', {}, tr`und ${fehler.length - 8} weitere`))]
        : legal && h('strong', {}, `Legal in ${zustand.format(deck.format).name}`),
      fehlend.length > 0 && h('p', {}, tr`${mehrzahl(fehlend.reduce((s, k) => s + k.fehlt, 0), tr('Karte fehlt'), tr('Karten fehlen'))} in deiner Sammlung, zusammen ca. ${euro(kosten)}. `, h('button', { class: 'link', onclick: () => versuche(async () => {
        await mtg.kopieren(fehlend.map((k) => `${k.fehlt} ${k.name}`).join('\n'));
        melde(tr('Einkaufsliste kopiert. Du kannst sie bei Cardmarket als Wunschliste einfügen.'), 'gut');
      }) }, tr('Einkaufsliste kopieren')))),
      tokenleiste(),
      block('Commander', zone('kommandeur')) || (zustand.format(deck.format).kommandeur && h('div', { class: 'block' }, h('h3', {}, 'Commander'),
        h('div', { class: 'ohnecommander' }, h('p', {}, tr('Dieses Deck hat noch keinen Commander.')), h('button', { class: 'haupt', onclick: waehleCommander }, tr('Commander wählen'))))),
      ...GRUPPEN.map(([, t]) => t).concat(tr('Weitere')).map((t) => block(t, nachGruppe.get(t) ?? [])).filter(Boolean),
      block('Sideboard', zone('side')) || '', block('Maybeboard', zone('vielleicht')) || '',
    );
  }

  // ---------- rechte Seite: Auswertung ----------

  const balken = (titel, wert, max, text, soll = null) => h('div', { class: 'balken' }, h('span', { class: 'bt' }, titel),
    h('span', { class: 'bahn' }, h('span', { class: 'fuell', stil: { width: `${max ? Math.min(100, (100 * wert) / max) : 0}%` } }), soll !== null && h('span', { class: 'soll', stil: { left: `${Math.min(100, (100 * soll) / max)}%` } })), h('span', { class: 'bw' }, text));

  function analyse() {
    const a = simulation;
    if (!a) return h('p', { class: 'leise' }, tr('Füge Karten hinzu, dann erscheint hier die Auswertung.'));
    const s = a.simulation;
    const bracket = komboBracket ?? a.bracket;
    const kurveMax = Math.max(...a.kurve, 1);
    const rollen = Object.entries(a.rollen).filter(([r, n]) => n > 0 && r !== 'land');
    const quellenMax = Math.max(...Object.values(a.quellen), ...Object.values(a.quellenSoll), 1);
    return h('div', {},
      h('div', { class: 'kennzahlen' }, [[a.laender, tr('Länder')], [a.schnittMw.toLocaleString(GEBIET, { maximumFractionDigits: 2 }), tr('Ø Manabetrag')], bracket && [bracket.stufe, tr('Bracket (mindestens)')]].filter(Boolean).map(([w, t]) => h('div', {}, h('strong', {}, w), h('span', {}, t)))),
      bracket?.gruende.length > 0 && h('p', { class: 'leise' }, tr`Bracket-Einstufung wegen: ${bracket.gruende.join(', ')}`),
      h('h3', {}, tr('Manakurve')),
      h('div', { class: 'kurve', role: 'img', 'aria-label': tr`Manakurve: ${a.kurve.map((n, i) => tr`${n} Karten mit Manabetrag ${i === 0 ? tr('0 bis 1') : i === 6 ? tr('7 oder mehr') : i + 1}`).join(', ')}` }, a.kurve.map((n, i) => h('div', {}, h('span', {}, n), h('i', { stil: { height: `${(90 * n) / kurveMax}px` } }), h('b', {}, i === 0 ? '0–1' : i === 6 ? '7+' : i + 1)))),
      a.ident && [h('h3', {}, tr('Manaquellen je Farbe')), [...a.ident].map((f) => balken(symbol(f), a.quellen[f], quellenMax, tr`${zahl(a.quellen[f])} (empfohlen ${a.quellenSoll[f]})`, a.quellenSoll[f])),
        h('p', { class: 'leise' }, tr('Der Strich zeigt, wie viele Manaquellen dieser Farbe das Deck haben sollte. Manarocks und Manadorks zählen als halbe Quelle.'))],
      h('h3', {}, tr('Rollen im Deck')), rollen.map(([r, n]) => balken(zustand.status.rollen[r], n, Math.max(...rollen.map(([, x]) => x)), n)),
      s && [h('h3', {}, tr('Goldfish-Test')), h('p', { class: 'leise' }, tr`${zahl(s.spiele)} simulierte Partien ohne Gegner, jeweils 7 Züge`),
        h('dl', { class: 'werteliste' }, [
          [tr('Starthand mit 2 bis 5 Ländern'), prozent(s.haltbar)], [tr('Mindestens 4 Manaquellen in Zug 4'), prozent(s.vierQuellen)], [tr('Handkarten mit fehlender Manafarbe in Zug 4'), prozent(s.farbprobleme)],
          [tr('Zu wenig Länder (höchstens 2 in Zug 4)'), prozent(s.duerre)], s.kommandeurZug && [tr('Commander im Schnitt in Zug'), s.kommandeurZug.toLocaleString(GEBIET, { maximumFractionDigits: 1 })],
        ].filter(Boolean).map(([t, w]) => h('div', {}, h('dt', {}, t), h('dd', {}, w))))],
      deck.analyse?.gameChanger.length > 0 && [h('h3', {}, 'Game Changer'), h('p', {}, deck.analyse.gameChanger.join(', '))]);
  }

  const exemplare = (karte, zone) => summe(deck.karten.filter((k) => k.karte === karte && k.zone === zone));
  const zielzone = (v) => (v.side ? 'side' : 'haupt');
  /** Die ersetzten Karten in der Ausgabe, die im Deck steckt. Das bleibt so, auch wenn sie es später verlassen. */
  const ausgabeImDeck = (e) => ({ ...e, druck: deck.karten.find((k) => k.karte === e.karte && k.zone === 'haupt')?.druck ?? e.druck });
  /** Merkt sich, ab wie vielen Exemplaren ein Vorschlag umgesetzt ist. Ob er es ist, sagt dann immer das Deck selbst. */
  const mitZiel = (v) => ({ ...v, ersetzt: v.ersetzt.map(ausgabeImDeck), ziel: exemplare(v.karte, zielzone(v)) + (v.eingebaut ? 0 : v.anzahl) });
  const imDeck = (v) => exemplare(v.karte, zielzone(v)) >= v.ziel;
  if (vorschlaege) vorschlaege = { ...vorschlaege, kaufen: vorschlaege.kaufen.map(mitZiel) };
  const mitAnzahl = (n, name) => (n > 1 ? `${n}× ${name}` : name);

  const frageTausch = (v, raus) => {
    const seite = (art, titel, druck, text) => h('figure', { class: art }, kartenbild(druck, text, { sofort: true }), h('figcaption', {}, h('small', {}, titel), text));
    const weg = raus.filter((r) => !r.da);
    return bestaetige(tr('Karten tauschen?'), [
      h('div', { class: 'tauschfrage' }, raus.map((r) => seite(r.da ? 'raus' : 'raus weg', tr('Raus'), r.druck, mitAnzahl(r.da, r.name))), h('span', { class: 'pfeil', 'aria-hidden': 'true' }, '→'), seite('rein', tr('Rein'), v.druck, mitAnzahl(v.anzahl, v.name))),
      weg.length > 0 && h('p', { class: 'leise' }, tr`Nicht mehr im Deck: ${weg.map((r) => r.name).join(', ')}`),
    ], tr('Tauschen'), 'haupt');
  };
  const tausche = async (v) => {
    const raus = v.ersetzt.map((r) => ({ ...r, da: Math.min(r.anzahl, exemplare(r.karte, 'haupt')) }));
    if (raus.length && !(await frageTausch(v, raus))) return;
    const karten = deck.karten.map((k) => ({ ...k }));
    const zone = zielzone(v);
    for (const r of raus) {
      let offen = r.da;
      for (const k of karten.filter((x) => x.karte === r.karte && x.zone === 'haupt')) {
        const n = Math.min(offen, k.anzahl);
        k.anzahl -= n;
        offen -= n;
      }
    }
    const da = karten.find((k) => k.karte === v.karte && k.zone === zone);
    if (da) da.anzahl += v.anzahl;
    else karten.push({ karte: v.karte, anzahl: v.anzahl, zone });
    gruende.set(v.karte, v.grund);
    if (!(await uebernimm(karten.filter((k) => k.anzahl > 0)))) return;
    const { n, groesse } = kartenzahl();
    const zuViel = v.side ? 0 : Math.max(0, Math.min(v.anzahl - raus.reduce((s, r) => s + r.da, 0), n - groesse));
    melde(zuViel ? tr`${v.name} ist drin. Entferne noch ${mehrzahl(zuViel, tr('Karte'), tr('Karten'))}.` : tr`${v.name} ist im Deck.`, 'gut');
  };
  const vorschlagZeile = (v) => {
    const drin = imDeck(v);
    const bild = (art, titel, { karte, druck, name }) => mitVorschau(h('button', { class: `minibild ${art}`, 'aria-label': tr`${name} ansehen`, onclick: () => { verbergeVorschau(); zeigeDetail(karte, { druck }); } }, kartenbild(druck, name), titel && h('small', {}, titel)), druck);
    const tausch = v.ersetzt.length > 0;
    return h('li', { class: drin ? 'drin' : '' },
      h('div', { class: `paar ${v.ersetzt.length > 1 ? 'viele' : ''}` }, v.ersetzt.map((r) => bild('raus', tr('Raus'), r)), tausch && h('span', { class: 'pfeil', 'aria-hidden': 'true' }, '→'), bild('rein', tausch && tr('Rein'), v)),
      h('div', { class: 'aktion' }, h('span', {}, v.ausSammlung ? tr('vorhanden') : euro(v.preis === null ? null : v.preis * v.anzahl)), drin ? h('span', { class: 'marke gut' }, tr('im Deck')) : h('button', { onclick: () => tausche(v) }, tausch ? tr('Tauschen') : tr('Einbauen'))),
      h('div', { class: 'worte' }, h('strong', {}, mitAnzahl(v.anzahl, v.name)), tausch && h('small', {}, tr`statt ${v.ersetzt.map((r) => mitAnzahl(r.anzahl, r.name)).join(', ')}`), v.kombo && h('p', { class: 'kombo' }, v.kombo), v.grund && h('small', {}, v.grund)));
  };

  function vorschlagsliste() {
    const berechne = h('button', { class: vorschlaege ? '' : 'haupt', onclick: async () => {
      setze(rechtsInhalt, warteAnzeige(tr('Vorschläge werden berechnet …')));
      const r = await versuche(() => mtg.dienst('deckVorschlaege', { id: deck.id, format: deck.format, karten: deckEintraege(deck.karten) }));
      if (r) vorschlaege = { kaufen: r.kaufen.map(mitZiel), ausSammlung: r.ausSammlung.map((v) => mitZiel({ ...v, ausSammlung: true })), hinweise: r.hinweise };
      zeichneRechts();
    } }, vorschlaege ? tr('Für den aktuellen Stand neu berechnen') : tr('Vorschläge berechnen'));
    if (!vorschlaege) return h('div', {}, h('p', {}, tr('Vergleicht dein Deck mit echten Decks und zeigt, welche Karten es besser machen: zuerst aus deiner Sammlung, dann zum Kaufen.')), berechne);
    const teil = (titel, liste) => liste.length > 0 && [h('h3', {}, titel), h('ul', { class: 'vorschlaege' }, liste.map(vorschlagZeile))];
    const { kaufen, ausSammlung = [], hinweise = [] } = vorschlaege;
    const leer = !kaufen.length && !ausSammlung.length;
    return h('div', {}, hinweise.map((t) => h('p', { class: 'leise' }, t)), leer && h('p', {}, tr('Keine Verbesserung gefunden. Mit dieser Strategie ist das Deck bereits ausgereizt.')),
      teil(tr('Aus deiner Sammlung'), ausSammlung), teil(tr('Nicht in deiner Sammlung'), kaufen.filter((v) => !v.land && !v.side)), teil(tr('Länder zum Kaufen'), kaufen.filter((v) => v.land)), teil(tr('Sideboard zum Kaufen'), kaufen.filter((v) => v.side)), berechne);
  }

  /** Karte einer Combo als Bild, in der Ausgabe, die im Deck steckt. */
  const komboKarte = (k) => {
    const imDeck = deck.karten.find((x) => x.karte === k.karte && x.zone !== 'vielleicht');
    const { druck } = imDeck ?? k;
    return mitVorschau(h('button', { class: `karte ${imDeck ? '' : 'fremd'}`, 'aria-label': tr`${k.name} ansehen`, onclick: () => { verbergeVorschau(); zeigeDetail(k.karte, { druck }); } },
      h('span', { class: 'bild' }, kartenbild(druck, k.name)), h('small', { title: k.name }, k.deutsch ?? k.name), !imDeck && h('small', { class: 'warn' }, tr('nicht mehr im Deck'))), druck);
  };
  /** Sucht die Combos des aktuellen Stands. Läuft im Hintergrund, damit das Deck sofort da ist. */
  const neuesteKombos = nurLetzte();
  const ladeKombos = () => {
    komboFehler = null;
    return neuesteKombos(async () => {
      try {
        return await mtg.dienst('deckKombos', { format: deck.format, karten: deckEintraege(deck.karten) });
      } catch (f) {
        return { fehler: f.message };
      }
    }, (r) => {
      komboFehler = r.fehler ?? null;
      if (!r.fehler) {
        kombos = r.kombos;
        komboBracket = r.bracket;
      }
      zeichneRechtsRuhig();
    });
  };
  const ladeKombosBald = verzoegert(ladeKombos, 1200);

  const ablauf = (text) => h('ol', {}, text.split('\n').filter((t) => t.trim()).map((t) => h('li', {}, regeltext(t))));
  const komboListe = () => (komboFehler
    ? h('div', {}, h('p', {}, tr('Die Combos ließen sich nicht abrufen.')), h('p', { class: 'leise' }, komboFehler), h('button', { onclick: () => { ladeKombos(); zeichneRechts(); } }, tr('Noch einmal versuchen')))
    : kombos === null ? h('p', { class: 'leise' }, tr('Combos werden gesucht …'))
    : kombos.length
    ? h('ul', { class: 'kombos' }, kombos.map((k) => h('li', {},
      h('div', { class: 'kombokarten' }, k.karten.map(komboKarte)), k.weitere.length > 0 && h('small', {}, tr`dazu: ${k.weitere.join(', ')}`),
      h('p', {}, k.ergebnis.join(' · ')), h('details', {}, h('summary', {}, tr('Ablauf')), ablauf(k.text),
        k.offen > 0 && h('p', { class: 'leise' }, tr('Ein paar Schritte gibt es bisher nur auf Englisch.')),
        k.original && k.original !== k.text && h('details', {}, h('summary', {}, tr('Englisches Original')), ablauf(k.original))))))
    : h('p', { class: 'leise' }, tr('In diesem Deck steckt keine bekannte Combo.')));

  const rechtsInhalt = h('div', { class: 'reiterinhalt' });
  function zeichneRechts() {
    const reiterListe = [['vorschlaege', tr('Vorschläge')], ['analyse', tr('Analyse')], ['kombos', kombos ? `Combos (${kombos.length})` : 'Combos']];
    huelle.classList.toggle('zu', !auswertungOffen);
    const klappe = (auf) => {
      auswertungOffen = auf;
      localStorage.setItem('auswertung', auf ? 'offen' : 'zu');
    };
    // Ein Klick auf den offenen Reiter klappt die Auswertung zu, jeder Klick auf einen Reiter wieder auf.
    const waehle = (r) => {
      klappe(!auswertungOffen || r !== reiter);
      reiter = r;
      zeichneRechts();
    };
    setze(rechts, h('div', { class: 'reiter' }, reiterListe.map(([r, t]) => h('button', { 'aria-expanded': String(auswertungOffen && r === reiter), onclick: () => waehle(r) }, t)),
      h('button', { class: 'klappe', title: auswertungOffen ? tr('Zuklappen') : tr('Aufklappen'), 'aria-label': auswertungOffen ? tr('Zuklappen') : tr('Aufklappen'), onclick: () => { klappe(!auswertungOffen); zeichneRechts(); } }, auswertungOffen ? '▸' : '◂')), auswertungOffen && rechtsInhalt);
    if (auswertungOffen) setze(rechtsInhalt, { vorschlaege: vorschlagsliste, analyse, kombos: komboListe }[reiter]());
  }
  function zeichneRechtsRuhig() {
    const oben = rechts.scrollTop;
    zeichneRechts();
    rechts.scrollTop = oben;
  }
  function zeichne() {
    zeichneLinks();
    zeichneRechtsRuhig();
  }

  document.addEventListener('keydown', taste);
  links.append(inhaltLinks);
  huelle.append(links, rechts);
  zeichne();
  if (kombos === null && deck.karten.length) ladeKombos();
  return { el: huelle, suche: sucheFeld(), deck: () => deck };
}
