// Spielstand des Testspiels, ohne Oberfläche. Bewusst ohne Regelzwang: Kosten, Enttappen und Marken laufen von selbst,
// alle Karteneffekte führt der Spieler aus. Deshalb funktioniert das Testspiel mit jeder Karte.

export const ZONEN = ['bibliothek', 'hand', 'feld', 'friedhof', 'exil', 'kommando'];
/** Zonen, in die kein Mitspieler sehen darf */
const VERDECKT = ['bibliothek', 'hand'];
const VERLAUF = 80;
const SCHRITTE = 60;
const KOSTENLOS = { quellen: [], pool: '', ueber: '' };
const leererPool = () => ({ W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 });

/** Kosten als Liste der Farbsymbole (je Symbol die möglichen Farben) und farbloser Rest. */
export function leseKosten(kosten, x = 0) {
  const symbole = [];
  let rest = 0;
  for (const [, s] of kosten.matchAll(/\{([^}]+)\}/g)) {
    if (/^\d+$/.test(s)) rest += Number(s);
    else if (s === 'X') rest += x;
    else if (/^\d+\/[WUBRG]$/.test(s)) rest += Number(s[0]);
    else {
      const farben = s.replace(/[^WUBRGC]/g, '');
      if (farben) symbole.push(farben);
      else rest++;
    }
  }
  return { symbole, rest };
}

/**
 * Womit wird bezahlt? quellen: [{ uid, wahl, farben, menge, opfer, pool }]
 * Liefert { quellen: uids zum Tappen, pool: verbrauchte Farben, ueber: übrig gebliebenes Mana der getappten Quellen } oder null.
 * Zuerst geht das Mana aus dem Pool weg; vielseitige Quellen und Treasures bleiben möglichst übrig.
 */
export function bezahle({ symbole, rest }, quellen) {
  const einheiten = quellen.toSorted((a, b) => Boolean(b.pool) - Boolean(a.pool) || Boolean(a.opfer) - Boolean(b.opfer) || a.farben.length - b.farben.length)
    .flatMap((q) => (q.wahl.length === 1 ? [...q.wahl[0]].map((farben) => ({ q, farben })) : Array.from({ length: q.menge }, () => ({ q, farben: q.farben }))));
  if (einheiten.length < symbole.length + rest) return null;
  const belegt = new Array(einheiten.length).fill(-1);
  const finde = (s, gesehen) => einheiten.some((e, i) => {
    if (gesehen.has(i) || ![...symbole[s]].some((f) => e.farben.includes(f))) return false;
    gesehen.add(i);
    if (belegt[i] >= 0 && !finde(belegt[i], gesehen)) return false;
    belegt[i] = s;
    return true;
  });
  if (!symbole.every((_, s) => finde(s, new Set()))) return null;
  const benutzt = new Set(einheiten.filter((_, i) => belegt[i] >= 0).map((e) => e.q));
  for (let offen = rest; offen > 0; offen--) {
    let i = einheiten.findIndex((e, n) => belegt[n] < 0 && (e.q.pool || benutzt.has(e.q)));
    if (i < 0) i = belegt.indexOf(-1);
    belegt[i] = symbole.length;
    benutzt.add(einheiten[i].q);
  }
  const farbeVon = (e, i) => [...(symbole[belegt[i]] ?? '')].find((f) => e.farben.includes(f)) ?? e.farben[0];
  let ueber = '';
  einheiten.forEach((e, i) => {
    if (belegt[i] >= 0 || e.q.pool || !benutzt.has(e.q)) return;
    // Mehrere Mana „einer beliebigen Farbe“ haben alle dieselbe Farbe.
    const schwester = einheiten.findIndex((x, n) => x.q === e.q && belegt[n] >= 0);
    ueber += e.q.wahl.length === 1 ? e.farben : farbeVon(einheiten[schwester], schwester);
  });
  return { quellen: [...benutzt].filter((q) => !q.pool).map((q) => q.uid), pool: einheiten.filter((e, i) => e.q.pool && belegt[i] >= 0).map((e) => e.farben).join(''), ueber };
}

