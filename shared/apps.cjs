// Lets “open Obsidian” work for every app installed on this Mac. Names stay
// here. Models only ever get Opensky's own short list.
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const folders = [
  "/Applications",
  "/Applications/Utilities",
  "/System/Applications",
  "/System/Applications/Utilities",
  path.join(os.homedir(), "Applications"),
];
function installed(dirs = folders) {
  return dirs.flatMap((dir) => {
    try {
      return fs
        .readdirSync(dir)
        .filter((f) => f.endsWith(".app"))
        .map((f) => f.slice(0, -4));
    } catch {
      return [];
    }
  });
}
// “T3 Code (Beta)” is “t3 code”, “zoom.us” is “zoom”.
const spokenNames = (name) => {
  const full = name.toLowerCase();
  return [
    full,
    full
      .replace(/\s*\(.*?\)/g, "")
      .replace(/\.(?:us|app|io|com)$/, "")
      .trim(),
    full.replace(/^(?:microsoft|google|adobe) /, ""),
  ];
};
module.exports = (programs, appNames, appName, list = installed()) => {
  for (const name of list)
    for (const said of spokenNames(name)) {
      const key = appName(said);
      if (!key || Object.hasOwn(programs, key) || appNames.includes(key))
        continue;
      programs[key] = [name];
      appNames.push(key);
    }
};
