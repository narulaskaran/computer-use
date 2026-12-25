// Applies our patches to a staged copy of the pinned Opensky source.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const mac = process.cwd() === path.resolve(__dirname, "../.deps/mac-preview");
if (!mac)
  assert.equal(
    process.cwd(),
    path.resolve(__dirname, "../.deps/ComputerUse-win/resources/app"),
  );
const pkg = JSON.parse(fs.readFileSync("package.json"));
Object.assign(pkg, {
  name: "computer-use-preview",
  productName: "Computer Use Preview",
});
if (mac) {
  // Update the existing Opensky install in place so its permissions carry over.
  pkg.productName = "Opensky";
  pkg.build.appId = "app.opensky.desktop.dev";
  pkg.build.extraResources = [{ from: "LICENSE", to: "OPENSKY-LICENSE.txt" }];
} else delete pkg.build;
fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2));
function patch(file, before, after) {
  const src = fs.readFileSync(file, "utf8");
  assert.equal(src.split(before).length, 2, before);
  fs.writeFileSync(
    file,
    src.replace(before, () => after),
  );
}
require("../shared/configure.cjs")(patch);
if (mac) require("../mac/configure.cjs")(patch);
else {
  patch(
    "app/main.js",
    "const waylandOnly =",
    'app.setAppUserModelId("dev.computeruse.preview");\nconst waylandOnly =',
  );
  // We copy Whisper into the build ourselves, outside upstream's packaging.
  patch(
    "app/main.js",
    "if (server.incomplete && !app.isPackaged) return;",
    "if (server.incomplete) return;",
  );
}
