const {
  contextBridge,
  ipcRenderer: ipc,
}: typeof import("electron") = require("electron");
const sendChannels = [
  "step",
  "close",
  "minimize",
  "coach",
  "guide",
  "height",
  "drag",
  "reveal",
  "later",
] as const;
const invokeChannels = [
  "settings",
  "set",
  "connect",
  "account",
  "connector",
  "onDevice",
  "permissions",
  "inspectServer",
  "getKey",
  "startAtLogin",
  "setup",
] as const;
const bridge = {
  on: (fn: (name: string, data: any) => void) => {
    ipc.on("setup", (_, name, data) => fn(name, data));
  },
  send: (name: (typeof sendChannels)[number], ...args: unknown[]) => {
    if (sendChannels.includes(name)) ipc.send("setup:" + name, ...args);
  },
  invoke: (name: (typeof invokeChannels)[number], ...args: unknown[]) => {
    if (invokeChannels.includes(name)) return ipc.invoke(name, ...args);
  },
};
contextBridge.exposeInMainWorld("sky", bridge);
export type { bridge };
