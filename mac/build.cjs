const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  { execFileSync: run } = require("node:child_process");
assert(
  process.platform === "darwin" &&
    process.arch === "arm64" &&
    process.versions.node.startsWith("24."),
);
const { identity } = require("./signing.cjs");
const signer = identity();
const root = path.resolve(__dirname, "../.deps"),
  src = path.join(root, "opensky"),
  out = path.join(root, "mac-preview");
process.chdir(src);
assert.equal(
  run("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  "1740d9ebdb0a1999cabd8ae53bee2277654dc150",
);
assert.equal(run("git", ["status", "--porcelain"], { encoding: "utf8" }), "");
const exec = (cmd, ...args) => run(cmd, args, { stdio: "inherit" });
exec(process.execPath, "scripts/check-lockfile.js");
exec(process.execPath, "scripts/whisper.js");
exec(process.execPath, "scripts/llama.js");
fs.mkdirSync(out, { recursive: true });
assert(!fs.lstatSync(out).isSymbolicLink());
process.chdir(out);
for (const name of [
  "app",
  "assets",
  "scripts",
  "packaging",
  "vendor/whisper/mac-arm64",
  "vendor/llama/mac-arm64",
  "LICENSE",
  "package.json",
  "package-lock.json",
]) {
  fs.rmSync(name, { recursive: true, force: true });
  fs.cpSync(path.join(src, name), name, { recursive: true });
}
exec(
  "npm",
  "ci",
  "--legacy-peer-deps",
  "--ignore-scripts",
  "--no-audit",
  "--no-fund",
);
require("../windows/configure.cjs");
for (const name of [
  "main.js",
  "bar.js",
  "codex.js",
  "commands.js",
  "router.cjs",
  "apps.cjs",
  "aim.cjs",
])
  exec(process.execPath, "--check", "app/" + name);
process.env.CSC_IDENTITY_AUTO_DISCOVERY = "false";
exec("node_modules/.bin/electron-builder", "--dir", "--arm64");
const bundle = "dist/mac-arm64/Opensky.app";
exec(
  "codesign",
  "--force",
  "--deep",
  "--timestamp=none",
  "--sign",
  signer,
  "--entitlements",
  "packaging/entitlements.mac.plist",
  bundle,
);
exec("codesign", "--verify", "--deep", "--strict", bundle);
