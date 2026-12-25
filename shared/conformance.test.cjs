const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, ".."),
  src = path.join(root, ".deps/opensky");
// Stage both apps once, as the build scripts do.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cu-contract-"));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
for (const f of ["windows", "mac", "shared"])
  fs.cpSync(path.join(root, f), path.join(tmp, f), { recursive: true });
const [win, mac] = ["ComputerUse-win/resources/app", "mac-preview"].map(
  (dst) => {
    const cwd = path.join(tmp, ".deps", dst);
    fs.mkdirSync(cwd, { recursive: true });
    for (const f of ["app", "package.json"])
      fs.cpSync(path.join(src, f), path.join(cwd, f), { recursive: true });
    execFileSync(process.execPath, [path.join(tmp, "windows/configure.cjs")], {
      cwd,
    });
    return cwd;
  },
);
const read = (cwd, f) => fs.readFileSync(path.join(cwd, "app", f), "utf8");
const { route, named, simple } = require(path.join(mac, "app/router.cjs"));
const { hit, controlMap } = require(path.join(mac, "app/controls/map"));

let id = 0;
const control = (name, left = id * 20, role = "button") => ({
  name,
  role,
  left,
  top: 0,
  w: 10,
  h: 10,
  x: left + 5,
  y: 5,
  target: { window: "fixture", control: { id: String(++id) } },
});
function fixture(names, choice, confidence = 1) {
  id = 0;
  const controller = new AbortController();
  const items = names.map((n) => (typeof n === "string" ? control(n) : n));
  const did = [],
    sent = [];
  const ctx = {
    signal: controller.signal,
    check: () => controller.signal.throwIfAborted(),
    language: "en",
    key: () => "fake",
    hit,
    map: async () => items,
    fetch: async (url, { body }) => {
      assert.equal(url, "https://openrouter.ai/api/v1/decisions");
      sent.push(JSON.parse(body));
      return {
        ok: true,
        json: async () => ({ answers: { target: { choice, confidence } } }),
      };
    },
    act: async (step) => did.push(step.action + " " + step.text),
    move: async (step) => did.push(step.action + " " + (step.text ?? step.dy)),
    select: async (item) => did.push("click " + item.name),
  };
  return { ctx, did, sent, controller };
}

test("an exact name is clicked without any cloud call", async () => {
  for (const say of [
    "Click Save.",
    "press the save button",
    "Tap on Save please",
    "open the Save link",
  ]) {
    const { ctx, did, sent } = fixture(["Back", "Save"]);
    assert.equal(await route(say, ctx), "Clicked Save");
    assert.deepEqual([did, sent], [["click Save"], []]);
  }
});
test("other wording asks Jev, with names only", async () => {
  const { ctx, did, sent } = fixture(["Back", "Next", "Close"], "b1");
  await route("move on to the next step", ctx);
  assert.deepEqual(did, ["click Next"]);
  assert.deepEqual(JSON.parse(sent[0].state[0]), {
    controls: { b0: "Back", b1: "Next" },
    request: "move on to the next step",
  });
  assert(!/image|fixture/.test(JSON.stringify(sent)));
});
test("Jev can pick a built-in move", async () => {
  const { ctx, did } = fixture([], "down");
  await route("further down please", ctx);
  assert.deepEqual(did, ["scroll 600"]);
});
test("a named button that isn't there never becomes another command", async () => {
  const { ctx, did, sent } = fixture(["Next"], "back");
  assert.equal(await route("click back", ctx), false);
  assert.deepEqual(did, []);
  const { criteria } = sent[0].questions.target;
  assert.deepEqual(Object.keys(criteria), ["other", "b0"]);
});
test("anything unclear goes to Luna without an action", async () => {
  for (const [names, choice, confidence, say] of [
    [["Next"], "b0", 0.5, "go on to the next one"],
    [["Next"], "b0", undefined, "go on to the next one"],
    [["Next"], "b0", 7, "go on to the next one"],
    [["Next"], "b9", 1, "go on to the next one"],
    [["Next"], "constructor", 1, "go on to the next one"],
    [["Next"], "other", 1, "go on to the next one"],
    [["Save", "Save"], "b0", 1, "click save"],
    [[control("Under", 0), control("Over", 0)], "b0", 1, "click under"],
  ]) {
    const { ctx, did } = fixture(names, choice, confidence);
    if (confidence === undefined)
      ctx.fetch = async () => ({ ok: true, json: async () => ({}) });
    assert.equal(await route(say, ctx), false, say);
    assert.deepEqual(did, [], say);
  }
});
test("questions, several steps and answers never reach Jev", async () => {
  for (const say of [
    "What does this page say",
    "Is Next enabled?",
    "click next and then type hello",
    "yes",
    "go ahead",
    "reply to the latest email",
    "don't press next",
  ]) {
    const { ctx, did, sent } = fixture(["Next", "Yes"], "b0");
    assert.equal(await route(say, ctx), false, say);
    assert.deepEqual([did, sent], [[], []], say);
    assert(!simple(say));
  }
  assert.equal(named("what is next"), null);
});
test("offline, slow or missing Jev falls back to Luna", async () => {
  for (const change of [
    { fetch: async () => Promise.reject(Error("offline")) },
    { fetch: async () => ({ ok: false }) },
    { key: () => "" },
  ]) {
    const { ctx, did } = fixture(["Next"], "b0");
    assert.equal(
      await route("go on to the next one", { ...ctx, ...change }),
      false,
    );
    assert.deepEqual(did, []);
  }
});
test("Stop wins over a decision that is still on its way", async () => {
  const { ctx, did, controller } = fixture(["Next"], "b0");
  const { fetch } = ctx;
  ctx.fetch = async (...args) => {
    controller.abort();
    return fetch(...args);
  };
  await assert.rejects(route("go on to the next one", ctx));
  assert.deepEqual(did, []);
});
test("a crowded page is narrowed before anything is sent", async () => {
  const names = [...Array(60)].map((_, i) => "Item " + i);
  const { ctx, sent } = fixture([...names, "Billing history"], "other");
  await route("take me to billing", ctx);
  assert.deepEqual(JSON.parse(sent[0].state[0]).controls, {
    b0: "Billing history",
  });
});
test("names that look like secrets, addresses or codes never reach Jev", async () => {
  const names = [
    "Next",
    "someone@example.com",
    "Copy API key",
    "Code 123 456",
    "Reset password",
  ];
  const controls = names.map((name, i) => ({
    id: String(i),
    role: "button",
    name,
    x: i * 50,
    y: 0,
    width: 40,
    height: 20,
  }));
  const bounds = { x: 0, y: 0, width: 400, height: 100 };
  const items = controlMap({ window: "fixture", controls }, bounds, true);
  const f = fixture([], "b0");
  f.ctx.map = async () => items;
  await route("go on to the next step", f.ctx);
  const { controls: listed } = JSON.parse(f.sent[0].state[0]);
  assert.deepEqual(Object.values(listed), ["Next"]);
  // Both platforms have to read controls through that filter.
  for (const cwd of [win, mac])
    assert.match(read(cwd, "controls/guard.js"), /controlMap\(s, bounds, named\)/);
});