export class Testspiel {
  /**
   * karten: [{ ...spielkarte, druck, rueck, anzahl, zone }]
   * kommandeurformat: erster Mulligan kostenlos, Karte in Zug 1
   */
  constructor(karten, { leben = 20, kommandeurformat = false, zufall = Math.random } = {}) {
    Object.assign(this, { karten, leben, kommandeurformat, zufall });
    /** Farben, die das Deck zum Bezahlen braucht, dazu farblos. */
    const kosten = karten.flatMap((k) => k.seiten.map((f) => f.kosten)).join('');
    this.farben = [...'WUBRG'].filter((f) => kosten.includes(f)).join('') + 'C';
    this.neu();
  }

  neu() {
    let uid = 0;
    const s = { zug: 0, phase: 'mulligan', mulligans: 0, leben: this.leben, gegner: this.leben, gift: 0, energie: 0, erfahrung: 0, laender: 0, verlauf: [], pool: leererPool() };
    for (const z of ZONEN) s[z] = [];
    this.karten.forEach((k, nr) => {
      for (let i = 0; i < k.anzahl; i++) s[k.zone === 'kommandeur' ? 'kommando' : 'bibliothek'].push({ uid: ++uid, nr, seite: 0, marken: {}, ...(k.zone === 'kommandeur' && { kommandeur: true, gewirkt: 0 }) });
    });
    s.uid = uid;
    this.stand = s;
    this.alt = [];
    this.mischeStapel();
    this.nimmOben(7);
  }

  // ---------- Hilfen ----------

  karte(o) {
    return o.token ?? this.karten[o.nr];
  }

  seite(o, n = o.seite) {
    if (o.token) return (n && o.token.zweite) || o.token;
    return this.karten[o.nr].seiten[n] ?? this.karten[o.nr].seiten[0];
  }

  finde(uid) {
    for (const zone of ZONEN) {
      const o = this.stand[zone].find((x) => x.uid === uid);
      if (o) return { o, zone };
    }
    return null;
  }

  istTyp(o, typ) {
    return (typ === 'Creature' && Boolean(o.kreatur)) || this.seite(o).typ.split(' — ')[0].includes(typ);
  }

  /** Merkt sich den Stand vor einer Aktion, damit man sie zurücknehmen kann. */
  merke() {
    this.alt.push(structuredClone(this.stand));
    if (this.alt.length > SCHRITTE) this.alt.shift();
  }

  zurueck() {
    if (!this.alt.length) return false;
    this.stand = this.alt.pop();
    return true;
  }

  notiere(art, werte = {}) {
    this.stand.verlauf.push({ art, zug: this.stand.zug, ...werte });
    if (this.stand.verlauf.length > VERLAUF) this.stand.verlauf.shift();
  }

  mischeStapel() {
    const b = this.stand.bibliothek;
    for (let i = b.length - 1; i > 0; i--) {
      const j = Math.floor(this.zufall() * (i + 1));
      [b[i], b[j]] = [b[j], b[i]];
    }
  }

  nimmOben(n) {
    const gezogen = this.stand.bibliothek.splice(0, n);
    this.stand.hand.push(...gezogen);
    return gezogen;
  }

  // ---------- Starthand ----------

  /** Karten, die nach dem Behalten unter die Bibliothek müssen. In Commander ist der erste Mulligan kostenlos. */
  get abzulegen() {
    return Math.min(7, Math.max(0, this.stand.mulligans - (this.kommandeurformat ? 1 : 0)));
  }

  mulligan() {
    this.merke();
    const s = this.stand;
    s.bibliothek.push(...s.hand.splice(0));
    s.mulligans++;
    this.mischeStapel();
    this.nimmOben(7);
    this.notiere('mulligan');
  }

  behalte(unten = []) {
    if (unten.length !== this.abzulegen) return false;
    this.merke();
    const s = this.stand;
    for (const uid of unten) s.bibliothek.push(...s.hand.splice(s.hand.findIndex((o) => o.uid === uid), 1));
    s.phase = 'spiel';
    this.beginneZug();
    return true;
  }

  // ---------- Zugablauf ----------

