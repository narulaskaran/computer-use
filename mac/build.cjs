const assert = require("node:assert/strict"),
  { createHash } = require("node:crypto"),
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
  src = path.resolve(__dirname, ".."),
  out = path.join(root, "mac-preview");
process.chdir(src);
const exec = (cmd, ...args) => run(cmd, args, { stdio: "inherit" });
exec(process.execPath, "scripts/check-lockfile.js");
exec("npm", "run", "build");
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
const lockHash = createHash("sha256")
  .update(fs.readFileSync("package-lock.json"))
  .digest("hex");
const lockStamp = "node_modules/.lock-hash";
if (
  !fs.existsSync("node_modules/.bin/electron-builder") ||
  !fs.existsSync(lockStamp) ||
  fs.readFileSync(lockStamp, "utf8") !== lockHash
) {
  exec(
    "npm",
    "ci",
    "--legacy-peer-deps",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
  );
  fs.writeFileSync(lockStamp, lockHash);
}
fs.writeFileSync(
  "package.json",
  JSON.stringify(require("../shared/manifest.cjs")(process.platform), null, 2),
);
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
const gmail = bundle + "/Contents/MacOS/gmail-selection";
exec("xcrun", "swiftc", "-O", path.join(src, "mac/gmail.swift"), "-o", gmail);
exec("codesign", "--force", "--timestamp=none", "--sign", signer, gmail);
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
