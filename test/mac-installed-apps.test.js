const test = require("node:test");
const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const { join } = require("node:path");
const { promisify } = require("node:util");
const run = promisify(execFile);

// macOS CI runners are scarce, so cover their app list from Linux too.
const preload = join(__dirname, "fixtures", "mac-with-apps.js");
const env = { ...process.env };
delete env.NODE_TEST_CONTEXT;
const mac = (...args) =>
  run(process.execPath, ["-r", preload, ...args], { env });
const skip = process.platform === "win32" && "Mac paths need a POSIX host";

test("a Mac's installed apps join the app list", { skip }, async () => {
  const commands = JSON.stringify(join(__dirname, "../app/commands"));
  const { stdout } = await mac(
    "-p",
    `const { programs } = require(${commands}); programs.firefox + "," + programs.edge`,
  );
  assert.equal(stdout.trim(), "Firefox,Microsoft Edge");
});

for (const file of ["headless-runner.test.js", "subscription.test.js"])
  test(`${file} passes on a Mac with extra apps`, { skip }, () =>
    mac(join(__dirname, file)),
  );
