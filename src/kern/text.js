/** Vereinheitlicht Namen für Suche und Vergleich: ohne Akzente, klein, gerades Apostroph. */
const normal = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’`]/g, "'").trim();

module.exports = { normal };
