const {
  contextBridge,
  ipcRenderer: ipc,
}: typeof import("electron") = require("electron");
contextBridge.exposeInMainWorld("menuBridge", {
  items: (fn: (data: MenuData) => void) => {
    ipc.on("menu:items", (_, data) => fn(data));
  },
  size: (height: number) => ipc.send("menu:size", height),
  choose: (id: string) => ipc.send("menu:choose", id),
});
