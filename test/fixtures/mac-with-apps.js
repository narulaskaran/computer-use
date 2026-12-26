// Preload that makes any computer look like a Mac with extra browsers installed.
const fs = require("node:fs");
Object.defineProperty(process, "platform", { value: "darwin" });
const { readdirSync } = fs;
fs.readdirSync = (dir, ...rest) =>
  dir === "/Applications"
    ? ["Firefox.app", "Google Chrome.app", "Microsoft Edge.app"]
    : readdirSync(dir, ...rest);
