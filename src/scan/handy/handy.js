// Läuft im Browser des Handys (Safari ab iOS 16, Chrome): schickt den Ausschnitt im Rahmen an den PC und zeigt, was erkannt wurde.

const $ = (id) => document.getElementById(id);
const T = JSON.parse($('texte').textContent);
const BREITE = 720; // Größe des gesendeten Ausschnitts; der Rahmen füllt davon ANTEIL
const HOEHE = 1000;
const ANTEIL = 0.8;
const ZOOM = [1, 2, 3];

const video = $('video');
const rahmen = $('rahmen');
const flaeche = document.createElement('canvas');
flaeche.width = BREITE;
flaeche.height = HOEHE;
const stift = flaeche.getContext('2d', { alpha: false });
let spur = null;
let zoom = 2; // Viele Handys stellen aus der Nähe nicht scharf. Mit Zoom bleibt die Karte weiter weg und trotzdem groß genug.
let geraeteZoom = 1;
let laeuft = false;
let zeigeBis = 0;

const text = (el, t) => { if (el.textContent !== t) el.textContent = t; };
text(document.querySelector('#start h1'), T.titel);
text(document.querySelector('#start p'), T.anleitung);
text($('los'), T.start);
text($('fototext'), T.foto);
$('licht').setAttribute('aria-label', T.licht);
$('weg').setAttribute('aria-label', T.loeschen);
$('mehr').setAttribute('aria-label', T.mehr);
const sprachtasten = [...document.querySelectorAll('#sprache button')];
const weitere = document.querySelector('#sprache select');
$('sprache').setAttribute('aria-label', T.kartensprache);
weitere.setAttribute('aria-label', T.weitere);
text(sprachtasten[0], T.auto);
for (const b of sprachtasten) if (T.sprachen[b.dataset.w]) b.setAttribute('aria-label', T.sprachen[b.dataset.w]);
weitere.append(new Option(T.mehrSprachen, ''), ...Object.entries(T.sprachen).filter(([w]) => !sprachtasten.some((b) => b.dataset.w === w)).map(([w, t]) => new Option(`${w.slice(0, 2).toUpperCase()}\u2003${t}`, w)));
weitere.options[0].disabled = true;

// ---------- Verbindung zum PC ----------

let letzte = null;
function zeige(s) {
  if (s.stand !== T.stand) location.reload();
  const { sprache } = s.einstellung;
  for (const b of sprachtasten) b.setAttribute('aria-pressed', String(b.dataset.w === sprache));
  const andere = !sprachtasten.some((b) => b.dataset.w === sprache);
  weitere.value = andere ? sprache : '';
  weitere.classList.toggle('an', andere);
  text($('summe'), `${s.karten} ${s.karten === 1 ? T.karte : T.karten}`);
  letzte = s.letzte;
  $('letzte').hidden = !letzte;
  // „Foil“ gehört zur zuletzt gescannten Karte.
  $('foil').setAttribute('aria-pressed', String(Boolean(letzte) && letzte.foil !== 'normal'));
  $('foil').disabled = !letzte?.foilWaehlbar;
  if (!letzte) return;
  const bild = `bild/${letzte.druck}`;
  if ($('bild').getAttribute('src') !== bild) $('bild').src = bild;
  text($('name'), letzte.deutsch ?? letzte.name);
  text($('edition'), `${letzte.sprache.toUpperCase()} · ${letzte.set.toUpperCase()} ${letzte.nummer} · ${letzte.setName}${letzte.foil === 'normal' ? '' : ` · ${T.foil}`}`);
  text($('unklar'), letzte.prueft ? '' : [!letzte.sicher && T.pruefen, !letzte.spracheSicher && T.spracheUnklar].filter(Boolean).join(' · '));
  text($('anzahl'), String(letzte.anzahl));
}

async function frage(weg, inhalt) {
  const a = await fetch(weg, { method: 'POST', body: inhalt, signal: AbortSignal.timeout(15000) });
  if (!a.ok) throw new Error(String(a.status));
  return a.json();
}
const aktion = (daten) => frage('aktion', JSON.stringify(daten)).then(zeige, () => text($('hinweis'), T.weg));

$('foil').onclick = () => letzte && aktion({ art: 'foil', nr: letzte.nr, wert: $('foil').getAttribute('aria-pressed') !== 'true' });
for (const b of sprachtasten) b.onclick = () => aktion({ art: 'sprache', wert: b.dataset.w });
weitere.onchange = () => aktion({ art: 'sprache', wert: weitere.value });
$('mehr').onclick = () => letzte && aktion({ art: 'mehr', nr: letzte.nr });
$('weg').onclick = () => letzte && aktion({ art: 'weg', nr: letzte.nr });
aktion({ art: 'stand' });
// Läuft die Kamera, meldet sich schon jedes Bild. Sonst zeigt diese Frage dem PC, dass die Seite noch offen ist.
setInterval(() => laeuft || document.hidden || aktion({ art: 'stand' }), 3000);

// ---------- Kamera ----------

/** Der Rahmen ist so groß, wie es die Fläche erlaubt. */
function passeRahmenAn() {
  const { width: b, height: h } = $('buehne').getBoundingClientRect();
  rahmen.style.width = `${Math.min(b * 0.74, ((h - 130) * 63) / 88)}px`;
}
addEventListener('resize', passeRahmenAn);

