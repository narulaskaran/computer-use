const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, ".."),
  src = path.join(root, ".deps/opensky");
const { route } = require("./router.cjs");
const item = {
  name: "Next",
  role: "button",
  x: 10,
  y: 15,
  target: { window: "fixture", control: { id: "next" } },
};
function fixture() {
  const controller = new AbortController(),
    events = [];
  const ctx = {
    signal: controller.signal,
    check: async () => controller.signal.throwIfAborted(),
    key: () => "fake",
    map: async () => [item],
    hit: (items) => items[0],
    fetch: async (url, { body }) => {
      events.push(JSON.parse(body));
      return {
        ok: true,
        json: async () => ({
          answers: { target: { choice: "b0", confidence: 1 } },
        }),
      };
    },
    select: (i) => events.push(i.name),
    stop: () => controller.abort(),
    page: () => assert.fail(),
    frame: () => assert.fail(),
    mark: () => assert.fail(),
  };
  return { ctx, events };
}
test("routing sends labels only and binds the selected ID", async () => {
  const { ctx, events } = fixture();
  await route("move forward", ctx);
  assert.equal(events[1], "Next");
  assert.deepEqual(JSON.parse(events[0].state[0]), {
    buttons: { b0: "Next" },
    request: "move forward",
  });
});
test("an exact button name stays local, an ambiguous one is not guessed", async () => {
  const { ctx, events } = fixture();
  await route("Click Next", ctx);
  assert.deepEqual(events, ["Next"]);
  ctx.map = async () => [
    item,
    { ...item, target: { window: "fixture", control: { id: "2" } } },
  ];
  await route("Click Next", ctx);
  assert.equal(events.length, 2, "asked Jev, no click");
});
test("Stop is local and late decisions cannot act", async () => {
  const { ctx, events } = fixture();
  ctx.fetch = async () => {
    await route("stop", ctx);
    return {
      ok: true,
      json: () => ({ target: { choice: "b0", confidence: 1 } }),
    };
  };
  await assert.rejects(route("go ahead", ctx));
  assert.deepEqual(events, []);
});
for (const [name, fresh] of Object.entries({
  duplicate: [item, item],
  missing: [],
  replaced: [
    { ...item, target: { window: "fixture", control: { id: "new" } } },
  ],
  moved: [{ ...item, x: 12 }],
}))
  test(name + " fails closed", async () => {
    const { ctx, events } = fixture();
    let first = true;
    ctx.map = () => (first ? ((first = false), [item]) : fresh);
    await route("continue", ctx);
    assert.equal(events.length, 1);
  });
