// Opt-in only. Fixed prompts and upstream's public PNG. No desktop driver.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const preview = require(
  process.platform === "win32"
    ? "../.deps/ComputerUse-win/resources/app/app/preview.cjs"
    : "../.deps/mac-preview/app/preview.cjs",
);
const item = {
  name: "Next",
  role: "button",
  left: 0,
  top: 0,
  w: 20,
  h: 20,
  x: 10,
  y: 10,
  target: { window: "fixture", control: { id: "next" } },
};
const img = fs.readFileSync(
  require("node:path").resolve(
    __dirname,
    "../.deps/opensky/docs/benchmarks/screenshots/permissions.png",
  ),
);
const secret = fs.readFileSync(0, "utf8").trim();
const pin = {},
  actions = [];
const ctx = {
  key: () => secret,
  guard: {
    signal: new AbortController().signal,
    map: async () => [item],
    select: async (i) => assert.equal(i.target, item.target),
  },
  scope: { active: true, pin, verify: async () => pin },
  current: () => true,
  media: async () => "data:image/png;base64," + img.toString("base64"),
  act: async ([step]) => actions.push(step),
  stop: () => assert.fail(),
};
(async () => {
  if (secret) {
    await preview("Go to the next step", ctx);
    assert.equal(actions.shift()?.action, "click");
    await preview("Point to Start listening", ctx);
    const point = actions.shift();
    assert.equal(point?.action, "label");
    assert(
      require("../.deps/opensky/scripts/pointing").score(
        img,
        [644, 1039, 884, 1115],
        [point.x, point.y],
      ).hit,
    );
    console.log("Jev choice and visual marker passed");
  }
  const result = await preview(
    "Ask Luna what does the blue button in the lower right say?",
    ctx,
  );
  assert.match(result, /start listening/i);
  assert.equal(actions.length, 0);
  console.log("Read-only Luna passed");
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
