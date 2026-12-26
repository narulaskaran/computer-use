const test = require("node:test");
const assert = require("node:assert/strict");
const { OpenRouter, OpenRouterText } = require("../app/openrouter");
const { validate, withoutFiller } = require("../app/commands");

const filler = {
  effect: "none",
  x: 0,
  y: 0,
  w: 0,
  h: 0,
  text: "",
  dy: 0,
  seconds: 0,
};
// Answers each request with the next batch of steps, then with text.
function connect(Client, model, batches, more = {}) {
  const sent = [],
    log = [];
  const bot = new Client(
    "synthetic",
    {
      model,
      language: "en",
      preferences: "",
      arm() {},
      cancel() {},
      status() {},
      frame: async () => "data:image/png;base64,c2FtcGxl",
      act: async (steps) => void log.push(steps),
      done: (text) => log.push(text),
      error: (text) => log.push("error " + text),
      ...more,
    },
    async (_, { body }) => {
      sent.push(JSON.parse(body));
      const steps = batches.shift();
      return Response.json({
        choices: [
          steps
            ? {
                finish_reason: "tool_calls",
                message: {
                  content: null,
                  tool_calls: [
                    {
                      id: "call" + sent.length,
                      type: "function",
                      function: {
                        name: "desktop",
                        arguments: JSON.stringify({ steps }),
                      },
                    },
                  ],
                },
              }
            : { finish_reason: "stop", message: { content: "Answer" } },
        ],
      });
    },
  );
  return { bot, sent, log };
}
const items = ({ tools }) =>
  tools[0].function.parameters.properties.steps.items;

test("only Muse Ember has to fill in every field, at high effort", async () => {
  for (const Client of [OpenRouter, OpenRouterText]) {
    const muse = connect(Client, "meta/muse-ember-1.1", []);
    await muse.bot.ask("Open the voice page");
    const step = items(muse.sent[0]);
    assert.deepEqual(step.required, Object.keys(step.properties));
    assert.deepEqual(muse.sent[0].reasoning, { effort: "high" });
    const luna = connect(Client, "openai/gpt-6-luna", []);
    await luna.bot.ask("Open the voice page");
    assert.deepEqual(items(luna.sent[0]).required, ["action", "effect"]);
    assert.deepEqual(luna.sent[0].reasoning, { effort: "low" });
  }
});

test("filler never reaches the screen", async () => {
  const { bot, log } = connect(OpenRouterText, "meta/muse-ember-1.1", [
    [
      { ...filler, action: "click", x: 300, y: 200, text: "Search" },
      { ...filler, action: "type", text: "hello" },
      { ...filler, action: "press", text: "enter" },
      { ...filler, action: "scroll", dy: 600 },
      { ...filler, action: "wait" },
    ],
  ]);
  await bot.ask("Search for hello on this page");
  assert.deepEqual(log, [
    [
      { action: "click", effect: "none", x: 300, y: 200 },
      { action: "type", effect: "none", text: "hello" },
      { action: "press", effect: "none", text: "enter" },
      { action: "scroll", effect: "none", dy: 600 },
      { action: "wait", effect: "none" },
    ],
    "Answer",
  ]);
});

test("removing filler keeps what matters and what must be refused", () => {
  const clean = (step) => withoutFiller([{ ...filler, ...step }])[0];
  assert.deepEqual(clean({ action: "scroll", x: 500, y: 400, dy: -90 }), {
    action: "scroll",
    effect: "none",
    x: 500,
    y: 400,
    dy: -90,
  });
  assert.deepEqual(
    clean({ action: "click_control", ref: "c0", effect: "send" }),
    { action: "click_control", ref: "c0", effect: "send" },
  );
  assert.equal(clean({ action: "click", ref: "" }).ref, undefined);
  for (const steps of [null, "steps", [null], [{ action: "constructor" }]]) {
    assert.deepEqual(withoutFiller(steps), steps);
    assert.throws(() => validate(withoutFiller(steps)));
  }
});

test("an unreadable highlight is never drawn and doesn’t end the request", async () => {
  const garbled = { action: "box", effect: "none", x: 40, y: 360, w950: 950 };
  const { bot, sent, log } = connect(OpenRouterText, "openai/gpt-6-luna", [
    [garbled],
    [garbled],
  ]);
  await bot.ask("What does the ask before setting do");
  assert.deepEqual(log, ["Answer"]);
  const last = (request) => request.messages.at(-1).content.at(-1).text;
  assert.match(last(sent[1]), /needs x, y, w and h/);
  assert.match(last(sent[2]), /Leave it out/);

  const stuck = connect(
    OpenRouterText,
    "openai/gpt-6-luna",
    Array(9).fill([garbled]),
  );
  await stuck.bot.ask("What does the ask before setting do");
  assert.deepEqual(stuck.log, ["error Invalid region"]);
  assert.equal(stuck.sent.length, 4);
});

test("a click beside an unreadable highlight doesn’t run, and clicks stay strict", async () => {
  const mixed = connect(OpenRouterText, "openai/gpt-6-luna", [
    [
      { action: "click", effect: "none", x: 1, y: 1 },
      { action: "box", effect: "none", x: 1, y: 1 },
    ],
  ]);
  await mixed.bot.ask("What does the ask before setting do");
  assert.deepEqual(mixed.log, ["Answer"]);
  const bad = [{ action: "click", effect: "none", x: 2000, y: 1 }];
  const click = connect(OpenRouterText, "openai/gpt-6-luna", [bad, bad]);
  await click.bot.ask("What does the ask before setting do");
  assert.deepEqual(click.log, ["error Invalid position"]);
});
