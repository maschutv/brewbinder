// Wie ein Spielstand aussieht, ohne Oberfläche: Ordnung auf dem Feld, Marken und die Sicht der Zuschauer im Stream-Fenster.

/** Jeder darf diese Karten sehen. */
const OFFEN = ['feld', 'friedhof', 'exil', 'kommando'];

/** Welche Seite des Kartenbilds zu sehen ist */
export const bildseite = (k, seite) => (k.rueckseite || (k.rueck && seite) ? 'back' : 'front');

/** Text auf der Karte: { marken: ['3× Charge'], werte: '4/4' oder null } */
export function beschriftung(spiel, o) {
  const marken = Object.entries(o.marken);
  const werte = !o.verdeckt && (o.token || o.kreatur || o.marken['+1/+1'] || o.marken['-1/-1']) ? spiel.werte(o) : null;
  return { marken: marken.filter(([m]) => !werte || (m !== '+1/+1' && m !== '-1/-1')).map(([m, n]) => (m === 'Loyalty' ? String(n) : `${n}× ${m}`)), werte: werte && werte.join('/') };
}

/**
 * Verteilt das Spielfeld auf Reihen: { Creature, andere, Land, frei }, je Platz { o, zusatz } mit den daran angelegten Karten.
 * Verdeckte Karten liegen bei den Kreaturen, sonst verriete die Reihe ihren Typ.
 */
export function ordneFeld(spiel) {
  const { feld } = spiel.stand;
  const aus = { Creature: [], andere: [], Land: [], frei: [] };
  const gezeigt = new Set();
  const daran = (o) => feld.filter((x) => x.an === o.uid && !gezeigt.has(x.uid)).flatMap((x) => {
    gezeigt.add(x.uid);
    return [x, ...daran(x)];
  });
  for (const o of feld) {
    if (o.an || spiel.imVorrat(o)) continue;
    const art = o.verdeckt || spiel.istTyp(o, 'Creature') ? 'Creature' : spiel.istTyp(o, 'Land') ? 'Land' : 'andere';
    aus[o.pos ? 'frei' : art].push({ o, zusatz: daran(o) });
  }
  // Gleiche Länder liegen nebeneinander, damit man die Farben auf einen Blick zählt.
  aus.Land.sort((a, b) => spiel.seite(a.o).name.localeCompare(spiel.seite(b.o).name));
  aus.frei.sort((a, b) => a.o.pos.z - b.o.pos.z); // Zuletzt Bewegtes liegt oben.
  return aus;
}

/** Sorten für den Vorrat am Rand: was das Deck erzeugt und was gerade da ist, als { token, alle, bereit } */
export function ordneVorrat(spiel, tokens) {
  const da = new Map(spiel.vorrat().map((g) => [g.token.name, g]));
  const sorten = [...new Map([...tokens.filter((t) => t.vorrat && t.deck), ...[...da.values()].map((g) => g.token)].map((t) => [t.name, t])).values()];
  return sorten.map((token) => ({ token, alle: da.get(token.name)?.alle ?? [], bereit: da.get(token.name)?.bereit ?? [] }));
}

// ---------- Für die Zuschauer ----------
// Das Stream-Fenster bekommt nur, was am Tisch jeder sehen dürfte. Von Hand, Bibliothek und verdeckten Karten verlässt
// weder Name noch Bild dieses Modul.

/** Eine Karte für die Zuschauer; null, wenn sie niemand sehen darf. */
export function offeneKarte(spiel, o) {
  if (!o || o.verdeckt || (!spiel.stand.feld.includes(o) && !OFFEN.some((z) => spiel.stand[z].includes(o)) && !(o.token && !o.uid))) return null;
  const k = spiel.karte(o);
  const f = spiel.seite(o);
  return { name: f.name, druck: k.druck ?? null, seite: bildseite(k, o.seite), ...(!k.druck && { typ: f.typ, text: f.text ?? k.text ?? '', farben: k.farben ?? '', werte: spiel.werte(o)?.join('/') ?? null }) };
}

const aufFeld = (spiel, o) => ({ uid: o.uid, getappt: Boolean(o.getappt), verdeckt: Boolean(o.verdeckt), karte: offeneKarte(spiel, o), ...beschriftung(spiel, o) });

/** Der ganze Spielstand für die Zuschauer. verlaufstext(eintrag) liefert den Text; einer Karte, die verborgen blieb, fehlt der Name. */
export function zuschauersicht(spiel, { name, tokens, verlaufstext }) {
  const s = spiel.stand;
  const platz = ({ o, zusatz }) => ({ ...aufFeld(spiel, o), pos: o.pos && { x: o.pos.x, y: o.pos.y }, zusatz: zusatz.map((x) => aufFeld(spiel, x)) });
  const feld = ordneFeld(spiel);
  const laeuft = s.phase === 'spiel';
  return {
    name, laeuft, zug: s.zug, leben: s.leben, gegner: s.gegner, gift: s.gift, energie: s.energie, erfahrung: s.erfahrung,
    pool: { ...s.pool }, farben: spiel.farben,
    feld: Object.fromEntries(Object.entries(feld).map(([art, liste]) => [art, liste.map(platz)])),
    vorrat: laeuft ? ordneVorrat(spiel, tokens).map(({ token, alle, bereit }) => ({ name: token.name, druck: token.druck ?? null, seite: token.rueckseite ? 'back' : 'front', anzahl: alle.length, getappt: alle.length - bereit.length })) : [],
    hand: s.hand.length,
    bibliothek: s.bibliothek.length,
    friedhof: { anzahl: s.friedhof.length, oben: offeneKarte(spiel, s.friedhof.at(-1)) },
    exil: { anzahl: s.exil.length, oben: offeneKarte(spiel, s.exil.at(-1)) },
    kommando: spiel.karten.some((k) => k.zone === 'kommandeur') ? s.kommando.map((o) => ({ ...aufFeld(spiel, o), tax: 2 * o.gewirkt })) : null,
    verlauf: s.verlauf.map((e) => ({ zug: e.art === 'zug', text: verlaufstext(e.verborgen ? { ...e, name: null } : e) })),
  };
}
