// Runs Opensky's own tests against our patched copy. Only the tests listed here
// may fail, because we changed that behavior on purpose.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  { execFileSync, spawnSync } = require("node:child_process");
const root = path.resolve(__dirname, ".."),
  src = path.join(root, ".deps/opensky"),
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cu-upstream-")));
const changed = [
  // A numbered control follows the same approval rule as a named one.
  /^a numbered choice and a saved workflow/,
  /^numbered selections always show review/,
  /^speech can't allow a numbered/,
  // Every installed Mac app can be opened.
  /^only Windows advertises/,
];
try {
  for (const f of ["windows", "mac", "shared"])
    fs.cpSync(path.join(root, f), path.join(tmp, f), { recursive: true });
  const cwd = path.join(tmp, ".deps/mac-preview");
  fs.cpSync(src, cwd, {
    recursive: true,
    filter: (f) =>
      !/^(?:node_modules|dist|vendor|\.git)$/.test(path.relative(src, f)),
  });
  for (const name of ["node_modules", "vendor"])
    if (fs.existsSync(path.join(src, name)))
      fs.symlinkSync(path.join(src, name), path.join(cwd, name), "junction");
  const pkg = fs.readFileSync(path.join(cwd, "package.json"));
  execFileSync(process.execPath, [path.join(tmp, "windows/configure.cjs")], {
    cwd,
  });
  // Upstream checks its own package file. Ours only differs in the app's name.
  fs.writeFileSync(path.join(cwd, "package.json"), pkg);
  // Which apps are installed must not decide the result. CI Macs have Edge, for one.
  const apps = path.join(cwd, "app/apps.cjs"),
    code = fs.readFileSync(apps, "utf8"),
    fixed = code.replace("list = installed()", 'list = ["Obsidian"]');
  assert.notEqual(fixed, code);
  fs.writeFileSync(apps, fixed);
  // This server would listen on every network, so Windows Firewall would ask
  // about it. Only this computer talks to it.
  const proxy = path.join(cwd, "test/proxy.test.js"),
    open = fs.readFileSync(proxy, "utf8"),
    closed = open.replace("own.listen(0);", 'own.listen(0, "127.0.0.1");');
  assert.notEqual(closed, open);
  fs.writeFileSync(proxy, closed);
  // Our build turns upstream updates off, so their tests would wait forever.
  const files = fs
    .readdirSync(path.join(cwd, "test"))
    .filter((f) => f.endsWith(".test.js") && f !== "updates.test.js")
    .map((f) => "test/" + f);
  const { stdout } = spawnSync(
    process.execPath,
    ["--test", "--test-reporter=tap", ...files],
    { cwd, encoding: "utf8", maxBuffer: 1 << 28, timeout: 240000 },
  );
  const pass = Number(/^# pass (\d+)/m.exec(stdout)?.[1]);
  const failed = [...stdout.matchAll(/^\s*not ok \d+ - (.*)$/gm)]
    .map((m) => m[1])
    .filter((n) => !/\.test\.js$/.test(n));
  const surprise = failed.filter((n) => !changed.some((c) => c.test(n)));
  console.log(`${pass} passed, ${failed.length} changed on purpose or failed`);
  assert(pass > 1500, "The suite did not run");
  assert.deepEqual(surprise, []);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
