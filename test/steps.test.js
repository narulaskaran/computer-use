const test = require("node:test");
const assert = require("node:assert/strict");
const {
  StepReader,
  split,
  early,
  corrects,
  reversible,
} = require("../app/steps");

const parts = (text) => split(text).map((step) => step.text);

test("a step is finished only once the person has moved on to another", () => {
  for (const [text, expected] of [
    ["Open settings", []],
    ["Open settings then", []],
    ["Open settings and", []],
    ["Open settings and then scroll", ["Open settings"]],
    ["Open settings, then scroll down", ["Open settings"]],
    ["Open settings. Then scroll down", ["Open settings"]],
    ["Open settings. Scroll down", ["Open settings"]],
    ["Open settings and scroll down", ["Open settings"]],
    // The verb alone could still be part of a name.
    ["Open settings and scroll", []],
    ["Open settings after that go to sound", ["Open settings"]],
    [
      "Open settings, go to sound, and then turn it up",
      ["Open settings", "go to sound"],
    ],
    // One name, not two steps.
    ["Open Terms and Conditions", []],
    ["Open copy and paste options", []],
    ["Open the search and replace menu", []],
    ["Go to example.com and", []],
    ["Go to example.com", []],
  ])
    assert.deepEqual(parts(text), expected, text);
});

test("only steps that look around can start early", () => {
  for (const text of [
    "Open settings",
    "okay, open Chrome",
    "Can you open the pricing page",
    "go to the sound settings",
    "scroll down",
    "scroll down to the comments",
    "new tab",
    "go back",
    "switch to Slack",
    "click the Billing tab",
    "show me my downloads",
  ])
    assert.equal(early(text), true, text);
  for (const text of [
    "",
    "open",
    "open it",
    "go there",
    "turn on dark mode",
    "click Save",
    "click the button",
    "type hello",
    "press enter",
    "close the tab",
    "send the email",
    "open the mail and send it",
    "open the terminal",
    "open the order page",
    "go to checkout",
    "don't open settings",
    "if it's dark open settings",
    "show me how to export this",
    "open the file I was working on last week before the meeting with the team",
    "open settings no",
    "delete the file",
  ])
    assert.equal(early(text), false, text);
});

test("two readings in a row have to agree before a step goes ahead", () => {
  const reader = new StepReader();
  assert.deepEqual(reader.read("Open sittings then"), []);
  assert.deepEqual(reader.read("Open sittings then go"), []);
  assert.deepEqual(reader.read("Open settings, then go to"), []);
  assert.deepEqual(reader.read("Open settings, then go to sound"), [
    "Open settings",
  ]);
  // Never twice.
  assert.deepEqual(reader.read("Open settings then go to sound and then"), []);
  assert.deepEqual(
    reader.read("Open settings then go to sound and then turn"),
    [],
  );
  assert.deepEqual(
    reader.read("Open settings then go to sound and then turn it"),
    ["go to sound"],
  );
  assert.deepEqual(
    reader.rest("Open settings, then go to sound, and then turn it up", 2),
    { text: "turn it up", matched: true },
  );
});

test("a correction or a step that has to wait holds back everything after it", () => {
  for (const [first, more] of [
    ["Open settings then no", "Open settings then no open mail then go back"],
    [
      "Open settings then actually",
      "Open settings then actually wait, go back",
    ],
    [
      "Turn on dark mode then open mail",
      "Turn on dark mode then open mail then go to sound",
    ],
    [
      "Type hello then open mail then",
      "Type hello then open mail then scroll down",
    ],
  ]) {
    const reader = new StepReader();
    for (const text of [first, first, more, more])
      assert.deepEqual(reader.read(text), [], text);
    assert(reader.halted);
  }
});

test("words that change after a step went ahead end the head start", () => {
  const reader = new StepReader();
  reader.read("Open mail then scroll down");
  assert.deepEqual(reader.read("Open mail then scroll down"), ["Open mail"]);
  assert.deepEqual(reader.read("Open maps then scroll down then go back"), []);
  assert(reader.halted);
  // Nobody knows what was done, so the AI gets the whole request.
  const text = "Open maps then scroll down then go back";
  assert.deepEqual(reader.rest(text, 1), { text, matched: false });
});

test("a shorter reading in between doesn't repeat or lose a step", () => {
  const reader = new StepReader();
  const text = "Open mail then scroll down";
  reader.read(text);
  assert.deepEqual(reader.read(text), ["Open mail"]);
  assert.deepEqual(reader.read("Open mail"), []);
  assert(!reader.halted);
  assert.deepEqual(reader.read(text), []);
  assert.deepEqual(reader.rest(text, 1), {
    text: "scroll down",
    matched: true,
  });
});

test("corrections are heard as whole words", () => {
  for (const text of ["no, the other one", "wait", "never mind", "don’t"])
    assert(corrects(text), text);
  for (const text of ["open notes", "open Notion", "go to the waiting list"])
    assert(!corrects(text), text);
});

test("an AI can only look around before the person has finished", () => {
  const none = { effect: "none" };
  assert(
    reversible([
      { action: "open", text: "chrome", ...none },
      { action: "scroll", dy: 300, ...none },
      { action: "click", x: 1, y: 1, ...none },
      { action: "press", text: "primary+l", ...none },
    ]),
  );
  for (const step of [
    { action: "type", text: "hi", ...none },
    { action: "press", text: "enter", ...none },
    { action: "press", text: "primary+w", ...none },
    { action: "right_click", ...none },
    { action: "copy_region", ...none },
    { action: "record", ...none },
    { action: "click", effect: "send" },
    { action: "open", text: "chrome", effect: "run" },
  ])
    assert(!reversible([{ action: "wait", ...none }, step]), step.action);
});

test("spoken word by word, 121 requests start only the steps they should", () => {
  // Checked by hand. An empty list also covers steps that could start early but
  // are ambiguous, such as “Open Read and Write settings and …”.
  for (const [request, expected] of Object.entries(
    require("./fixtures/steps.json"),
  )) {
    const reader = new StepReader();
    const words = request.split(" ");
    const started = words.flatMap((_, i) =>
      reader.read(
        words
          .slice(0, i + 1)
          .join(" ")
          .replace(/[.,!]$/, ""),
      ),
    );
    assert.deepEqual([...started, ...reader.read(request)], expected, request);
  }
});