  beginneZug() {
    const s = this.stand;
    s.zug++;
    s.laender = 0;
    s.pool = leererPool();
    this.vergissErtrag();
    for (const o of s.feld) {
      if (!this.seite(o).bleibtGetappt) o.getappt = false;
      o.neu = false;
      if (o.kreatur?.bisZugende) o.kreatur = null;
      if (!o.verdeckt && /\bSaga\b/.test(this.seite(o).typ)) o.marken.Lore = (o.marken.Lore ?? 0) + 1;
    }
    this.notiere('zug');
    // Im Mehrspielerspiel zieht auch der Startspieler, im Duell nicht.
    return s.zug > 1 || this.kommandeurformat ? this.nimmOben(1).length > 0 : true;
  }

  /** Liefert false, wenn es nichts mehr zu ziehen gab. */
  naechsterZug() {
    this.merke();
    return this.beginneZug();
  }

  ziehe(n = 1) {
    this.merke();
    const gezogen = this.nimmOben(n).length;
    if (gezogen) this.notiere('ziehe', { n: gezogen });
    return gezogen;
  }

  // ---------- Mana ----------

  /** Ertrag einer Karte beim Tappen, auf die Farben des Decks beschränkt; null = kein Mana. */
  quelle(o) {
    const { mana } = this.seite(o);
    if (!mana || o.verdeckt) return null;
    let wahl = mana.wahl;
    if (mana.je) {
      const n = this.stand.feld.filter((x) => !x.verdeckt && new RegExp(`\\b${mana.je}\\b`, 'i').test(this.seite(x).typ)).length;
      if (!n) return null;
      wahl = wahl.map((w) => w.repeat(n));
    }
    const passend = wahl.filter((w) => [...w].every((f) => this.farben.includes(f)));
    if (passend.length) wahl = passend;
    return { uid: o.uid, wahl, farben: [...new Set(wahl.join(''))].join(''), menge: Math.max(...wahl.map((w) => w.length)), opfer: mana.opfer, variabel: mana.variabel };
  }

  /** Frisch gekommene Kreaturen ohne Haste dürfen noch nicht getappt werden. */
  istKrank(o) {
    return Boolean(o.neu) && this.istTyp(o, 'Creature') && !this.seite(o).eile;
  }

  /** Alles, womit man gerade bezahlen kann: der Pool und ungetappte Quellen. */
  quellen() {
    const pool = [...'CWUBRG'].filter((f) => this.stand.pool[f]).map((f) => ({ uid: `pool:${f}`, pool: true, farben: f, menge: this.stand.pool[f], wahl: [f.repeat(this.stand.pool[f])] }));
    return [...pool, ...this.stand.feld.flatMap((o) => (o.getappt || this.istKrank(o) ? [] : this.quelle(o) ?? []))];
  }

  get freiesMana() {
    return this.quellen().reduce((s, q) => s + q.menge, 0);
  }

  inPool(mana, vorzeichen = 1) {
    for (const f of mana) this.stand.pool[f] = Math.max(0, this.stand.pool[f] + vorzeichen);
  }

  /** Sobald Mana ausgegeben ist, lässt sich das Tappen einzelner Quellen nicht mehr zurücknehmen. */
  vergissErtrag() {
    for (const o of this.stand.feld) if (o.ertrag) o.ertrag = null;
  }

  aenderePool(farbe, n) {
    this.merke();
    this.inPool(farbe, n);
    if (n < 0) this.vergissErtrag();
  }

  leerePool() {
    this.merke();
    this.stand.pool = leererPool();
    this.vergissErtrag();
  }

  kosten(o, seite = o.seite, x = 0) {
    const k = leseKosten(this.seite(o, seite).kosten ?? '', x);
    if (o.kommandeur && this.finde(o.uid)?.zone === 'kommando') k.rest += 2 * o.gewirkt;
    return k;
  }

  bezahlbar(o, seite = o.seite, x = 0) {
    return bezahle(this.kosten(o, seite, x), this.quellen()) !== null;
  }

  // ---------- Karten bewegen ----------

  /** Nummern der Seiten, die man ausspielen kann. Bei Karten, die sich erst im Spiel umdrehen, ist das nur die vordere. */
  spielbar(o) {
    const k = this.karte(o);
    return ['modal_dfc', 'split', 'adventure'].includes(k.layout) ? k.seiten.map((_, i) => i) : [0];
  }