test("spoken keys and dictation stay here", async () => {
  const { ctx, did, sent } = fixture([]);
  await route("press enter", ctx);
  await route("type hello, and thanks", ctx);
  assert.deepEqual(did, ["press enter", "type hello, and thanks"]);
  assert.deepEqual(sent, []);
});
test("installed Mac apps open by their spoken names, and stay out of prompts", () => {
  const programs = { chrome: ["Google Chrome"] },
    names = ["chrome"];
  require("./apps.cjs")(
    programs,
    names,
    (n) => ({ "google chrome": "chrome", "microsoft word": "word" })[n] ?? n,
    ["T3 Code (Beta)", "zoom.us", "Microsoft Word", "Google Chrome"],
  );
  assert.deepEqual(programs["t3 code"], ["T3 Code (Beta)"]);
  assert.deepEqual(programs.zoom, ["zoom.us"]);
  assert.deepEqual(programs.word, ["Microsoft Word"]);
  assert.deepEqual(programs.chrome, ["Google Chrome"]);
  const code = read(mac, "commands.js");
  assert(code.includes('listedApps.join(", ")'));
  assert(!code.includes('appNames.join(", ")'));
  const { local } = require(path.join(mac, "app/commands"));
  for (const say of ["open Safari", "switch to Safari", "launch safari app"])
    assert.deepEqual(local(say, "en"), { action: "open", text: "browser" });
  assert.equal(local("open the pod bay doors", "en"), undefined);
});
test("Luna is told the size of every picture", () => {
  const { aim, size } = require("./aim.cjs");
  const shots = path.join(src, "docs/benchmarks/screenshots");
  const url = (type, file) =>
    `data:image/${type};base64,` + fs.readFileSync(file).toString("base64");
  assert.deepEqual(size(url("png", shots + "/command.png")), [960, 232]);
  const jpeg = fs
    .readdirSync(path.join(src, "test/fixtures"))
    .find((f) => f.endsWith(".jpg"));
  const [w, h] = size(url("jpeg", path.join(src, "test/fixtures", jpeg)));
  assert(w > 100 && h > 100 && w < 8000 && h < 8000);
  assert.match(aim(url("png", shots + "/command.png"), "more"), /960 by 232.*\nmore$/s);
  assert.equal(aim("sample", "more"), "more");
  assert.equal(read(mac, "codex.js").split('require("./aim.cjs")').length, 3);
});
test("both apps are the same except for native lines", () => {
  for (const cwd of [win, mac])
    for (const f of ["main.js", "bar.js", "codex.js", "commands.js"])
      execFileSync(process.execPath, ["--check", "app/" + f], { cwd });
  const own = {
    "main.js": (s) =>
      s
        .replace('app.setAppUserModelId("dev.computeruse.preview");\n', "")
        .replace("server.incomplete && !app.isPackaged", "server.incomplete")
        .replace(
          /\n  patchMatches: \(old, now, step, area\) =>\n.*/,
          "\n  patchMatches,",
        ),
  };
  const native = ["controls/mac.js", "controls/review.js"];
  for (const f of fs.readdirSync(path.join(win, "app"), { recursive: true })) {
    if (!/\.c?js$/.test(f) || native.includes(f.replaceAll("\\", "/"))) continue;
    const same = own[f] ?? ((s) => s);
    assert.equal(same(read(win, f)), same(read(mac, f)), f);
  }
  const pkg = (cwd) =>
    JSON.parse(fs.readFileSync(path.join(cwd, "package.json")));
  assert.equal(pkg(mac).productName, "Opensky");
  assert.equal(pkg(mac).build.appId, "app.opensky.desktop.dev");
  assert.equal(pkg(win).productName, "Computer Use Preview");
});
test("defaults apply once, updates stay off and one key toggles voice", () => {
  const main = read(mac, "main.js");
  const block = main.slice(
    main.indexOf('    config = {\n      shortcut: "Control'),
    main.indexOf('    if (process.argv.includes("--permission-status"))'),
  );
  const start = (config) => new Function("config", block + "return config")(config);
  const first = start({ reviewMode: "all", oneWindow: true, routerSecret: "x" });
  assert.equal(first.reviewMode, "matters");
  assert.equal(first.oneWindow, false);
  assert.equal(first.autoListen, true);
  assert.equal(first.routerSecret, "x");
  const chosen = start({ ...first, reviewMode: "all", automaticUpdates: true });
  assert.equal(chosen.reviewMode, "all");
  assert.equal(chosen.automaticUpdates, false);
  assert(read(mac, "updates.js").includes("this.enabled = false;"));
  assert(main.includes("if (voice || (bar.isVisible() && bar.isFocused())) {"));
});
test("the Mac guard ignores the sharing pill only where it is drawn", () => {
  // macOS draws a sharing pill over the title bar buttons while capturing.
  const compare = `
    const M=require("node:module"),load=M._load;
    const image=(px,w,h)=>({getSize:()=>({width:w,height:h}),toBitmap:()=>{
      const b=Buffer.alloc(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++)b[(y*w+x)*4]=px(x,y)?255:0;return b;},
      crop:r=>image((x,y)=>px(x+r.x,y+r.y),r.width,r.height)});
    const change={plain:()=>false,pill:(x,y)=>x<72&&y<26,body:(x,y)=>x>200&&x<240&&y>200&&y<240};
    M._load=(n,...a)=>n==="electron"?{nativeImage:{createFromDataURL:n=>image(change[n],560,460)}}:load(n,...a);
    const {patchMatches:p}=require("./app/controls/review.js");
    const area={x:0,y:0,w:1000,h:1000},frame={width:560,height:460},press={action:"press"};
    console.log(JSON.stringify([p("plain","pill",press,area),p("plain","pill",press,area,frame),p("plain","body",press,area,frame),
      p("plain","pill",{action:"click",x:50,y:30},null,frame),p("plain","pill",{action:"click",x:200,y:60},null,frame)]))`;
  assert.deepEqual(
    JSON.parse(
      execFileSync(process.execPath, ["-e", compare], {
        cwd: mac,
        encoding: "utf8",
      }),
    ),
    [false, true, false, false, true],
  );
});
test("the Mac build keeps one stable identity across rebuilds", () => {
  const { pick } = require("../mac/signing.cjs");
  const id = "A".repeat(40);
  assert.equal(
    pick(
      `  1) ${"B".repeat(40)} "Other"\n  2) ${id} "Apple Development: x (Y)"\n`,
    ),
    id,
  );
  assert.equal(pick("     0 valid identities found"), undefined);
});
test("the Windows build unpacks speech with the tar that knows drive letters", () => {
  // Git's tar comes first on many PATHs and takes "D:" for a remote host.
  const code = fs.readFileSync(path.join(root, "windows/speech.cjs"), "utf8");
  assert.match(code, /SystemRoot, "System32\/tar\.exe"/);
  assert.doesNotMatch(code, /execFileSync\(\s*"tar/);
});
test("the live gate asks Windows which window is in front", () => {
  // Electron's isFocused() stays true behind another program's dialog.
  const code = fs.readFileSync(path.join(__dirname, "live.cjs"), "utf8");
  assert.match(code, /GetForegroundWindow/);
  assert.match(code, /focused: front\(\)/);
});
