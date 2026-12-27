// Stimmung: Ein Artwork aus der eigenen Sammlung liegt hinter dem Kopf jeder Ansicht, und Karten kippen unter dem Mauszeiger.

import { h, bildAdresse } from './basis.js';
import { zustand } from './zustand.js';

const flaeche = document.getElementById('stimmung');
const inhalt = document.getElementById('inhalt');
const gemerkt = new Map(); // je Ansicht bleibt das Bild, solange das Programm offen ist
let gezeigt = null;

/** Zeigt das Artwork dieses Drucks; null blendet es aus. Lässt es sich nicht laden, bleibt der Hintergrund einfach dunkel. */
export function stimmung(druck) {
  if (druck === gezeigt) return;
  gezeigt = druck;
  const weg = () => {
    for (const alt of flaeche.querySelectorAll('img')) {
      if (alt === bild) continue;
      alt.classList.remove('da');
      setTimeout(() => alt.remove(), 700);
    }
  };
  const bild = druck && h('img', { src: bildAdresse(druck, 'art'), alt: '' });
  if (!bild) return weg();
  bild.addEventListener('load', () => {
    if (druck !== gezeigt) return bild.remove();
    weg();
    bild.classList.add('da');
  });
  bild.addEventListener('error', () => {
    bild.remove();
    if (druck === gezeigt) weg();
  });
  flaeche.append(bild);
}

/** Ein zufälliges Artwork aus den besonderen Karten der Sammlung. */
export function stimmungFuer(ansicht) {
  if (!gemerkt.has(ansicht)) {
    const besonders = zustand.sammlung.filter((k) => k.karte && ['rare', 'mythic'].includes(k.seltenheit));
    if (!besonders.length) return stimmung(null);
    gemerkt.set(ansicht, besonders[Math.floor(Math.random() * besonders.length)].druck);
  }
  stimmung(gemerkt.get(ansicht));
}

inhalt.addEventListener('scroll', () => (flaeche.style.opacity = String(Math.max(0, 1 - inhalt.scrollTop / 240))), { passive: true });

// Kippen: Der Zeiger bestimmt Neigung und Lichtpunkt, den Rest macht das Stylesheet.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.addEventListener('pointermove', (e) => {
    const bild = e.target.closest?.('.karte')?.querySelector('.bild');
    if (!bild) return;
    const r = bild.parentElement.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / Math.min(r.height, r.width * 1.4)));
    for (const [n, w] of [['--rx', `${(0.5 - y) * 14}deg`], ['--ry', `${(x - 0.5) * 16}deg`], ['--gx', `${x * 100}%`], ['--gy', `${y * 100}%`]]) bild.style.setProperty(n, w);
  }, { passive: true });
}
