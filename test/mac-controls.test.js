const test = require("node:test");
const assert = require("node:assert/strict");
const { createAdapter } = require("../app/controls/mac");
const { Access } = require("../app/controls/platform");
const { Guard } = require("../app/controls/guard");

// Synthetic Core Foundation and AX objects only. Never query the desktop.
function fixture(t, { numbers = true } = {}) {
  const point = (x, y) => ({ kind: 1, pair: [x, y] });
  const size = (w, h) => ({ kind: 2, pair: [w, h] });
  const pid = process.pid + 1;
  const win = {
    pid,
    AXRole: "AXWindow",
    AXTitle: "private window",
    AXPosition: point(-800, 0),
    AXSize: size(800, 600),
    AXChildren: [],
  };
  const app = { pid, AXFrontmost: true, AXHidden: false, AXFocusedWindow: win };
  const desktop = { AXFocusedApplication: app };
  const state = {
    trusted: true,
    app,
    win,
    desktop,
    performed: [],
    reads: [],
    hits: [],
  };
  function add(overrides = {}) {
    const el = {
      pid,
      AXRole: "AXButton",
      AXTitle: "Save",
      AXWindow: win,
      AXEnabled: true,
      AXPosition: point(-750 + 100 * win.AXChildren.length, 75.5),
      AXSize: size(80, 30),
      actions: ["AXPress"],
      ...overrides,
    };
    win.AXChildren.push(el);
    return el;
  }
  const button = add();
  const refs = new Map();
  function retain(ref) {
    refs.set(ref, (refs.get(ref) || 0) + 1);
    return ref;
  }
  function put(out, value) {
    if (value == null) return -25205;
    out[0] = retain(value);
    return 0;
  }
  const api = {
    AXUIElementCreateApplication: (owner) =>
      owner === pid ? retain(app) : null,
    CFGetTypeID: (ref) =>
      Array.isArray(ref) ? "array" : ref.kind ? "value" : typeof ref,
    AXUIElementGetTypeID: () => "object",
    CFArrayGetTypeID: () => "array",
    CFBooleanGetTypeID: () => "boolean",
    CFNumberGetTypeID: () => "number",
    CFNumberGetValue(ref, _, out) {
      out[0] = ref;
      return true;
    },
    CFStringGetTypeID: () => "string",
    AXValueGetTypeID: () => "value",
    CFBooleanGetValue: (flag) => flag.valueOf(),
    CFStringCreateWithCString: (_, name) => retain(name),
    CFStringGetLength: (text) => text.length,
    CFStringGetCString: (text, buf) => buf.write(text) > 0,
    CFArrayCreate: (_, keys) => retain(keys),
    CFArrayGetCount: (list) => list.length,
    CFArrayGetValueAtIndex: (list, i) => list[i],
    CFEqual: (a, b) => a === b,
    CFRetain: retain,
    CFRelease(ref) {
      const n = refs.get(ref);
      if (n === 1) refs.delete(ref);
      else refs.set(ref, n - 1);
    },
    AXValueGetValue(ref, kind, out) {
      if (ref.kind !== kind) return false;
      out.set(ref.pair);
      return true;
    },
    AXIsProcessTrusted: () => state.trusted,
    AXUIElementCreateSystemWide: () => retain(desktop),
    AXUIElementSetMessagingTimeout(el, seconds) {
      state.patience = seconds;
      return +(el === desktop);
    },
    AXUIElementGetPid(el, out) {
      out[0] = el.pid;
      return 0;
    },
    AXUIElementCopyAttributeValue(el, key, out) {
      state.onFocus?.();
      return put(out, el[key]);
    },
    AXUIElementCopyMultipleAttributeValues(el, keys, _, out) {
      state.reads.push({ el, keys });
      if (el.readError) return el.readError;
      return put(
        out,
        keys.map((key) => el[key]),
      );
    },
    AXUIElementCopyAttributeValues(el, key, start, limit, out) {
      return put(out, el[key]?.slice(start, start + limit));
    },
    AXUIElementCopyElementAtPosition(_, x, y, out) {
      state.hits.push([x, y]);
      if (x === -400 && y === 300) return put(out, state.middle);
      return put(
        out,
        state.overlay ||
          win.AXChildren.find((el) => {
            const [left, top] = el.AXPosition.pair,
              [width, height] = el.AXSize.pair;
            return left + width / 2 === x && top + height / 2 === y;
          }),
      );
    },
    AXUIElementSetAttributeValue(el, name, value) {
      state.performed.push([el, name, value]);
      return 0;
    },
    AXUIElementCopyActionNames: (el, out) => put(out, el.actions),
    AXUIElementPerformAction(el, name) {
      state.performed.push([el, name]);
      state.patient = state.patience;
      return state.result || 0;
    },
  };
  const adapter = createAdapter({
    func(proto) {
      if (!numbers && proto.includes("CFNumber"))
        assert.fail("Unexpected numeric lookup");
      return api[proto.match(/(\w+)\(/)[1]];
    },
  });
  t.after(() => {
    adapter.dispose();
    assert.equal(refs.size, 0, "all copied and retained references released");
  });
  return Object.assign(state, adapter, { button, add });
}

function target(ax) {
  const { window, controls } = ax.snapshot();
  return { window, control: controls[0] };
}

test("macOS returns stable opaque IDs and absolute logical coordinates", (t) => {
  const ax = fixture(t);
  const first = target(ax);
  assert.deepEqual(target(ax), first);
  assert.deepEqual(first.control, {
    id: first.control.id,
    role: "button",
    name: "Save",
    x: -750,
    y: 75.5,
    width: 80,
    height: 30,
  });
  assert.doesNotMatch(JSON.stringify(first), /private window/);
  assert.deepEqual(ax.hits[0], [-710, 90.5]);
  assert.equal(ax.matches(first), true);
  assert.deepEqual(ax.performed, []);
  assert.equal(ax.press(first), true);
  assert.deepEqual(ax.performed, [[ax.button, "AXPress"]]);
  assert.equal(ax.press(first), false);
  assert.deepEqual(target(ax), first);
  ax.dispose();
  assert.equal(ax.press(first), false);
});

test("a visible Mac button on another screen stays bound to its window without focus", (t) => {
  const ax = fixture(t);
  const at = { x: -400, y: 300 };
  ax.app.AXFrontmost = false;
  ax.desktop.AXFocusedApplication = { pid: process.pid + 2 };
  ax.middle = { pid: ax.app.pid, AXWindow: ax.win };
  assert.equal(ax.snapshot(), null);
  const found = ax.snapshot({ at });
  assert.ok(found);
  const request = { window: found.window, control: found.controls[0], at };
  assert.equal(ax.matches(request), true);
  assert.equal(ax.press({ ...request, at: undefined }), false);
  for (const [object, key, changed] of [
    [ax, "middle", { ...ax.middle, AXWindow: { ...ax.win } }],
    [ax.win, "AXMinimized", true],
    [ax.app, "AXHidden", true],
    [ax.app, "AXFrontmost", true],
    [ax, "overlay", { ...ax.button }],
    [ax.button, "AXTitle", "Send"],
  ]) {
    const old = object[key];
    object[key] = changed;
    assert.equal(ax.press(request), false);
    object[key] = old;
  }
  assert.equal(ax.press({ ...request, signal: { aborted: true } }), false);
  assert.equal(ax.press(request), true);
  assert.equal(ax.press(request), false);
  assert.deepEqual(ax.performed, [[ax.button, "AXPress"]]);
});

test("macOS names the window buttons, which have no title of their own", (t) => {
  const ax = fixture(t);
  for (const AXSubrole of [
    "AXCloseButton",
    "AXMinimizeButton",
    "AXZoomButton",
    "AXFullScreenButton",
    "AXSortButton",
  ])
    ax.add({ AXTitle: undefined, AXSubrole });
  assert.deepEqual(
    ax.snapshot().controls.map((c) => c.name),
    ["Save", "Close", "Minimize", "Zoom", "Full screen"],
  );
});

test("macOS omits sensitive labels, fields, hidden and off-window controls", (t) => {
  const ax = fixture(t);
  const field = ax.add({
    AXRole: "AXTextField",
    AXValue: "private",
    AXChildren: [ax.button],
  });
  ax.add({ AXHidden: true });
  ax.add({ AXEnabled: false });
  ax.add({ AXTitle: "sk-private" });
  ax.add({ AXTitle: "Bearer abc" });
  ax.add({ AXWindow: { ...ax.win } });
  ax.add({ AXTitle: "Off screen", AXPosition: { kind: 1, pair: [1000, 0] } });
  assert.deepEqual(
    ax.snapshot().controls.map((c) => c.name),
    ["Save"],
  );
  for (const { el, keys } of ax.reads) {
    assert.ok(!keys.includes("AXValue"));
    if (el === field || el === ax.win) assert.ok(!keys.includes("AXTitle"));
  }
});

test("macOS rejects stale data, other windows, overlays and unsupported actions", (t) => {
  const ax = fixture(t);
  const request = target(ax);
  for (const key of Object.keys(request.control)) {
    const control = { ...request.control, [key]: "changed" };
    assert.equal(ax.press({ ...request, control }), false);
  }
  for (const [obj, key, value] of [
    [ax, "trusted", false],
    [ax.app, "pid", process.pid],
    [ax.app, "AXFrontmost", false],
    [ax.app, "AXHidden", true],
    [ax.app, "AXFocusedWindow", { ...ax.win }],
    [ax.win, "AXMinimized", true],
    [ax.button, "AXTitle", "Send"],
    [ax.button, "AXHidden", true],
    [ax.button, "AXEnabled", false],
    [ax.button, "AXRole", "AXLink"],
    [ax.button.AXPosition.pair, 0, -749],
    [ax.button.AXSize.pair, 1, 31],
    [ax, "overlay", { ...ax.button }],
  ]) {
    const old = obj[key];
    obj[key] = value;
    assert.equal(ax.matches(request), false, key);
    assert.equal(ax.press(request), false, key);
    obj[key] = old;
  }
  assert.deepEqual(ax.performed, []);
});

test("a Mac button without a press action is confirmed but left to the pointer", (t) => {
  const ax = fixture(t);
  const request = target(ax);
  for (const actions of [[], ["AXShowMenu", "AXScrollToVisible"]]) {
    ax.button.actions = actions;
    assert.equal(ax.matches(request), true);
    assert.equal(ax.press(request), "pointer");
    // Nothing was sent, so the last check before the click can still pass.
    assert.equal(ax.matches(request), true);
  }
  for (const [obj, key, value] of [
    [ax.button, "AXTitle", "Send"],
    [ax.button, "AXEnabled", false],
    [ax.app, "AXFocusedWindow", { ...ax.win }],
    [ax, "overlay", { ...ax.button }],
    // The system couldn't say.
    [ax.button, "actions", null],
  ]) {
    const old = obj[key];
    obj[key] = value;
    assert.equal(ax.matches(request), false, key);
    assert.equal(ax.press(request), false, key);
    obj[key] = old;
  }
  assert.deepEqual(ax.performed, []);
});

test("Mac buttons and boolean checkboxes work without numeric lookups", (t) => {
  const ax = fixture(t, { numbers: false });
  ax.add({ AXRole: "AXCheckBox", AXValue: false });
  const { window, controls } = ax.snapshot();
  assert.equal(controls[0].role, "button");
  assert.equal(controls[1].state, false);
  assert.equal(ax.matches({ window, control: controls[1] }), true);
});

test("Mac state checks stay on the same control and read only boolean choices", (t) => {
  const ax = fixture(t);
  const box = ax.add({ AXRole: "AXCheckBox", AXValue: 0 });
  ax.add({ AXRole: "AXRadioButton", AXValue: 1 });
  ax.add({ AXRole: "AXTab", AXSelected: true });
  ax.add({ AXRole: "AXMenuItem", AXExpanded: false });
  ax.add({ AXRole: "AXCheckBox", AXValue: 2 });
  ax.add({ AXRole: "AXSwitch", AXValue: "private" });
  const { window, controls } = ax.snapshot();
  assert.deepEqual(
    controls.map((c) => c.state),
    [undefined, false, true, true, false, undefined, undefined],
  );
  assert.doesNotMatch(JSON.stringify(controls), /private/);
  const original = { window, control: controls[1] };
  const checked = { window, control: { ...controls[1], state: true } };
  assert.equal(ax.matches(original), true);
  assert.equal(ax.matches(checked), false);
  box.AXValue = 1;
  assert.equal(ax.matches(original), false);
  assert.equal(ax.matches(checked), true);
  ax.win.AXChildren[1] = { ...box };
  assert.equal(ax.matches(checked), false);
  assert.deepEqual(ax.performed, []);
});

test("macOS distinguishes replacement controls and invalidates failed observations", (t) => {
  const ax = fixture(t);
  const first = target(ax);
  ax.win.AXChildren[0] = { ...ax.button };
  const next = target(ax);
  assert.equal(next.window, first.window);
  assert.notEqual(next.control.id, first.control.id);
  assert.equal(ax.press(first), false);
  assert.equal(ax.matches(next), true);
  ax.trusted = false;
  assert.equal(ax.snapshot(), null);
  ax.trusted = true;
  assert.equal(ax.press(next), false);
  assert.deepEqual(ax.performed, []);
});

test("macOS accepts a caption only as a direct child of its control", (t) => {
  const ax = fixture(t);
  const request = target(ax);
  ax.overlay = { pid: ax.app.pid, AXRole: "AXStaticText", AXParent: ax.button };
  assert.equal(ax.matches(request), true);
  ax.overlay.AXRole = "AXLink";
  assert.equal(ax.matches(request), false);
  ax.overlay.AXRole = "AXImage";
  ax.overlay.AXParent = { ...ax.button };
  assert.equal(ax.matches(request), false);
  assert.deepEqual(ax.performed, []);
});

test("macOS stops after cancellation or lost focus at the last check, never retries a timeout", (t) => {
  const ax = fixture(t);
  const request = target(ax);
  const signal = { aborted: false };
  let n = 0;
  ax.onFocus = () => {
    if (++n === 2) signal.aborted = true;
  };
  assert.equal(ax.press({ ...request, signal }), false);
  n = 0;
  ax.onFocus = () => {
    if (++n === 2) ax.app.AXFrontmost = false;
  };
  assert.equal(ax.press(request), false);
  assert.deepEqual(ax.performed, []);
  ax.app.AXFrontmost = true;
  ax.result = -25204;
  assert.equal(ax.press(request), false);
  assert.equal(ax.press(request), false);
  assert.equal(ax.performed.length, 1);
});

test("macOS limits traversal and never presses non-buttons", (t) => {
  const ax = fixture(t);
  ax.button.AXRole = "AXLink";
  for (let i = 0; i < 400; i++) ax.add({ AXRole: "AXStaticText" });
  const request = target(ax);
  assert.equal(request.control.role, "link");
  assert.equal(
    ax.reads.filter(({ keys }) => keys.includes("AXSubrole")).length,
    256,
  );
  assert.equal(ax.matches(request), true);
  assert.equal(ax.press(request), false);
  assert.deepEqual(ax.performed, []);
});

test("pointing by name looks past the first 64 Mac controls and needs a complete search", async (t) => {
  const ax = fixture(t);
  const marks = [];
  const guard = new Guard({
    access: new Access(ax),
    bounds: () => ({ x: -800, y: 0, width: 800, height: 600 }),
    showLabel: (mark) => marks.push(mark),
  });
  // A grid of distinct, visible buttons. Save is first and last.
  ax.win.AXChildren.length = 0;
  for (let i = 0; i < 65; i++) {
    ax.add({
      AXTitle: i === 0 || i === 64 ? "Save" : "Item " + i,
      AXPosition: {
        kind: 1,
        pair: [-790 + (i % 8) * 98, 10 + Math.floor(i / 8) * 50],
      },
    });
  }
  assert.equal(ax.snapshot().controls.length, 64);
  assert.equal(await guard.point("point to Save"), false);
  assert.deepEqual(marks, []);
  ax.win.AXChildren[0].AXTitle = "Close";
  assert.equal(await guard.point("point to Save"), true);
  assert.equal(marks.length, 1);
  assert.equal(marks[0].y, 708);
  // Even if the only label we saw was Save, the last node was never visited.
  while (ax.win.AXChildren.length < 257) ax.add({ AXRole: "AXStaticText" });
  assert.equal(await guard.point("point to Save"), false);
  assert.equal(marks.length, 1);
  assert.deepEqual(ax.performed, []);
});

test("a missing or timed-out Mac element cannot make another result unique", (t) => {
  for (const readError of [-25202, -25204]) {
    const ax = fixture(t);
    ax.add({ readError });
    assert.equal(ax.snapshot().controls.length, 1);
    assert.equal(ax.snapshot({ named: true }), null);
  }
});

test("macOS says which control gets the keys, without its name or text", (t) => {
  const ax = fixture(t);
  const field = ax.add({
    AXRole: "AXTextField",
    AXTitle: "private label",
    AXValue: "private words",
  });
  ax.app.AXFocusedUIElement = field;
  const first = ax.focus();
  assert.deepEqual(first, {
    window: first.window,
    frame: { x: -800, y: 0, width: 800, height: 600 },
    field: { id: first.field.id, x: -650, y: 75.5, width: 80, height: 30 },
  });
  assert.doesNotMatch(JSON.stringify(first), /private/);
  for (const { keys } of ax.reads)
    for (const key of ["AXValue", "AXTitle", "AXDescription"])
      assert(!keys.includes(key));
  // Looking at the buttons in between changes nothing.
  ax.snapshot();
  assert.deepEqual(ax.focus(), first);
  field.AXPosition.pair[1] += 40;
  assert.equal(ax.focus().field.id, first.field.id);
  assert.equal(ax.focus().field.y, 115.5);
  // Another control, or the same place in another window, gets another ID.
  ax.app.AXFocusedUIElement = { ...field };
  const next = ax.focus();
  assert.equal(next.window, first.window);
  assert.notEqual(next.field.id, first.field.id);
  // Going back to the first one is noticed, also after one missing answer.
  ax.app.AXFocusedUIElement = field;
  assert.equal(ax.focus().field.id, first.field.id);
  const { AXSize } = field;
  delete field.AXSize;
  assert.equal(ax.focus().field, null);
  field.AXSize = AXSize;
  assert.equal(ax.focus().field.id, first.field.id);
  ax.app.AXFocusedWindow = { ...ax.win };
  assert.notEqual(ax.focus().window, first.window);
});

test("macOS never guesses which control gets the keys", (t) => {
  const ax = fixture(t);
  for (const el of [
    undefined,
    ax.win,
    ax.app,
    { ...ax.button, pid: process.pid },
    { ...ax.button, AXSize: undefined },
  ]) {
    ax.app.AXFocusedUIElement = el;
    const { window, frame, field } = ax.focus();
    assert(window && frame);
    assert.equal(field, null);
  }
  ax.app.AXFocusedUIElement = ax.button;
  // The focus moved to another app while it was being read.
  let n = 0;
  ax.onFocus = () => {
    if (++n === 3) ax.app.AXFrontmost = false;
  };
  assert.equal(ax.focus(), null);
  assert.equal(ax.focus(), null);
  ax.app.AXFrontmost = true;
  ax.onFocus = null;
  assert.equal(ax.focus({ signal: { aborted: true } }), null);
  ax.trusted = false;
  assert.equal(ax.focus(), null);
});

test("Mac hit tests skip Opensky windows for both a button and a background anchor", (t) => {
  const ax = fixture(t);
  const request = target(ax);
  const ownWindows = [{ x: -730, y: 75, width: 40, height: 30 }];
  ax.hits.length = 0;
  assert.equal(ax.matches({ ...request, ownWindows }), false);
  assert.equal(ax.press({ ...request, ownWindows }), false);
  assert.deepEqual(ax.snapshot({ ownWindows }).controls, []);
  assert.deepEqual(ax.hits, []);
  const at = { x: -400, y: 300 };
  ax.app.AXFrontmost = false;
  ax.middle = { pid: ax.app.pid, AXWindow: ax.win };
  const blocked = [{ x: -400, y: 300, width: 10, height: 10 }];
  assert.equal(ax.snapshot({ at, ownWindows: blocked }), null);
  assert.deepEqual(ax.hits, []);
  const snapshot = ax.snapshot({ at, ownWindows: [{ ...blocked, x: -410 }] });
  assert.equal(snapshot.controls.length, 1);
  const background = {
    at,
    window: snapshot.window,
    control: snapshot.controls[0],
  };
  ax.hits.length = 0;
  assert.equal(ax.matches({ ...background, ownWindows: blocked }), false);
  assert.equal(ax.press({ ...background, ownWindows: blocked }), false);
  assert.deepEqual(ax.hits, []);
  assert.deepEqual(ax.performed, []);
  assert.equal(ax.press(background), true);
  assert.deepEqual(ax.performed, [[ax.button, "AXPress"]]);
});

test("a Mac worker gets fresh, complete window bounds or forgets the old target", async (t) => {
  const { EventEmitter } = require("node:events");
  const { readFileSync } = require("node:fs");
  const { compileFunction } = require("node:vm");
  const jobs = [];
  class Worker extends EventEmitter {
    postMessage({ method, target }) {
      if (method === "close") return queueMicrotask(() => this.emit("exit", 0));
      jobs.push([method, target.ownWindows]);
      this.emit("message", true);
    }
  }
  let bounds;
  const other = { x: 40, y: 0, width: 100, height: 50 };
  const list = [
    { isVisible: () => false },
    { isVisible: () => true, getBounds: () => other },
    { isVisible: () => true, getBounds: () => bounds() },
  ];
  const load = (name) => {
    if (name === "node:worker_threads") return { Worker };
    assert.equal(name, "electron");
    return { BrowserWindow: { getAllWindows: () => list } };
  };
  load.resolve = () => "synthetic";
  const filename = require.resolve("../app/controls/platform");
  const boot = compileFunction(
    readFileSync(filename, "utf8") +
      "\nreturn module.exports.platformAccess();",
    ["require", "process", "module"],
    { filename },
  );
  const access = boot(load, { platform: "darwin" }, {});
  t.after(() => access.close());
  const start = { ...other, x: -810 },
    moved = { ...other, x: -105 };
  for (const invalid of [
    () => {
      throw Error("closed");
    },
    () => ({ ...other, width: Infinity }),
    () => ({ ...other, height: 0 }),
  ]) {
    jobs.length = 0;
    bounds = () => start;
    assert.equal(await access.run("snapshot"), true);
    bounds = () => moved;
    assert.equal(await access.run("matches"), true);
    bounds = invalid;
    assert.equal(await access.run("press"), null);
    bounds = () => start;
    assert.equal(await access.run("press"), null);
    assert.deepEqual(jobs, [
      ["snapshot", [other, start]],
      ["matches", [other, moved]],
    ]);
  }
});

test("macOS tells an address bar from a box in the page", (t) => {
  const ax = fixture(t);
  const { pid } = ax.app;
  const inside = (...roles) => {
    let parent = ax.win;
    for (const AXRole of roles) parent = { pid, AXRole, AXParent: parent };
    return parent;
  };
  const field = ax.add({ AXRole: "AXTextField" });
  ax.app.AXFocusedUIElement = field;
  for (const [parent, toolbar] of [
    [inside("AXGroup", "AXToolbar", "AXGroup"), true],
    [inside("AXGroup"), undefined],
    // A page can call its own parts a toolbar.
    [inside("AXWebArea", "AXToolbar"), undefined],
    [inside("AXToolbar", "AXWebArea"), undefined],
    [undefined, undefined],
  ]) {
    field.AXParent = parent;
    assert.equal(ax.focus().field.toolbar, toolbar);
  }
  field.AXParent = inside("AXToolbar");
  field.AXRole = "AXButton";
  assert.equal(ax.focus().field.toolbar, undefined);
});

test("macOS can read a browser that hasn't said yet that it has the keyboard", (t) => {
  const ax = fixture(t);
  const { pid } = ax.app;
  ax.desktop.AXFocusedApplication = null;
  assert.equal(ax.snapshot(), null);
  const { window, owner } = ax.snapshot({ front: pid });
  assert.equal(owner, pid);
  assert.equal(ax.focus({ front: pid }).window.length, 36);
  assert.equal(typeof window, "string");
  // Never Opensky itself, nor an app that isn't in front after all.
  assert.equal(ax.snapshot({ front: process.pid }), null);
  ax.app.AXFrontmost = false;
  assert.equal(ax.snapshot({ front: pid }), null);
});

test("macOS raises only this app's own window on the chosen screen", (t) => {
  const ax = fixture(t);
  const { pid } = ax.app;
  const window = (x, more) => ({
    ...ax.win,
    AXSubrole: "AXStandardWindow",
    AXPosition: { kind: 1, pair: [x, 0] },
    ...more,
  });
  const here = window(100),
    there = window(2100);
  ax.app.AXWindows = [there, window(100, { AXSubrole: "AXUnknown" }), here];
  const area = { x: 0, y: 0, width: 2000, height: 1000 };
  assert.equal(ax.raise({ pid, area }), true);
  assert.deepEqual(
    ax.performed.map(([el, name]) => [el === here, name]),
    [
      [true, "AXMain"],
      [true, "AXRaise"],
    ],
  );
  ax.performed.length = 0;
  for (const [object, key, value] of [
    [ax.app, "AXFrontmost", false],
    [ax.app, "AXWindows", [there]],
    [here, "AXMinimized", true],
    [here, "pid", pid + 1],
    [ax, "trusted", false],
  ]) {
    const old = object[key];
    object[key] = value;
    assert.equal(ax.raise({ pid, area }), false, key);
    object[key] = old;
  }
  assert.equal(ax.raise({ pid, area, signal: { aborted: true } }), false);
  assert.deepEqual(ax.performed, []);
});

test("Mac words are read only when asked for, and never from a password box", async (t) => {
  const ax = fixture(t);
  const long = "Deb Okafor ".repeat(12).trim();
  ax.add({ AXRole: "AXStaticText", AXTitle: null, AXValue: "Total $42" });
  ax.add({
    AXRole: "AXTextField",
    AXTitle: null,
    AXPlaceholderValue: "City",
    AXValue: "Paris",
    AXFocused: true,
  });
  ax.add({
    AXRole: "AXTextField",
    AXSubrole: "AXSecureTextField",
    AXValue: "hunter2",
  });
  ax.add({ AXTitle: long });
  const plain = ax.snapshot();
  assert.equal(plain.text, undefined);
  assert.doesNotMatch(JSON.stringify(plain), /Paris|Total/);
  assert(!ax.reads.some(({ keys }) => keys.includes("AXPlaceholderValue")));
  const hits = ax.hits.length;
  const { controls, text } = ax.snapshot({ text: true });
  // A whole page is read without a hit test. The chosen button still gets one.
  assert.equal(ax.hits.length, hits);
  assert.deepEqual(
    controls.map((c) => c.name),
    ["Save"],
  );
  assert.deepEqual(
    text.map(({ role, name, value, focus }) => [role, name, value, focus]),
    [
      ["text", "Total $42", undefined, undefined],
      ["textbox", "City", "Paris", true],
      ["text", long, undefined, undefined],
    ],
  );
  assert.equal(target(ax).control.id, controls[0].id);
  ax.snapshot({ text: true });
  ax.overlay = { ...ax.button };
  const { window } = ax.snapshot({ text: true });
  assert.equal(ax.matches({ window, control: controls[0] }), false);
});

test("a greyed-out Mac button is only mentioned, and only among the words", (t) => {
  const ax = fixture(t);
  ax.add({ AXTitle: "Move to…", AXEnabled: false });
  assert.doesNotMatch(JSON.stringify(ax.snapshot()), /Move to/);
  const { controls, text } = ax.snapshot({ text: true });
  assert(!controls.some(({ name }) => name === "Move to…"));
  assert.deepEqual(
    text.map(({ role, name }) => [role, name]),
    [["text", "Move to… (can’t be used yet)"]],
  );
});

test("Mac words come once, and a long document isn't an empty one", (t) => {
  const ax = fixture(t);
  const heading = { AXRole: "AXStaticText", AXTitle: null, AXValue: "Amount" };
  // The same place, as in the headings of a table, and then another one.
  ax.add(heading);
  ax.add(heading);
  ax.add({ ...heading, AXPosition: { kind: 1, pair: [120, 160] } });
  ax.add({
    AXRole: "AXTextArea",
    AXTitle: "Notes",
    AXValue: "word ".repeat(2000),
  });
  const { text } = ax.snapshot({ text: true });
  assert.deepEqual(
    text.map(({ name }) => name),
    ["Amount", "Amount", "Notes"],
  );
  assert.equal(text[2].value.length, 4000);
});

test("a press on a Mac gets longer to answer than a question", (t) => {
  const ax = fixture(t);
  const first = target(ax);
  assert.equal(ax.patience, 0.04);
  assert.equal(ax.press(first), true);
  assert.equal(ax.patient, 0.4);
});

test("an app is asked for the page that it leaves out, and says where it shows", (t) => {
  const ax = fixture(t);
  const page = {
    AXRole: "AXWebArea",
    AXTitle: null,
    // Taller than the window, as a page that was scrolled.
    AXPosition: { kind: 1, pair: [-700, -300] },
    AXSize: { kind: 2, pair: [600, 1000] },
    AXChildren: [],
  };
  const area = ax.add(page);
  const empty = ax.snapshot({ text: true });
  assert.equal(empty.pages, 0);
  assert.equal(empty.waking, true);
  assert.equal(empty.view, undefined);
  const asked = () => ax.performed.map(([, name]) => name);
  assert.deepEqual(asked(), ["AXManualAccessibility"]);
  area.AXChildren.push(ax.button);
  const full = ax.snapshot({ text: true });
  assert.equal(full.pages, 1);
  assert.equal(full.waking, false);
  assert.deepEqual(full.view, { x: -700, y: 0, width: 600, height: 600 });
  // Only once, and never for somebody who only wants the buttons.
  assert.equal(asked().length, 1);
  assert.equal(ax.snapshot().pages, undefined);
});
