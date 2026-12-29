// Worker only. AX identities are retained locally. No window titles or native
// pointers leave this adapter. Field contents and other words only do when the
// caller asks for text, which a person has to turn on.
const { randomUUID } = require("node:crypto");
const { cleanName }: typeof import("./map") = require("./map");
const { mostlyIn }: typeof import("../share") = require("../share");

const roles = new Map([
  ["AXButton", "button"],
  ["AXLink", "link"],
  ["AXCheckBox", "checkbox"],
  ["AXTab", "tab"],
  ["AXTabButton", "tab"],
  ["AXRadioButton", "radio"],
  ["AXMenuItem", "menuitem"],
  ["AXSwitch", "switch"],
]);
const containers = new Set([
  "AXGroup",
  "AXToolbar",
  "AXWebArea",
  "AXScrollArea",
  "AXSplitGroup",
  "AXTabGroup",
  "AXRadioGroup",
  "AXSheet",
  "AXDrawer",
  "AXPopover",
  "AXList",
  "AXTable",
  "AXOutline",
  "AXRow",
  "AXCell",
  "AXGrid",
  "AXMenu",
]);
// Only while reading a window's words, for somebody who turned that on. Password
// boxes are left out before their kind is even looked at.
const fieldRoles = new Set(["AXTextField", "AXTextArea", "AXComboBox"]);
const textContainers = new Set(["AXHeading", "AXLayoutArea"]);
const mostNodes = 1500;
const area = (box?) => (box ? box.width * box.height : 0);
// The part of a box that lies in another one, or null.
function within(outer, box) {
  if (!box) return null;
  const x = Math.max(outer.x, box.x),
    y = Math.max(outer.y, box.y);
  const width = Math.min(outer.x + outer.width, box.x + box.width) - x,
    height = Math.min(outer.y + outer.height, box.y + box.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}
// How long an app gets to put its page together for the first reader.
const wakes = 1000;
// macOS draws these without a title. A screen reader gets the name from the
// kind of button.
const windowButtons = new Map([
  ["AXCloseButton", "Close"],
  ["AXMinimizeButton", "Minimize"],
  ["AXZoomButton", "Zoom"],
  ["AXFullScreenButton", "Full screen"],
]);
const fields = ["id", "role", "name", "x", "y", "width", "height"];
const same = (a, b) => fields.every((key) => a[key] === b?.[key]);

function createAdapter(lib) {
  const bind = (prototype) => lib.func(prototype);
  const trusted = bind("bool AXIsProcessTrusted(void)");
  const system = bind("void *AXUIElementCreateSystemWide(void)");
  const application = bind("void *AXUIElementCreateApplication(int)");
  const getPid = bind("int AXUIElementGetPid(void *, _Out_ int *)");
  const timeout = bind("int AXUIElementSetMessagingTimeout(void *, float)");
  const attribute = bind(
    "int AXUIElementCopyAttributeValue(void *, void *, _Out_ void **)",
  );
  const multiple = bind(
    "int AXUIElementCopyMultipleAttributeValues(void *, void *, uint32_t, _Out_ void **)",
  );
  const children = bind(
    "int AXUIElementCopyAttributeValues(void *, void *, long, long, _Out_ void **)",
  );
  const hit = bind(
    "int AXUIElementCopyElementAtPosition(void *, float, float, _Out_ void **)",
  );
  const actions = bind("int AXUIElementCopyActionNames(void *, _Out_ void **)");
  const perform = bind("int AXUIElementPerformAction(void *, void *)");
  const unbox = bind("bool AXValueGetValue(void *, uint32_t, void *)");
  const retain = bind("void *CFRetain(void *)");
  const release = bind("void CFRelease(void *)");
  const equal = bind("bool CFEqual(void *, void *)");
  const type = bind("unsigned long CFGetTypeID(void *)");
  const bool = bind("bool CFBooleanGetValue(void *)");
  const length = bind("long CFStringGetLength(void *)");
  const makeString = bind(
    "void *CFStringCreateWithCString(void *, const char *, uint32_t)",
  );
  const getString = bind(
    "bool CFStringGetCString(void *, void *, long, uint32_t)",
  );
  const makeArray = bind("void *CFArrayCreate(void *, void **, long, void *)");
  const count = bind("long CFArrayGetCount(void *)");
  const at = bind("void *CFArrayGetValueAtIndex(void *, long)");
  const elementType = bind("unsigned long AXUIElementGetTypeID(void)")();
  const arrayType = bind("unsigned long CFArrayGetTypeID(void)")();
  const stringType = bind("unsigned long CFStringGetTypeID(void)")();
  const booleanType = bind("unsigned long CFBooleanGetTypeID(void)")();
  const valueType = bind("unsigned long AXValueGetTypeID(void)")();
  const utf8 = 0x08000100;

  const strBuf = Buffer.alloc(384);
  let longBuf;
  const pointBuf = new Float64Array(2);
  const extentBuf = new Float64Array(2);
  const numBuf = new Float64Array(1);
  const keyStrings = new Map();
  const keyArrays = new Map();
  function key(name) {
    let ref = keyStrings.get(name);
    if (!ref) {
      ref = makeString(null, name, utf8);
      if (!ref) throw Error("Missing AX result");
      keyStrings.set(name, ref);
    }
    return ref;
  }
  function keyArray(names) {
    const id = names.join();
    let ref = keyArrays.get(id);
    if (!ref) {
      ref = makeArray(null, names.map(key), names.length, null);
      if (!ref) throw Error("Missing AX result");
      keyArrays.set(id, ref);
    }
    return ref;
  }

  function string(ref) {
    if (!ref || type(ref) !== stringType) return "";
    const len = length(ref);
    if (len > 96) return "";
    strBuf.fill(0, 0, Math.min(strBuf.length, len * 4 + 1));
    if (!getString(ref, strBuf, strBuf.length, utf8)) return "";
    const end = strBuf.indexOf(0);
    const text = strBuf.toString("utf8", 0, end < 0 ? strBuf.length : end);
    return text.length === len ? text : "";
  }
  // Words on the page can be longer than any button.
  function words(ref) {
    if (!ref || type(ref) !== stringType) return "";
    const len = length(ref);
    // A long document isn't an empty one. Only its beginning is used.
    if (!len || len > 200_000) return "";
    if (!(longBuf?.length > len * 4))
      longBuf = Buffer.alloc(Math.max(4000, len) * 4 + 1);
    longBuf.fill(0, 0, len * 4 + 1);
    if (!getString(ref, longBuf, longBuf.length, utf8)) return "";
    return longBuf.toString("utf8", 0, longBuf.indexOf(0)).slice(0, 4000);
  }
  function flag(ref) {
    return ref != null && type(ref) === booleanType ? bool(ref) : null;
  }
  // Some apps use a number for AXValue. Ordinary buttons, boolean controls
  // and keyboard focus checks don't need the Core Foundation number API.
  let numeric;
  function choice(ref) {
    if (ref == null) return null;
    const kind = type(ref);
    if (kind === booleanType) return bool(ref);
    if (kind === stringType || kind === valueType) return null;
    numeric ??= {
      type: bind("unsigned long CFNumberGetTypeID(void)")(),
      get: bind("bool CFNumberGetValue(void *, long, void *)"),
    };
    if (kind !== numeric.type) return null;
    // kCFNumberDoubleType. A checkbox can also be mixed.
    if (!numeric.get(ref, 13, numBuf) || (numBuf[0] !== 0 && numBuf[0] !== 1))
      return null;
    return numBuf[0] === 1;
  }
  function pid(el) {
    const out = [0];
    return el && type(el) === elementType && !getPid(el, out) ? out[0] : 0;
  }
  function bounds(position, size) {
    // kAXValueTypeCGPoint and kAXValueTypeCGSize both store two CGFloats.
    if (
      !position ||
      !size ||
      type(position) !== valueType ||
      type(size) !== valueType ||
      !unbox(position, 1, pointBuf) ||
      !unbox(size, 2, extentBuf)
    )
      return null;
    const x = pointBuf[0],
      y = pointBuf[1],
      width = extentBuf[0],
      height = extentBuf[1];
    return Number.isFinite(x) &&
      Number.isFinite(y) &&
      Number.isFinite(width) &&
      Number.isFinite(height) &&
      width > 0 &&
      height > 0
      ? { x, y, width, height }
      : null;
  }

  // The control that gets the keys, kept only to tell whether it's still the
  // same one. Its name and text are never read.
  // A few are kept, because a busy app can fail to answer once, and people go
  // back and forth.
  const kept = { win: [], el: [] };
  function forget() {
    for (const list of Object.values(kept))
      for (const { ref } of list.splice(0)) release(ref);
  }
  function remember(list, ref) {
    const i = list.findIndex((known) => equal(known.ref, ref));
    const [found] = i < 0 ? [] : list.splice(i, 1);
    if (!found) retain(ref);
    list.unshift(found ?? { ref, id: randomUUID() });
    if (list.length > 4) release(list.pop().ref);
    return list[0].id;
  }

  // Chrome and apps built like it leave their page out until a reader shows up.
  // Chrome takes a question about the app itself for that. Electron has an
  // attribute of its own, which other apps refuse. True while it's worth waiting.
  let woken: { owner: number; at: number } | undefined;
  function wake(app, owner) {
    if (woken?.owner !== owner) {
      const set = bind(
        "int AXUIElementSetAttributeValue(void *, void *, void *)",
      );
      const out = [null];
      if (attribute(app, key("AXFrontmost"), out) || out[0] == null)
        return false;
      const done = set(app, key("AXManualAccessibility"), out[0]) === 0;
      release(out[0]);
      woken = { owner, at: done ? performance.now() : -Infinity };
    }
    return performance.now() - woken.at < wakes;
  }

  let saved;
  function dispose() {
    forget();
    drop();
    for (const ref of keyArrays.values()) release(ref);
    keyArrays.clear();
    for (const ref of keyStrings.values()) release(ref);
    keyStrings.clear();
  }
  function drop() {
    if (!saved) return;
    for (const { el } of saved.items) release(el);
    release(saved.win);
    saved = undefined;
  }

  function run(
    target,
    press,
    {
      signal,
      at: anchor,
      named = false,
      text = false,
      ownWindows = [],
      front: known,
    }: {
      signal?: AbortSignal;
      at?: any;
      named?: boolean;
      text?: boolean;
      ownWindows?: any;
      front?: number;
    } = {},
  ) {
    const asking = target === "focus";
    const reading = target === null;
    const fail = reading || asking ? null : false;
    const previousSnapshot = saved;
    const deadline = performance.now() + (text ? 1000 : reading ? 160 : 240);
    const owned = [];
    function check() {
      if (signal?.aborted || performance.now() >= deadline)
        throw Error("AX cancelled");
    }
    function own(ref) {
      if (!ref) throw Error("Missing AX result");
      owned.push(ref);
      return ref;
    }
    function copy(fn, el, ...args) {
      check();
      const out = [null];
      const code = fn(el, ...args, out);
      if (code === -25201 && fn === children && named) {
        const list = copy(attribute, el, args[0]);
        if (list && type(list) !== arrayType)
          throw Error("Invalid AX children");
        return list;
      }
      if (code) {
        // Unsupported attributes and absent values are normal. A stale
        // element or failed call could hide another match for the name.
        if (named && code !== -25205 && code !== -25212)
          throw Error("Incomplete AX search");
        return null;
      }
      return own(out[0]);
    }
    function read(el, ...names) {
      const values = copy(multiple, el, keyArray(names), 0);
      if (
        !values ||
        type(values) !== arrayType ||
        count(values) !== names.length
      )
        return [];
      return names.map((_, i) => at(values, i));
    }

    try {
      check();
      if (!trusted()) return fail;
      const desktop = own(system());
      // A system-wide AX hit on one of our own windows can call AppKit
      // synchronously on this worker. Checking the returned pid is too late.
      function hitAt(x, y) {
        for (const box of ownWindows)
          if (
            x >= box.x &&
            x < box.x + box.width &&
            y >= box.y &&
            y < box.y + box.height
          )
            return null;
        return copy(hit, desktop, x, y);
      }
      function focus() {
        // The user is in a different app. Resolve the visible window at the
        // chosen point without raising it or sending a mouse event.
        let app, background;
        if (anchor) {
          const point = hitAt(anchor.x, anchor.y);
          if (!point || timeout(point, 0.04)) return null;
          background = copy(attribute, point, key("AXWindow")) || point;
          const id = pid(background);
          if (id <= 0 || id === process.pid) return null;
          app = own(application(id));
        } else {
          app = copy(attribute, desktop, key("AXFocusedApplication"));
          // Chrome doesn't show up there until somebody has asked it something
          // directly. It still has to say itself that it's in front.
          if (!app && known > 0 && known !== process.pid)
            app = own(application(known));
        }
        const owner = pid(app);
        // Setting a timeout on the system-wide object changes the entire
        // process. Limit individual application/element calls instead.
        if (owner <= 0 || owner === process.pid || timeout(app, 0.04))
          return null;
        const [front, hidden, focused] = read(
          app,
          "AXFrontmost",
          "AXHidden",
          "AXFocusedWindow",
        );
        const win = background || focused;
        if (
          flag(front) !== !anchor ||
          flag(hidden) !== false ||
          pid(win) !== owner ||
          timeout(win, 0.04)
        )
          return null;
        const [role, minimized, pos, size] = read(
          win,
          "AXRole",
          "AXMinimized",
          "AXPosition",
          "AXSize",
        );
        const rect = bounds(pos, size);
        if (!rect || string(role) !== "AXWindow" || flag(minimized))
          return null;
        return { app, win, owner, rect };
      }
      const active = focus();
      if (!active) return fail;
      const { app, win, owner, rect } = active;
      const current = saved && saved.owner === owner && equal(saved.win, win);
      function stillFocused() {
        const latest = focus();
        return (
          latest?.owner === owner &&
          equal(latest.win, win) &&
          Object.keys(rect).every((key) => rect[key] === latest.rect[key])
        );
      }
      if (asking) {
        let el = copy(attribute, app, key("AXFocusedUIElement")),
          box = null;
        // A window or an app that names itself says nothing about the control.
        // Web pages can live in another process of the same app.
        const from = pid(el);
        if (
          from > 0 &&
          from !== process.pid &&
          !equal(el, win) &&
          !equal(el, app)
        ) {
          timeout(el, 0.04);
          box = bounds(
            ...(read(el, "AXPosition", "AXSize") as [unknown, unknown]),
          );
        }
        if (!box) el = null;
        if (!stillFocused()) return null;
        return {
          window: remember(kept.win, win),
          frame: { ...rect },
          field: box && {
            id: remember(kept.el, el),
            ...box,
            ...(inToolbar(el) && { toolbar: true }),
          },
        };
      }
      // A text field in the window's own toolbar, such as an address bar. One
      // inside a web page never counts, whatever the page calls its parts.
      function inToolbar(el) {
        if (string(copy(attribute, el, key("AXRole"))) !== "AXTextField")
          return false;
        let found = false;
        for (let i = 0; i < 16; i++) {
          el = copy(attribute, el, key("AXParent"));
          if (pid(el) !== owner || timeout(el, 0.04)) return false;
          if (equal(el, win)) return found;
          const role = string(copy(attribute, el, key("AXRole")));
          if (role === "AXWebArea") return false;
          found ||= role === "AXToolbar";
        }
        return false;
      }
      if (text) copy(attribute, app, key("AXRole"));
      let pages = 0,
        view;
      const queue = [],
        items = [],
        said = [],
        told = new Set();
      const most = text ? mostNodes : 256;
      function hitControl(el, x, y) {
        // Some AX providers hit the caption/icon inside a control. Do not
        // follow an interactive child, a different process or an overlay.
        const top = hitAt(x, y);
        if (!top) return false;
        if (equal(el, top)) return true;
        if (pid(top) !== owner || timeout(top, 0.04)) return false;
        const [kind, parent] = read(top, "AXRole", "AXParent");
        return (
          ["AXStaticText", "AXImage"].includes(string(kind)) &&
          pid(parent) === owner &&
          equal(el, parent)
        );
      }

      function inspect(el, enqueue?) {
        const processId = pid(el);
        if (processId && processId !== owner) return null;
        if (!processId || timeout(el, 0.04)) {
          if (named) throw Error("Incomplete AX search");
          return null;
        }
        const [kind, sub, hidden, enabled] = read(
          el,
          "AXRole",
          "AXSubrole",
          "AXHidden",
          "AXEnabled",
        );
        const role = string(kind),
          subrole = string(sub);
        // “Move” is greyed out until something is selected. Knowing that it's
        // there keeps a reader from settling for the button next to it.
        if (
          text &&
          roles.has(role) &&
          !flag(hidden) &&
          flag(enabled) === false
        ) {
          readText(el, role);
          return null;
        }
        if (
          flag(hidden) ||
          flag(enabled) === false ||
          subrole === "AXSecureTextField"
        )
          return null;
        if (containers.has(role) || (text && textContainers.has(role))) {
          const filled = enqueue?.(el);
          if (role === "AXWebArea" && filled) {
            pages++;
            const box = within(
              rect,
              bounds(
                ...(read(el, "AXPosition", "AXSize") as [unknown, unknown]),
              ),
            );
            if (box && !(area(view) >= area(box))) view = box;
          }
          return null;
        }
        if (text && (role === "AXStaticText" || fieldRoles.has(role))) {
          readText(el, role);
          return null;
        }
        if (!roles.has(role) || flag(enabled) !== true) return null;
        // Only request labels on known controls. Never visit a field's children.
        const [parent, pos, size, title, description] = read(
          el,
          "AXWindow",
          "AXPosition",
          "AXSize",
          "AXTitle",
          "AXDescription",
        );
        if (pid(parent) !== owner || !equal(win, parent)) return null;
        const box = bounds(pos, size);
        if (!box) return null;
        if (
          box.x < rect.x ||
          box.x + box.width > rect.x + rect.width ||
          box.y < rect.y ||
          box.y + box.height > rect.y + rect.height
        )
          return null;
        const name = cleanName(
          string(title) || string(description) || windowButtons.get(subrole),
        );
        if (!name) {
          // Too long for a button's name, but still words on the screen.
          const long = text && (words(title) || words(description));
          if (long) said.push({ role: "text", name: long, ...box });
          return null;
        }
        // System-wide AX hit testing respects z order, including other apps.
        // That's slow for a whole page, so there only the chosen one is asked
        // for, right before the click.
        if (
          !text &&
          !hitControl(el, box.x + box.width / 2, box.y + box.height / 2)
        )
          return null;
        const canonical =
          subrole === "AXSwitch"
            ? "switch"
            : subrole === "AXTabButton"
              ? "tab"
              : roles.get(role);
        // AXValue can contain private text. Only ask on these non-editable
        // roles and never copy a string or an indeterminate value.
        let state;
        if (canonical === "menuitem") state = flag(read(el, "AXExpanded")[0]);
        else if (canonical === "tab") {
          const [selected, value] = read(el, "AXSelected", "AXValue");
          state = flag(selected) ?? choice(value);
        } else if (["checkbox", "radio", "switch"].includes(canonical))
          state = choice(read(el, "AXValue")[0]);
        return {
          role: canonical,
          name,
          ...box,
          ...(state != null && { state }),
        };
      }
      // Static words, or a box with what was typed in it.
      function readText(el, role) {
        const [value, title, description, hint, focused, pos, size] = read(
          el,
          "AXValue",
          "AXTitle",
          "AXDescription",
          "AXPlaceholderValue",
          "AXFocused",
          "AXPosition",
          "AXSize",
        );
        const box = bounds(pos, size);
        if (
          !box ||
          box.x + box.width <= rect.x ||
          box.x >= rect.x + rect.width ||
          box.y + box.height <= rect.y ||
          box.y >= rect.y + rect.height
        )
          return;
        if (role === "AXStaticText") {
          const name = words(value) || words(title) || words(description);
          // Chromium lists the headings of a table a second time.
          const place = JSON.stringify([name, box]);
          if (name && !told.has(place))
            said.push({ role: "text", name, ...box });
          told.add(place);
          return;
        }
        if (roles.has(role)) {
          const name = cleanName(string(title) || string(description));
          if (name)
            said.push({
              role: "text",
              name: name + " (can’t be used yet)",
              ...box,
            });
          return;
        }
        said.push({
          role: "textbox",
          name: words(title) || words(description) || words(hint),
          value: words(value),
          ...(flag(focused) && { focus: true }),
          ...box,
        });
      }

      if (!reading) {
        if (!current || saved.used || target?.window !== saved.id) return false;
        const item = saved.items.find(({ control }) =>
          same(control, target.control),
        );
        if (!item || (press && item.control.role !== "button")) return false;
        const { el, control } = item;
        const action = key("AXPress");
        // Brave can show a web page's button without a press action. It's still
        // the same button, so everything below has to hold for it too.
        let supported = control.role !== "button";
        if (control.role === "button") {
          const list = copy(actions, el);
          if (!list || type(list) !== arrayType) return false;
          const total = count(list);
          if (total > 64) return false;
          for (let i = 0; i < total; i++) {
            if (equal(at(list, i), action)) {
              supported = true;
              break;
            }
          }
        }
        const live = inspect(el);
        if (
          !live ||
          !same({ id: control.id, ...live }, control) ||
          live.state !== target.control.state ||
          !stillFocused()
        )
          return false;
        // Preserve identity across a fresh snapshot, but never replay an
        // activation, including when the application fails to acknowledge it.
        check();
        if (!press) return true;
        // Nothing was sent. The caller may use the real pointer instead.
        if (!supported) return "pointer";
        saved.used = true;
        // An app answers only after it did the work, which takes longer than
        // saying what a button is called.
        timeout(el, 0.4);
        return perform(el, action) === 0;
      }

      let truncated = false;
      function enqueue(el) {
        const room = most - queue.length;
        if (!room && !named) return false;
        // Ask for one extra reference to tell a full list from a cut one.
        // Only the first of them can ever be inspected.
        const list =
          copy(children, el, key("AXVisibleChildren"), 0, room + 1) ||
          copy(children, el, key("AXChildren"), 0, room + 1);
        if (!list || type(list) !== arrayType) return false;
        if (count(list) > room) truncated = true;
        for (let i = 0; i < Math.min(room, count(list)); i++)
          queue.push(at(list, i));
        return count(list) > 0;
      }
      enqueue(win);
      for (const el of queue) {
        if (named && truncated) break;
        if (
          (!named && !text && items.length >= 64) ||
          performance.now() > deadline - 30
        ) {
          truncated = true;
          break;
        }
        const data = inspect(el, enqueue);
        if (
          !data ||
          items.some(
            (item) =>
              item.control.role === data.role &&
              item.control.x === data.x &&
              item.control.y === data.y &&
              item.control.width === data.width &&
              item.control.height === data.height &&
              equal(item.el, el),
          )
        )
          continue;
        const previous =
          current &&
          saved.items.find(
            (item) => item.control.role === data.role && equal(item.el, el),
          );
        items.push({
          el,
          control: { id: previous?.control.id ?? randomUUID(), ...data },
        });
      }
      if (!stillFocused()) return null;
      check();
      const id = current ? saved.id : randomUUID();
      drop();
      saved = { owner, id, win: retain(win), items };
      for (const item of items) retain(item.el);
      return {
        window: id,
        owner,
        frame: { ...rect },
        truncated,
        controls: items.map(({ control }) => ({ ...control })),
        ...(text && {
          text: said,
          pages,
          ...(view && { view }),
          waking: !pages && wake(app, owner),
        }),
      };
    } catch {
      return fail;
    } finally {
      if (reading && saved === previousSnapshot) drop();
      while (owned.length) release(owned.pop());
    }
  }
  // Give the keyboard to this app's window on one screen, if it has one there.
  // Only for the app in front, right after Opensky opened it. Presses nothing.
  function raise({ pid: owner, area, signal }) {
    const owned = [];
    const get = (el, name) => {
      const out = [null];
      if (signal?.aborted || attribute(el, key(name), out) || out[0] == null)
        return null;
      owned.push(out[0]);
      return out[0];
    };
    try {
      if (!trusted() || owner === process.pid) return false;
      const app = application(owner);
      if (!app) return false;
      owned.push(app);
      if (timeout(app, 0.04)) return false;
      const yes = get(app, "AXFrontmost");
      if (!flag(yes)) return false;
      const list = get(app, "AXWindows");
      if (!list || type(list) !== arrayType) return false;
      for (let i = 0; i < Math.min(count(list), 32); i++) {
        const win = at(list, i);
        if (pid(win) !== owner || timeout(win, 0.04)) continue;
        if (
          string(get(win, "AXSubrole")) !== "AXStandardWindow" ||
          flag(get(win, "AXMinimized"))
        )
          continue;
        const box = bounds(get(win, "AXPosition"), get(win, "AXSize"));
        if (!box || !mostlyIn(box, area)) continue;
        if (signal?.aborted) return false;
        const set = bind(
          "int AXUIElementSetAttributeValue(void *, void *, void *)",
        );
        const main = set(win, key("AXMain"), yes) === 0;
        return perform(win, key("AXRaise")) === 0 && main;
      }
      return false;
    } catch {
      return false;
    } finally {
      while (owned.length) release(owned.pop());
    }
  }
  return {
    raise,
    snapshot: (options) => run(null, false, options),
    matches: (target) => run(target ?? {}, false, target ?? {}),
    press: (target) => run(target ?? {}, true, target ?? {}),
    focus: (options) => run("focus", false, options),
    dispose,
  };
}

const driver: { createAdapter: typeof createAdapter } & Partial<
  ReturnType<typeof createAdapter>
> = { createAdapter };
export = driver;
if (process.platform === "darwin") {
  const lib = require("koffi").load(
    "/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices",
  );
  const adapter = createAdapter(lib);
  process.once("exit", adapter.dispose);
  Object.assign(driver, adapter);
}
