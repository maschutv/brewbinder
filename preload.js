// Die einzige Verbindung zwischen Oberfläche und Programm.

const { contextBridge, ipcRenderer } = require('electron');

const rufe = async (kanal, ...args) => {
  const antwort = await ipcRenderer.invoke(kanal, ...args);
  if (antwort.fehler) throw new Error(antwort.fehler);
  return antwort.wert;
};

contextBridge.exposeInMainWorld('mtg', {
  dienst: (methode, ...args) => rufe('dienst', methode, args),
  csvImportieren: () => rufe('csv-importieren'),
  csvExportieren: (nurNeue, programm) => rufe('csv-exportieren', nurNeue, programm),
  deckdateienOeffnen: () => rufe('deckdateien-oeffnen'),
  deckExportieren: (id) => rufe('deck-exportieren', id),
  decksExportieren: () => rufe('decks-exportieren'),
  drucken: (ziel, papier, titel) => rufe('drucken', ziel, papier, titel),
  programm: () => rufe('programm'),
  gegner: (aktion, ...args) => rufe('gegner', aktion, ...args),
  beiGegner: (fn) => {
    ipcRenderer.on('ereignis', (_e, m) => {
      if (m.ereignis === 'gegner') fn(m.stand);
    });
  },
  sicherungen: (aktion, ...args) => rufe('sicherungen', aktion, ...args),
  handyscan: (aktion, ...args) => rufe('handyscan', aktion, ...args),
  beiHandyscan: (fn) => {
    ipcRenderer.on('ereignis', (_e, m) => {
      if (m.ereignis === 'handyscan') fn(m.stand);
    });
  },
  stream: (aktion, ...args) => rufe('stream', aktion, ...args),
  beiStream: (fn) => {
    ipcRenderer.on('ereignis', (_e, m) => {
      if (m.ereignis === 'stream') fn(m.offen);
    });
    rufe('stream', 'offen').then((offen) => offen && fn(true));
  },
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
