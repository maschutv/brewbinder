// Dialog „Karten mit dem Handy scannen“: QR-Code zum Verbinden, daneben die Karten, die gerade hereinkommen.

import { tr } from './sprache.js';
import { mtg, h, setze, zahl, euro, kartenbild, dialog, melde, versuche, warteAnzeige, mehrzahl, bestaetige, mitVorschau, verbergeVorschau, auswahl } from './basis.js';
import { zustand, FOIL, SPRACHEN, nameAus } from './zustand.js';
import { oeffneAusgabewechsel } from './druckwahl.js';
import { zeigeWirkung } from './passung.js';

let empfaenger = null; // der gerade offene Dialog
mtg.beiHandyscan((stand) => empfaenger?.(stand));

function qrBild(zeilen) {
  const n = zeilen.length;
  const pfad = zeilen.flatMap((z, y) => [...z].map((p, x) => (p === '1' ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join('');
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${n + 8} ${n + 8}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', tr('QR-Code zum Verbinden'));
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', pfad);
  svg.append(p);
  return svg;
}

export async function oeffneScannen() {
  const verbinden = h('section', { class: 'verbinden' }, warteAnzeige(tr('Die Kartenerkennung wird vorbereitet …')));
  const status = h('p', { class: 'scanstatus', role: 'status' });
  const liste = h('ul', { class: 'scanliste' });
  const los = h('button', { class: 'haupt', onclick: uebernimm });
  const leeren = h('button', { class: 'leise', onclick: async () => {
    if (await bestaetige(tr('Liste leeren'), tr('Alle gescannten Karten aus dieser Liste entfernen? In deine Sammlung wurden sie noch nicht übernommen.'), tr('Liste leeren'))) zeichne(await mtg.handyscan('leeren'));
  } }, tr('Liste leeren'));
  const d = dialog(tr('Karten mit dem Handy scannen'), h('div', { class: 'scannen' }, verbinden, h('section', { class: 'gescannt' }, status, liste, h('div', { class: 'knoepfe' }, leeren, los))), { breit: true, beimSchliessen: () => {
    empfaenger = null;
    verbergeVorschau();
    mtg.handyscan('stoppen');
  } });

  const aendere = async (nr, neu) => {
    const stand = await versuche(() => mtg.handyscan('aendern', nr, neu));
    if (stand) zeichne(stand);
    return Boolean(stand);
  };
  const offen = (k) => !k.prueft && (!k.sicher || !k.spracheSicher);
  const zeile = (k, fraglich = offen(k)) => h('li', {},
    mitVorschau(kartenbild(k.druck, k.name, { groesse: 'thumb' }), k.druck),
    h('div', {},
      h('strong', {}, k.deutsch ?? k.name), k.deutsch && k.deutsch !== k.name && h('small', {}, k.name),
      h('span', {}, `${k.setName} · ${k.nummer} · ${nameAus(FOIL, k.foil)} · ${nameAus(SPRACHEN, k.sprache)} · ${euro(k.preis)}`),
      k.prueft ? h('small', {}, tr('Edition und Sprache werden verglichen …')) : fraglich && h('small', { class: 'warn' }, [!k.sicher && tr('Diese Karte gibt es mit demselben Bild in mehreren Editionen. Bitte kurz prüfen.'), !k.spracheSicher && tr('Die Sprache war nicht sicher zu erkennen.')].filter(Boolean).join(' '))),
    h('div', { class: 'scanknoepfe' },
      h('button', { class: fraglich ? 'pruefen' : '', onclick: () => oeffneAusgabewechsel({ karte: k.karte, name: k.name, start: { druck: k.druck, foil: k.foil, sprache: k.sprache, zustand: k.zustand, anzahl: 1 }, beiWahl: ({ druck, foil, sprache, zustand: z }) => aendere(k.nr, { druck, foil, sprache, zustand: z }) }) }, !fraglich ? tr('Ändern') : k.sicher ? tr('Sprache prüfen') : tr('Edition prüfen')),
      fraglich && h('button', { title: tr('Die Angaben stimmen so'), onclick: () => aendere(k.nr, { druck: k.druck, sprache: k.sprache }) }, tr('Stimmt')),
      h('span', { class: 'scanmenge' },
        h('button', { 'aria-label': tr`${k.name}: eine weniger`, onclick: () => aendere(k.nr, { anzahl: k.anzahl - 1 }) }, '−'), h('b', {}, zahl(k.anzahl)),
        h('button', { 'aria-label': tr`${k.name}: eine mehr`, onclick: () => aendere(k.nr, { anzahl: k.anzahl + 1 }) }, '+'))));

  const zeichne = (stand) => {
    const unklar = stand.karten.filter(offen).length;
    verbinden.classList.toggle('verbunden', stand.verbunden);
    setze(status, h('span', { class: stand.verbunden ? 'gut' : 'leise' }, stand.verbunden ? tr('Handy verbunden') : tr('Warte auf dein Handy')),
      stand.anzahl > 0 && ` · ${mehrzahl(stand.anzahl, tr('Karte'), tr('Karten'))} · ${euro(stand.karten.reduce((s, k) => s + (k.preis ?? 0) * k.anzahl, 0))}`,
      unklar > 0 && h('span', { class: 'warn' }, ` · ${tr`${unklar}× prüfen`}`));
    verbergeVorschau();
    setze(liste, stand.karten.length ? stand.karten.map((k) => zeile(k)) : h('li', { class: 'leer' }, h('p', { class: 'leise' }, tr('Hier erscheinen die gescannten Karten. In deine Sammlung kommen sie erst, wenn du unten auf „Übernehmen“ klickst.'))));
    los.disabled = !stand.anzahl;
    leeren.hidden = !stand.anzahl;
    los.textContent = stand.anzahl ? tr`${mehrzahl(stand.anzahl, tr('Karte'), tr('Karten'))} in die Sammlung übernehmen` : tr('In die Sammlung übernehmen');
  };

  async function uebernimm() {
    los.disabled = true;
    const r = await versuche(() => mtg.handyscan('uebernehmen'));
    if (!r) {
      los.disabled = false;
      return;
    }
    await zustand.ladeSammlung();
    melde(tr`${mehrzahl(r.karten, tr('Karte'), tr('Karten'))} zur Sammlung hinzugefügt.`, 'gut');
    d.zu();
    zeigeWirkung(r.wirkung);
  }

  const stand = await versuche(() => mtg.handyscan('stand'));
  if (stand) zeichne(stand);
  const wege = await versuche(() => mtg.handyscan('starten'));
  if (!d.el.open) return mtg.handyscan('stoppen');
  if (!wege) return setze(verbinden, h('p', { class: 'warn' }, tr('Das Scannen konnte nicht gestartet werden.')));
  empfaenger = zeichne;
  const code = h('div', { class: 'qr' });
  const adresse = h('p', { class: 'scanadresse' });
  const zeigeWeg = (i) => {
    setze(code, qrBild(wege[i].qr));
    setze(adresse, wege[i].adresse);
  };
  zeigeWeg(0);
  return setze(verbinden, code,
    h('p', { class: 'leise' }, tr('Ist die Seite auf deinem Handy noch offen? Dann verbindet sie sich gleich von selbst.')),
    h('ol', {},
      h('li', {}, tr('Richte die Kamera deines Handys auf den QR-Code und öffne den Link. Handy und PC müssen im selben WLAN sein.')),
      h('li', {}, tr('Beim ersten Mal warnt der Browser, dass er die Seite nicht kennt. Das ist dein eigener PC. iPhone: „Details einblenden“, dann „diese Website besuchen“. Android: „Erweitert“, dann „Weiter“.')),
      h('li', {}, tr('Auf „Kamera starten“ tippen und eine Karte nach der anderen in den Rahmen halten.'))),
    wege.length > 1 && h('label', { class: 'feld' }, h('span', {}, tr('Seite lädt nicht? Anderes Netz probieren:')), auswahl(wege.map((w, i) => [i, w.kurz]), 0, (i) => zeigeWeg(Number(i)), tr('Netz'))),
    h('details', {}, h('summary', {}, tr('Die Seite öffnet sich nicht')), h('p', {}, tr('Fragt Windows, ob Brewbinder ins Netzwerk darf, erlaube es für private Netzwerke. Kam die Frage schon und du hast abgelehnt, erlaubst du es in den Windows-Einstellungen unter „App durch die Firewall zulassen“.')), adresse));
}
