// Die einzige Verbindung zwischen Oberfläche und Programm.

const { contextBridge, ipcRenderer } = require('electron');

const rufe = async (kanal, ...args) => {
  const antwort = await ipcRenderer.invoke(kanal, ...args);
  if (antwort.fehler) throw new Error(antwort.fehler);
  return antwort.wert;
};

contextBridge.exposeInMainWorld('mtg', {
  dienst: (methode, ...args) => rufe('dienst', methode, args),
  csvImportieren: (modus) => rufe('csv-importieren', modus),
  csvExportieren: (nurNeue) => rufe('csv-exportieren', nurNeue),
  deckdateienOeffnen: () => rufe('deckdateien-oeffnen'),
  deckExportieren: (id) => rufe('deck-exportieren', id),
  decksExportieren: () => rufe('decks-exportieren'),
  programm: () => rufe('programm'),
  sprache: () => rufe('sprache'),
  setzeSprache: (s) => rufe('sprache-setzen', s),
  kopieren: (text) => rufe('kopieren', text),
  link: (adresse) => rufe('link', adresse),
  neues: (art) => rufe('neues', art),
  updateStand: () => rufe('update-stand'),
  updateSuchen: () => rufe('update-suchen'),
  updateNeustart: () => rufe('update-neustart'),
  beiUpdate: (fn) => {
    ipcRenderer.on('ereignis', (_e, m) => {
      if (m.ereignis === 'update') fn(m.stand);
    });
  },
  beiFortschritt: (fn) => {
    ipcRenderer.on('ereignis', (_e, m) => {
      if (m.ereignis === 'fortschritt') fn(m.text);
    });
  },
});
