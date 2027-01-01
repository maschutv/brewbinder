// Verbindung für das Stream-Fenster. Es darf nur zusehen und kann nichts ändern.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mtg', {
  sprache: async () => (await ipcRenderer.invoke('sprache')).wert,
  beiStream: (fn) => {
    ipcRenderer.on('stream', (_e, m) => fn(m));
    ipcRenderer.invoke('stream-bereit').then((a) => a.wert && fn({ stand: a.wert }));
  },
});
