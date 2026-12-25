const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
assert.equal(
  process.cwd(),
  path.resolve(__dirname, "../.deps/ComputerUse-win/resources/app"),
);
const pkg = JSON.parse(fs.readFileSync("package.json"));
Object.assign(pkg, {
  name: "computer-use-preview",
  productName: "Computer Use Preview",
});
delete pkg.build;
fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2));
function patch(file, before, after) {
  const src = fs.readFileSync(file, "utf8");
  assert.equal(src.split(before).length, 2, before);
  fs.writeFileSync(
    file,
    src.replace(before, () => after),
  );
}
patch(
  "app/main.js",
  "const waylandOnly =",
  `
app.setAppUserModelId("dev.computeruse.preview");
const waylandOnly =`,
);
patch(
  "app/main.js",
  "if (server.incomplete && !app.isPackaged) return;",
  "if (server.incomplete) return;",
);
patch(
  "app/main.js",
  "    packagedWhisper();",
  `
    config = { onboarded:true, shortcut:"Control+Alt+Space", ...config,
      oneWindow:true, automaticUpdates:false, reviewMode:"all", asksLess:true,
      autoListen:false, localVoice:true };
    packagedWhisper();`,
);
patch(
  "app/updates.js",
  "this.enabled = choice === true && this.app.isPackaged;",
  "this.enabled = false;",
);
patch(
  "app/updates.js",
  "async check(manual = true) {",
  "async check(manual = true) { return;",
);