function setzeZoom(z) {
  zoom = z;
  const kann = spur?.getCapabilities?.().zoom;
  geraeteZoom = 1;
  if (kann && kann.max > 1) {
    geraeteZoom = Math.min(z, kann.max);
    spur.applyConstraints({ advanced: [{ zoom: Math.max(kann.min, geraeteZoom) }] }).catch(() => {
      geraeteZoom = 1;
      video.style.scale = String(zoom);
    });
  }
  video.style.scale = String(zoom / geraeteZoom);
  for (const b of $('zoom').querySelectorAll('[data-z]')) b.setAttribute('aria-pressed', String(Number(b.dataset.z) === z));
}
$('zoom').prepend(...ZOOM.map((z) => {
  const b = document.createElement('button');
  b.dataset.z = z;
  b.textContent = `${z}×`;
  b.onclick = () => setzeZoom(z);
  return b;
}));

/** Zeichnet den Ausschnitt um den Rahmen auf die Fläche. Rechnet zurück, was object-fit und Zoom mit dem Kamerabild machen. */
function schneideAus() {
  const buehne = $('buehne').getBoundingClientRect();
  const r = rahmen.getBoundingClientRect();
  const { videoWidth: vb, videoHeight: vh } = video;
  if (!vb) return false;
  const s = Math.max(buehne.width / vb, buehne.height / vh) * (zoom / geraeteZoom);
  const b = r.width / ANTEIL / s;
  const h = (b * HOEHE) / BREITE;
  const mx = vb / 2 + (r.left + r.width / 2 - buehne.left - buehne.width / 2) / s;
  const my = vh / 2 + (r.top + r.height / 2 - buehne.top - buehne.height / 2) / s;
  stift.fillStyle = '#000';
  stift.fillRect(0, 0, BREITE, HOEHE);
  stift.drawImage(video, mx - b / 2, my - h / 2, b, h, 0, 0, BREITE, HOEHE);
  return true;
}
const alsJpeg = (c) => new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88));

function rueckmeldung(s) {
  const jetzt = Date.now();
  if (s.art === 'neu') {
    zeigeBis = jetzt + 900;
    rahmen.classList.add('neu');
    setTimeout(() => rahmen.classList.remove('neu'), 160);
    navigator.vibrate?.(40);
  }
  rahmen.classList.toggle('da', s.art !== 'nichts' || jetzt < zeigeBis);
  text($('hinweis'), s.art !== 'nichts' || jetzt < zeigeBis ? `✓ ${s.letzte?.deutsch ?? s.letzte?.name ?? ''}` : T.halte);
}

async function schleife() {
  while (laeuft) {
    if (document.hidden || video.readyState < 2 || !schneideAus()) {
      await new Promise((r) => setTimeout(r, 200));
      continue;
    }
    try {
      const s = await frage('scan', await alsJpeg(flaeche));
      zeige(s);
      rueckmeldung(s);
      await new Promise((r) => setTimeout(r, 60));
    } catch {
      rahmen.classList.remove('da');
      text($('hinweis'), T.weg);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

let wach = null;
async function bleibWach() {
  wach = await navigator.wakeLock?.request('screen').catch(() => null);
}

async function oeffneKamera() {
  const strom = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
  [spur] = strom.getVideoTracks();
  spur.onended = () => (laeuft = false);
  video.srcObject = strom;
  await video.play();
  $('start').hidden = true;
  for (const id of ['rahmen', 'hinweis', 'zoom']) $(id).hidden = false;
  text($('hinweis'), T.halte);
  passeRahmenAn();
  setzeZoom(zoom);
  $('licht').hidden = !spur.getCapabilities?.().torch;
  bleibWach();
}

$('los').onclick = async () => {
  if (laeuft) return;
  text($('problem'), '');
  try {
    if (!navigator.mediaDevices) throw new Error('keine Kamera');
    await oeffneKamera();
    laeuft = true;
    schleife();
  } catch {
    text($('problem'), T.verboten);
  }
};
$('licht').onclick = () => {
  const an = $('licht').getAttribute('aria-pressed') !== 'true';
  spur.applyConstraints({ advanced: [{ torch: an }] }).then(() => $('licht').setAttribute('aria-pressed', String(an)), () => {});
};

// Safari beendet die Kamera, wenn die Seite länger im Hintergrund war.
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !spur) return;
  bleibWach();
  if (spur.readyState === 'ended') {
    laeuft = false;
    $('start').hidden = false;
  } else video.play().catch(() => {});
});

// ---------- Ohne Kamera im Browser: einzelne Fotos ----------

$('foto').onchange = async (e) => {
  const [datei] = e.target.files;
  e.target.value = '';
  if (!datei) return;
  text($('problem'), T.suche);
  try {
    const bild = await createImageBitmap(datei, { imageOrientation: 'from-image' });
    const c = document.createElement('canvas');
    // Die Karte soll fast das ganze Bild füllen; weggeschnitten wird nur, was nicht ins Seitenverhältnis passt.
    const f = Math.max(BREITE / bild.width, HOEHE / bild.height);
    c.width = BREITE;
    c.height = HOEHE;
    c.getContext('2d').drawImage(bild, (BREITE - bild.width * f) / 2, (HOEHE - bild.height * f) / 2, bild.width * f, bild.height * f);
    const s = await frage('scan?foto', await alsJpeg(c));
    zeige(s);
    text($('problem'), s.art === 'neu' ? `✓ ${s.letzte.deutsch ?? s.letzte.name}` : T.nichts);
  } catch {
    text($('problem'), T.weg);
  }
};
