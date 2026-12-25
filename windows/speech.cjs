const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const deps = path.resolve(__dirname, "../.deps");
const zip = path.join(deps, "voice.zip");
const digest = (file) =>
  createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const expected =
  "ede7d1b64c2851ca7d71f6139f91650d559d54788ee2ea1ff247433705dd3606";
module.exports = (out) => {
  if (!fs.existsSync(zip))
    execFileSync(
      "curl.exe",
      [
        "-fSL",
        "--retry",
        "2",
        "https://github.com/saadkamal/opensky/releases/download/v0.9.14/Opensky-0.9.14-win-x64.zip",
        "-o",
        zip + ".part",
      ],
      { stdio: "inherit" },
    );
  const source = fs.existsSync(zip) ? zip : zip + ".part";
  assert.equal(digest(source), expected, "Unexpected Opensky release archive");
  if (source !== zip) fs.renameSync(source, zip);
  // Git for Windows puts its own tar first on PATH. It reads "D:" as a host.
  const tar = path.join(process.env.SystemRoot, "System32/tar.exe");
  execFileSync(tar, ["-xf", zip, "-C", out, "resources/whisper"]);
  const { model, modelDigest } = require("../.deps/opensky/app/whisper");
  assert.equal(digest(path.join(out, "resources/whisper", model)), modelDigest);
};
