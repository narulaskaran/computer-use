// Replace ~/Applications/Opensky.app with the current build, keeping a rollback copy.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  { execFileSync: run, spawnSync } = require("node:child_process");
const { requirement } = require("./signing.cjs");
const root = path.resolve(__dirname, "../.deps"),
  built = path.join(root, "mac-preview/dist/mac-arm64/Opensky.app"),
  app = path.join(os.homedir(), "Applications/Opensky.app"),
  exe = app + "/Contents/MacOS/Opensky",
  next = app + ".new";
run("codesign", ["--verify", "--deep", "--strict", built]);
const running = () => spawnSync("pgrep", ["-f", "^" + exe]).status === 0;
fs.rmSync(next, { recursive: true, force: true });
run("ditto", [built, next]);
run("codesign", ["--verify", "--deep", "--strict", next]);
if (running()) spawnSync("pkill", ["-TERM", "-f", "^" + exe]);
for (let i = 0; i < 50 && running(); i++)
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
assert(!running(), "Quit Opensky, then try again");
if (fs.existsSync(app)) {
  if (requirement(app) !== requirement(next))
    console.log("Signing identity changed. macOS will ask for access once.");
  const backup = path.join(root, "backups", "Opensky-" + Date.now() + ".app");
  fs.mkdirSync(path.dirname(backup), { recursive: true });
  fs.renameSync(app, backup);
  console.log("Previous version: " + backup);
}
fs.renameSync(next, app);
// Launch through LaunchServices so macOS reports the app's own permissions.
const out = path.join(fs.mkdtempSync(os.tmpdir() + "/opensky-"), "status");
run(
  "open",
  ["-W", "-n", "--stdout", out, app, "--args", "--permission-status"],
  {
    timeout: 30000,
  },
);
console.log("Permissions: " + fs.readFileSync(out, "utf8").trim());
// macOS can still be closing the one that just reported (error -609).
for (let left = 5; ; left--) {
  const { status, stderr } = spawnSync("open", [app], { encoding: "utf8" });
  if (status === 0) break;
  assert(left, "Installed, but it didn’t open: " + stderr.trim());
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
}
