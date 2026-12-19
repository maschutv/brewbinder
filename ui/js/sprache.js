// Sprache der Oberfläche. Das Wörterbuch kommt aus dem Programm (src/kern/en.json), bevor die übrigen Module ihre Texte anlegen.

const { sprache, woerter } = await window.mtg.sprache();

export const SPRACHE = sprache;
export const GEBIET = sprache === 'en' ? 'en-GB' : 'de-DE';

/** tr('Deck bauen') oder tr`${n} von ${m} Karten` (Schlüssel im Wörterbuch: "{0} von {1} Karten") */
export function tr(text, ...werte) {
  if (typeof text === 'string') return woerter[text] ?? text;
  const schluessel = text.reduce((s, teil, i) => `${s}{${i - 1}}${teil}`);
  return (woerter[schluessel] ?? schluessel).replace(/\{(\d+)\}/g, (_m, i) => werte[i]);
}

/** Übersetzt die festen Texte aus index.html. */
export function uebersetzeSeite() {
  document.documentElement.lang = sprache;
  for (const el of document.querySelectorAll('[data-text]')) el.textContent = tr(el.textContent);
  for (const el of document.querySelectorAll('[aria-label]')) el.setAttribute('aria-label', tr(el.getAttribute('aria-label')));
}