  /** Spielt eine Karte aus. zahlen: passende Quellen tappen; reicht das Mana nicht, passiert nichts. pos: Platz auf dem Feld, an: uid der Karte, an die eine Aura kommt */
  spiele(uid, { seite = 0, zahlen = true, x = 0, pos = null, an = null } = {}) {
    const { o, zone } = this.finde(uid);
    const f = this.seite(o, seite);
    const land = /\bLand\b/.test(f.typ);
    const zahlung = zahlen && !land ? bezahle(this.kosten(o, seite, x), this.quellen()) : KOSTENLOS;
    if (!zahlung) return false;
    this.merke();
    this.begleiche(zahlung);
    if (zone === 'kommando') o.gewirkt++;
    if (land) this.stand.laender++;
    const bleibt = !/\b(Instant|Sorcery)\b/.test(f.typ);
    // Karten mit Abenteuer gehen nach dem Abenteuer ins Exil und lassen sich von dort ausspielen.
    this.verschiebe(o, bleibt ? 'feld' : seite && this.karte(o).layout === 'adventure' ? 'exil' : 'friedhof', { seite: bleibt ? seite : 0, pos });
    if (an && bleibt) o.an = an;
    this.inPool(f.ritual ?? ''); // Dark Ritual und Ähnliches
    this.notiere('spiele', { name: f.name });
    return true;
  }

  begleiche(zahlung) {
    if (zahlung.pool || zahlung.quellen.length) this.vergissErtrag();
    this.inPool(zahlung.pool, -1);
    this.inPool(zahlung.ueber);
    for (const q of zahlung.quellen) {
      const quelle = this.finde(q).o;
      if (this.seite(quelle).mana.opfer) this.verschiebe(quelle, 'friedhof');
      else quelle.getappt = true;
    }
  }

  /** Opfert ein Token wie Clue oder Food für seine Wirkung. Liefert false, wenn das Mana nicht reicht. */
  setzeEin(uid, zahlen = true) {
    const { o } = this.finde(uid);
    const { kosten, ziehe, leben } = this.seite(o).einsatz;
    const zahlung = zahlen && kosten ? bezahle(leseKosten(kosten), this.quellen().filter((q) => q.uid !== uid)) : KOSTENLOS;
    if (!zahlung) return false;
    this.merke();
    this.begleiche(zahlung);
    this.notiere('einsatz', { name: this.seite(o).name });
    this.verschiebe(o, 'friedhof');
    this.nimmOben(ziehe);
    this.stand.leben += leben;
    return true;
  }

  entferne(o) {
    for (const zone of ZONEN) {
      const i = this.stand[zone].indexOf(o);
      if (i >= 0) this.stand[zone].splice(i, 1);
    }
    // Ausrüstung bleibt liegen, Auren gehen mit.
    for (const a of this.stand.feld.filter((x) => x.an === o.uid)) {
      a.an = null;
      if (/\bAura\b/.test(this.seite(a).typ)) this.verschiebe(a, 'friedhof');
    }
  }

  /** Liefert die Zone, in der die Karte landet: Commander gehen statt in Friedhof und Exil in die Kommandozone. */
  verschiebe(o, zone, { seite = 0, unten = false, getappt = false, verdeckt = false, pos = null, vor = null } = {}) {
    if (o.kommandeur && (zone === 'friedhof' || zone === 'exil')) zone = 'kommando';
    const vomFeld = this.stand.feld.includes(o);
    if (vomFeld && zone === 'feld') return zone;
    this.entferne(o);
    if (o.token && zone !== 'feld') return null;
    Object.assign(o, { seite, marken: {}, getappt: false, neu: false, an: null, verdeckt: verdeckt && zone === 'feld', ertrag: null, pos: null, kreatur: null });
    if (zone === 'feld') {
      if (pos) this.lege(o, pos);
      const f = this.seite(o);
      o.neu = true;
      o.getappt = getappt || (!verdeckt && Boolean(f.getappt));
      if (!verdeckt && /^\d+$/.test(f.loy ?? '')) o.marken.Loyalty = Number(f.loy);
      if (!verdeckt && /\bSaga\b/.test(f.typ)) o.marken.Lore = 1;
    }
    if (zone === 'bibliothek' && !unten) this.stand.bibliothek.unshift(o);
    else if (zone === 'hand') this.steckeEin(o, vor);
    else this.stand[zone].push(o);
    return zone;
  }

