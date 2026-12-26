const fs = require("node:fs");
const path = require("node:path");
const { execFileSync: run } = require("node:child_process");
const assert = require("node:assert/strict");
assert(
  process.platform === "win32" &&
    process.arch === "x64" &&
    parseInt(process.versions.node) >= 22,
  "Use Node 24 on Windows x64",
);
process.chdir(path.resolve(__dirname, ".."));
const out = path.resolve(".deps/ComputerUse-win");
const bundle = path.join(out, "resources/app");
assert(
  !fs.existsSync(out),
  "Close and rename the previous build before rebuilding",
);
const npm = path.join(
  path.dirname(
    run("where.exe", ["npm.cmd"], { encoding: "utf8" }).split(/\r?\n/)[0],
  ),
  "node_modules/npm/bin/npm-cli.js",
);
const node = (...args) => run(process.execPath, args, { stdio: "inherit" });
const install = (...args) =>
  node(
    npm,
    "ci",
    "--legacy-peer-deps",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    ...args,
  );
node("scripts/check-lockfile.js");
const dist = "node_modules/electron/dist";
if (
  !fs.existsSync(dist + "/electron.exe") ||
  !fs.existsSync("node_modules/typescript/bin/tsc")
) {
  install();
  node("node_modules/electron/install.js");
}
node(npm, "run", "build");
node("scripts/windows-helper.js");
fs.mkdirSync(bundle, { recursive: true });
const copy = (a, b) => fs.cpSync(a, b, { recursive: true });
for (const name of fs.readdirSync(dist)) {
  if (name !== "resources") copy(dist + "/" + name, out + "/" + name);
}
fs.renameSync(out + "/electron.exe", out + "/ComputerUse.exe");
for (const name of [
  "app",
  "assets",
  "LICENSE",
  "package.json",
  "package-lock.json",
  "vendor/controls/win-x64/opensky-controls.exe",
])
  copy(name, bundle + "/" + name);
process.chdir(bundle);
install("--omit=dev");
// Match package.json's build.win.files exclusions for non-Windows native libs.
fs.rmSync("node_modules/@tesseract.js-data/eng/4.0.0", {
  recursive: true,
  force: true,
});
if (fs.existsSync("node_modules/@koromix")) {
  for (const name of fs.readdirSync("node_modules/@koromix")) {
    if (/^koffi-(?:darwin|linux)-/.test(name))
      fs.rmSync(path.join("node_modules/@koromix", name), {
        recursive: true,
        force: true,
      });
  }
}
require("./speech.cjs")(out);
fs.writeFileSync(
  "package.json",
  JSON.stringify(require("../shared/manifest.cjs")(process.platform), null, 2),
);
console.log(out + "/ComputerUse.exe");
