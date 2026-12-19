// Kopfbereich einer Ansicht: bleibt beim Scrollen oben stehen und wird dabei kompakter.

import { h } from './basis.js';

export function kopfleiste(ziel, ...kinder) {
  const el = h('div', { class: 'kopfleiste' }, kinder);
  let gross = 0;
  let klein = 0;

  /** Was der Kopf kleiner wird, gleicht der Abstand darunter aus. So springt der Inhalt beim Umschalten nicht. */
  const passeAn = () => {
    const kompakt = ziel.scrollTop >= parseFloat(getComputedStyle(ziel).paddingTop) + gross - klein - 1;
    el.classList.toggle('klein', kompakt);
    el.style.marginBottom = kompakt ? `${gross - klein}px` : '';
    ziel.style.setProperty('--kopf', `${kompakt ? klein : gross}px`);
    ziel.style.setProperty('--kopf-klein', `${klein}px`);
  };
  const miss = () => {
    if (!el.isConnected) return beobachter.disconnect();
    const oben = ziel.scrollTop;
    el.style.marginBottom = '';
    el.classList.remove('klein');
    gross = el.getBoundingClientRect().height;
    el.classList.add('klein');
    klein = el.getBoundingClientRect().height;
    ziel.scrollTop = oben;
    passeAn();
    ziel.scrollTop = oben;
  };
  const beimScrollen = () => (el.isConnected ? passeAn() : ziel.removeEventListener('scroll', beimScrollen));
  const beobachter = new ResizeObserver(miss);
  beobachter.observe(el);
  ziel.addEventListener('scroll', beimScrollen, { passive: true });
  return el;
}