  bewege(uid, zone, optionen = {}) {
    const { o, zone: alt } = this.finde(uid);
    if (alt === zone && zone !== 'bibliothek') return alt;
    this.merke();
    const { name } = this.seite(o);
    const geheim = o.verdeckt || VERDECKT.includes(alt);
    const ziel = this.verschiebe(o, zone, optionen);
    // Verdeckte Wege (Hand in Bibliothek) stehen trotzdem im eigenen Verlauf; das Stream-Fenster lässt den Namen dann weg.
    this.notiere('bewege', { name, ziel, verborgen: geheim && (o.verdeckt || VERDECKT.includes(ziel)) });
    return ziel;
  }

  /** Steckt eine Karte auf der Hand vor eine andere; vor = null: ganz nach rechts. */
  steckeEin(o, vor = null) {
    const { hand } = this.stand;
    const i = hand.findIndex((x) => x.uid === vor);
    hand.splice(i < 0 ? hand.length : i, 0, o);
  }

  /** Sortiert eine Handkarte an eine andere Stelle. Liefert false, wenn sie schon dort liegt. */
  ordneHand(uid, vor = null) {
    const { hand } = this.stand;
    const i = hand.findIndex((o) => o.uid === uid);
    if (i < 0 || vor === uid || (hand[i + 1]?.uid ?? null) === vor) return false;
    this.merke();
    this.steckeEin(hand.splice(i, 1)[0], vor);
    return true;
  }

  // ---------- Spielfeld ----------

  /** pos: { x, y } als Mitte der Karte, jeweils als Anteil (0 bis 1) der Feldgröße */
  lege(o, pos) {
    const rund = (n) => Math.round(Math.min(1, Math.max(0, n)) * 1e4) / 1e4;
    Object.assign(o, { pos: { x: rund(pos.x), y: rund(pos.y), z: ++this.stand.uid }, einzeln: true });
  }

  /** Legt eine Karte an eine freie Stelle; angelegte Karten lösen sich dabei. */
  stelle(uid, pos) {
    this.merke();
    const { o } = this.finde(uid);
    o.an = null;
    this.lege(o, pos);
  }

  /** Legt ein Token wie Treasure zurück in den Vorrat am Rand. */
  legeZurueck(uid) {
    this.merke();
    Object.assign(this.finde(uid).o, { pos: null, einzeln: false, kreatur: null });
  }

  /** Nimmt Tokens aus dem Vorrat und legt sie einzeln in die Reihe. */
  vereinzle(uids) {
    this.merke();
    for (const uid of uids) this.finde(uid).o.einzeln = true;
  }

  get frei() {
    return this.stand.feld.some((o) => o.pos);
  }

  /** Alle Karten zurück in die Reihen, Treasure und Co. zurück in den Vorrat. */
  raeumeAuf() {
    this.merke();
    for (const o of this.stand.feld) Object.assign(o, { pos: null, einzeln: false });
  }

  /** Liegt das Token als Teil des Vorrats am Rand? */
  imVorrat(o) {
    return Boolean(o.token?.vorrat && !o.einzeln && !o.kreatur && !o.an && !Object.keys(o.marken).length && !this.stand.feld.some((x) => x.an === o.uid));
  }

  /** Gleiche Tokens im Vorrat zusammengefasst: [{ token, alle, bereit }]; bereit sind die ungetappten. */
  vorrat() {
    const gruppen = new Map();
    for (const o of this.stand.feld) {
      if (!this.imVorrat(o)) continue;
      const g = gruppen.get(o.token.name) ?? { token: o.token, alle: [], bereit: [] };
      gruppen.set(o.token.name, g);
      g.alle.push(o);
      if (!o.getappt) g.bereit.push(o);
    }
    return [...gruppen.values()];
  }

  /** Macht eine Karte zur Kreatur (Treasure, Land, Vehicle …); werte = null nimmt das zurück. */
  werdeKreatur(uid, werte) {
    this.merke();
    this.finde(uid).o.kreatur = werte;
  }

