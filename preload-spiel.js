// Verbindung der Spielseite zum Programm: Sie kann nur melden, dass das Spiel vorbei ist.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('brewbinder', { zurueck: () => ipcRenderer.send('spiel-zurueck') });
