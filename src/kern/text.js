/** Vereinheitlicht Namen für Suche und Vergleich: ohne Akzente, klein, ss statt ß, gerades Apostroph. */
const normal = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ß/g, 'ss').replace(/[’`]/g, "'").trim();

module.exports = { normal };