  /**
   * Tappt oder enttappt eine Karte. ertrag: Mana, das dabei in den Pool kommt.
   * Enttappen nimmt den Ertrag zurück, solange noch nichts davon ausgegeben ist.
   */
  tappe(uid, ertrag = '') {
    this.merke();
    const { o } = this.finde(uid);
    if (o.getappt) {
      if (o.ertrag) this.inPool(o.ertrag, -1);
      Object.assign(o, { getappt: false, ertrag: null });
      return;
    }
    this.inPool(ertrag);
    if (ertrag && this.seite(o).mana?.opfer) this.verschiebe(o, 'friedhof');
    else Object.assign(o, { getappt: true, ertrag: ertrag || null });
  }

  enttappeAlles() {
    this.merke();
    for (const o of this.stand.feld) Object.assign(o, { getappt: false, ertrag: null });
  }

  marke(uid, art, n) {
    this.merke();
    const { o } = this.finde(uid);
    const neu = Math.max(0, (o.marken[art] ?? 0) + n);
    if (neu) o.marken[art] = neu;
    else delete o.marken[art];
  }

  markeAlle(art, n) {
    this.merke();
    for (const o of this.stand.feld) if (this.istTyp(o, 'Creature')) o.marken[art] = (o.marken[art] ?? 0) + n;
  }

  wende(uid) {
    this.merke();
    const { o } = this.finde(uid);
    o.seite = 1 - o.seite;
  }

  verdecke(uid) {
    this.merke();
    const { o } = this.finde(uid);
    o.verdeckt = !o.verdeckt;
  }

  /** Legt Ausrüstung oder Aura an; anUid = null löst sie. */
  legeAn(uid, anUid) {
    if (uid === anUid) return;
    this.merke();
    const { o } = this.finde(uid);
    const ziel = anUid && this.finde(anUid).o;
    if (ziel?.an === uid) ziel.an = null;
    o.an = anUid;
  }

  /** Werte einer Kreatur samt +1/+1- und -1/-1-Marken; null, wenn sie nicht als Zahlen bekannt sind. */
  werte(o) {
    const { sta, wid } = o.kreatur ?? this.seite(o);
    if (!/^\d+$/.test(sta ?? '') || !/^\d+$/.test(wid ?? '')) return null;
    const plus = (o.marken['+1/+1'] ?? 0) - (o.marken['-1/-1'] ?? 0);
    return [Number(sta) + plus, Number(wid) + plus];
  }

  erzeugeToken(vorlage, n = 1, getappt = false) {
    this.merke();
    for (let i = 0; i < n; i++) this.stand.feld.push({ uid: ++this.stand.uid, token: vorlage, seite: 0, marken: {}, neu: true, getappt });
    this.notiere('token', { n, name: vorlage.name });
  }

  kopiere(uid) {
    const { o } = this.finde(uid);
    const k = this.karte(o);
    this.erzeugeToken(o.token ?? { ...this.seite(o), druck: k.druck, rueckseite: Boolean(k.rueck && o.seite) });
  }

  // ---------- Bibliothek und Zähler ----------

  mische() {
    this.merke();
    this.mischeStapel();
    this.notiere('mische');
  }

  mahle(n) {
    this.merke();
    const weg = this.stand.bibliothek.slice(0, n);
    for (const o of weg) this.verschiebe(o, 'friedhof');
    this.notiere('mahle', { n: weg.length });
  }

  /** plan: [{ uid, ziel: 'oben' | 'unten' | Zone }] für die angesehenen obersten Karten, in gewünschter Reihenfolge. */
  ordne(plan) {
    this.merke();
    const karten = plan.map((p) => ({ ...p, o: this.finde(p.uid).o }));
    for (const { o, ziel } of karten.filter((k) => k.ziel !== 'oben')) this.verschiebe(o, ziel === 'unten' ? 'bibliothek' : ziel, { unten: ziel === 'unten' });
    const oben = karten.filter((k) => k.ziel === 'oben').map((k) => k.o);
    this.stand.bibliothek = [...oben, ...this.stand.bibliothek.filter((o) => !oben.includes(o))];
    this.notiere('angesehen', { n: plan.length });
  }

  zaehler(art, n) {
    this.merke();
    this.stand[art] = art === 'leben' || art === 'gegner' ? this.stand[art] + n : Math.max(0, this.stand[art] + n);
  }
}
