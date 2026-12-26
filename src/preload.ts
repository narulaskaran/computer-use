const {
  contextBridge,
  ipcRenderer: ipc,
}: typeof import("electron") = require("electron");
const sendChannels = [
  "resize",
  "stop",
  "hide",
  "result",
  "audio",
  "command",
  "next",
  "warm",
] as const;
const invokeChannels = [
  "voice",
  "settings",
  "set",
  "connect",
  "models",
  "permissions",
  "testAccess",
  "shortcut",
  "startAtLogin",
  "checkUpdates",
  "openLink",
  "openSetup",
] as const;
const bridge = {
  on: (name: "ui" | "mark" | "clear", fn: (...args: any[]) => void) => {
    if (["ui", "mark", "clear"].includes(name))
      ipc.on(name, (_, ...args) => fn(...args));
  },
  send: (name: (typeof sendChannels)[number], ...args: unknown[]) => {
    if (sendChannels.includes(name)) ipc.send(name, ...args);
  },
  invoke: (name: (typeof invokeChannels)[number], ...args: unknown[]) => {
    if (invokeChannels.includes(name)) return ipc.invoke(name, ...args);
  },
};
contextBridge.exposeInMainWorld("sky", bridge);
export type { bridge };
