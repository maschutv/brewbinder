// CSV lesen und schreiben (RFC 4180), samt Spalten des ManaBox-Exports.

function liesCsv(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const zeilen = [];
  let feld = '';
  let zeile = [];
  let inAnf = false;
  for (let i = 0; i < text.length; i++) {
    const z = text[i];
    if (inAnf) {
      if (z !== '"') feld += z;
      else if (text[i + 1] === '"') {
        feld += '"';
        i++;
      } else inAnf = false;
    } else if (z === '"') inAnf = true;
    else if (z === ',') {
      zeile.push(feld);
      feld = '';
    } else if (z === '\n' || z === '\r') {
      if (z === '\r' && text[i + 1] === '\n') i++;
      zeile.push(feld);
      feld = '';
      if (zeile.length > 1 || zeile[0] !== '') zeilen.push(zeile);
      zeile = [];
    } else feld += z;
  }
  if (feld !== '' || zeile.length) {
    zeile.push(feld);
    zeilen.push(zeile);
  }
  if (!zeilen.length) return [];
  const kopf = zeilen[0].map((s) => s.trim());
  return zeilen.slice(1).map((z) => Object.fromEntries(kopf.map((k, i) => [k, z[i] ?? ''])));
}

const maskiere = (w) => {
  const s = w === null || w === undefined ? '' : String(w);
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

function schreibeCsv(kopf, zeilen) {
  return [kopf, ...zeilen.map((z) => kopf.map((k) => z[k]))].map((z) => z.map(maskiere).join(',')).join('\n') + '\n';
}

const MANABOX_KOPF = [
  'Name', 'Set code', 'Set name', 'Collector number', 'Foil', 'Rarity', 'Quantity', 'ManaBox ID', 'Scryfall ID',
  'Purchase price', 'Misprint', 'Altered', 'Signed', 'Condition', 'Language', 'Proxy', 'Purchase price currency', 'Added',
];

// Sammlungs-CSV von Moxfield, siehe moxfield.com/help/help-articles/importing-collection
const MOXFIELD_KOPF = ['Count', 'Name', 'Edition', 'Condition', 'Language', 'Foil', 'Collector Number', 'Alter', 'Playtest Card', 'Purchase Price'];

module.exports = { liesCsv, schreibeCsv, MANABOX_KOPF, MOXFIELD_KOPF };
