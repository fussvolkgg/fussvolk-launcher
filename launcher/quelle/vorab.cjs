// Brücke zwischen Fenster und Launcher. Das Fenster selbst hat auf nichts anderes Zugriff.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('launcher', {
  sicht: () => ipcRenderer.invoke('sicht'),
  tat: (name, wert) => ipcRenderer.invoke('tat', name, wert),
  beobachte: (z) => void ipcRenderer.on('sicht', (_e, sicht) => z(sicht)),
});