test("visual routing is explicit and never dispatches a click", async () => {
  const { ctx, events } = fixture();
  ctx.frame = () => "data:image/png;base64,YQ==";
  ctx.luna = (q) => q;
  assert.equal(await route("Ask Luna describe this", ctx), "describe this");
  ctx.fetch = async () => ({
    ok: true,
    json: () => ({
      target: {
        box: { left: 0.1, right: 0.3, top: 0.2, bottom: 0.4 },
        confidence: 0.9,
      },
    }),
  });
  ctx.mark = (x, y) => [x, y];
  assert.deepEqual(await route("point to Next", ctx), [200, 300]);
  assert.deepEqual(events, []);
});
test("both patch sets apply cleanly to pinned source and preserve shared scope, approval and voice contracts", (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cu-contract-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  for (const f of ["windows", "mac", "shared"])
    fs.cpSync(path.join(root, f), path.join(tmp, f), { recursive: true });
  const renderers = [],
    mains = [];
  for (const dst of ["ComputerUse-win/resources/app", "mac-preview"]) {
    const cwd = path.join(tmp, ".deps", dst);
    fs.mkdirSync(cwd, { recursive: true });
    for (const f of ["app", "package.json"])
      fs.cpSync(path.join(src, f), path.join(cwd, f), { recursive: true });
    execFileSync(process.execPath, [path.join(tmp, "windows/configure.cjs")], {
      cwd,
    });
    const pkg = JSON.parse(fs.readFileSync(path.join(cwd, "package.json")));
    if (dst === "mac-preview") {
      assert.equal(pkg.productName, "Opensky");
      assert.equal(pkg.build.appId, "app.opensky.desktop.dev");
    } else assert.equal(pkg.productName, "Computer Use Preview");
    const read = (f) => fs.readFileSync(path.join(cwd, "app", f), "utf8");
    for (const f of ["main.js", "bar.js", "preload.js"])
      execFileSync(process.execPath, ["--check", "app/" + f], { cwd });
    for (const code of [
      "oneWindow:true",
      'reviewMode:"all"',
      "localVoice:true",
      "scopedVoice.pin!==windowOnly.pin",
      "windowOnly.clear()",
      "await windowOnly.verify()",
      "scopedBatch(steps)",
    ])
      assert(read("main.js").includes(code), code);
    assert.equal(
      read("window-only.js"),
      fs.readFileSync(path.join(src, "app/window-only.js"), "utf8"),
    );
    assert(read("main.js").includes('models:{chatgpt:"gpt-6-luna"}'));
    for (const f of ["preview.cjs", "router.cjs", "button.cjs"])
      assert.equal(
        read(f),
        fs.readFileSync(path.join(root, "shared", f), "utf8"),
      );
    // Only these native lines may differ between the two apps.
    mains.push(
      read("main.js")
        .replace('app.setAppUserModelId("dev.computeruse.preview");\n', "")
        .replace(
          /\n  patchMatches: \(old, now, step, area\) =>\n.*/,
          "\n  patchMatches,",
        ),
    );
    renderers.push(read("bar.js"));
  }
  assert.equal(renderers[0], renderers[1]);
  assert.equal(mains[0].replace(/\s+/g, " "), mains[1].replace(/\s+/g, " "));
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
        cwd: path.join(tmp, ".deps/mac-preview"),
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
test("a duplicate arriving during review invalidates the proposal", async () => {
  const { ctx } = fixture();
  ctx.select = async (item, recheck) => {
    ctx.map = async () => [item, item];
    await recheck();
    assert.fail("stale approval");
  };
  await assert.rejects(route("next please", ctx), /Controls changed/);
});
test("title bar buttons leaving during review do not block approval, a covering control does", async () => {
  const close = {
    ...item,
    name: "Close",
    target: { window: "fixture", control: { id: "close" } },
  };
  for (const [latest, allowed] of [
    [[item], true],
    [[close, item], false],
  ]) {
    const { ctx } = fixture();
    ctx.map = async () => [item, close];
    ctx.select = async (chosen, recheck) => {
      ctx.map = async () => latest;
      await recheck();
      return "clicked";
    };
    if (allowed) assert.equal(await route("next please", ctx), "clicked");
    else await assert.rejects(route("next please", ctx), /Controls changed/);
  }
});
test("untrusted decisions never supply actions or coordinates", async () => {
  for (const target of [
    { choice: "b0", confidence: 0.2 },
    { choice: "click", x: 1, y: 2, confidence: 1 },
    { choice: "b99", confidence: 1 },
    null,
  ]) {
    const { ctx, events } = fixture();
    ctx.fetch = async () => ({ ok: true, json: () => ({ target }) });
    await route("go on", ctx);
    assert.deepEqual(events, []);
  }
});
for (const platform of ["darwin", "win32"]) {
  test(
    platform +
      " rejects ambiguous sources, resize, lost focus and late frames after Stop",
    async () => {
      const {
        WindowOnly,
        scopedBatch,
      } = require("../.deps/opensky/app/window-only");
      const frame = { x: 10, y: 30, width: 500, height: 400 };
      const pin = {
        id: "42",
        token: "fixture",
        frame,
        display: {
          id: 1,
          bounds: frame,
          rotation: 0,
          scaleFactor: platform === "darwin" ? 2 : 1.25,
        },
        ...(platform === "darwin" ? { pid: 12 } : {}),
      };
      let target = pin;
      const source = { id: "window:42:0" };
      let sources = [source, source];
      const scope = new WindowOnly(
        () => true,
        async () => target,
        async () => sources,
      );
      await assert.rejects(scope.select("fixture"));
      sources = [source];
      await scope.select("fixture");
      assert(await scope.snapshot({ window: "fixture", owner: 12, frame }));
      target = null;
      await assert.rejects(scope.verify());
      target = { ...pin, frame: { ...frame, width: 600 } };
      await assert.rejects(scope.source());
      target = pin;
      const started = Promise.withResolvers(),
        late = Promise.withResolvers();
      const pending = scope.read(() => {
        started.resolve();
        return late.promise;
      });
      await started.promise;
      scope.clear();
      late.resolve("fixture");
      await assert.rejects(pending);
      assert.throws(() => scopedBatch([{ action: "scroll", dy: 600 }]));
      scopedBatch([{ action: "press", text: "pagedown" }]);
    },
  );
}
test("the shared voice loop discards late transcripts and handles Stop locally", async () => {
  const vm = require("node:vm"),
    sent = [];
  let pending = Promise.withResolvers();
  const context = vm.createContext({
    sky: { send: (...args) => sent.push(args), invoke: () => pending.promise },
    document: { addEventListener() {} },
    reset() {
      vm.runInContext("dictation=null", context);
    },
    show() {},
    showReply() {},
  });
  vm.runInContext(
    fs.readFileSync(path.join(root, "windows/dictation.js"), "utf8"),
    context,
  );
  const speak = () =>
    vm.runInContext(
      "dictation={id:1,blocks:[]};finishLocal(dictation)",
      context,
    );
  const stale = speak();
  context.reset();
  pending.resolve("Click Next");
  await stale;
  assert.deepEqual(sent, []);
  pending = Promise.withResolvers();
  const stop = speak();
  pending.resolve("Stop listening.");
  await stop;
  assert.deepEqual(sent, [["stop"]]);
});
