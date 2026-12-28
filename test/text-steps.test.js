const test = require("node:test");
const assert = require("node:assert/strict");
const { textSteps, Requests, describe, page } = require("../app/text-steps");
const { textModels } = require("../app/text-models");
const { cost } = require("../app/controls/cost");

const row = (role, name, x, y, more) => ({
  role,
  name,
  x,
  y,
  w: 80,
  h: 20,
  ...more,
});
// A screen that changes when something is clicked. `answers` are the decisions
// in order, each as [kind, name of the row, is it the last step].
function computer(screens, answers, { plans = [], asked = 0.9 } = {}) {
  const log = { acts: [], states: [], wrote: [], consent: [] };
  let at = 0;
  const sure = (choice, p = 0.95) => ({
    choice,
    probabilities: { [choice]: p },
  });
  const host = {
    log,
    read: async () => screens[at],
    alive: () => !log.stopped,
    cost: (item) => cost({ action: "click", effect: "none" }, { item }),
    move: async (command) => log.acts.push(command),
    act: async (steps) => {
      log.acts.push(
        ...steps.map(({ action, item, text, effect }) =>
          [action, item?.name, text, effect !== "none" && effect]
            .filter(Boolean)
            .join(" "),
        ),
      );
      if (at < screens.length - 1) at++;
    },
    decide: async (state, questions) => {
      if (questions.asked) {
        log.consent.push(state);
        return { asked: { noul: asked } };
      }
      log.states.push(state);
      const [kind, name, last = 0, p] = answers.shift();
      const id = state.screen
        .split(/\n| {2}\| {2}/)
        .find((r) => r.includes(`"${name}`))
        ?.split(" ")[0];
      return {
        next: sure(kind),
        on: sure(id ?? "none", p),
        last: { noul: last },
      };
    },
    write: async (state, want, careful) => {
      log.wrote.push([want, !!careful]);
      const plan = plans.shift();
      return typeof plan === "function" ? plan(state) : plan;
    },
  };
  delete host.log;
  return { host, log };
}

test("rows get names that tell them apart", () => {
  const items = describe([
    row("text", "Oat milk", 10, 100),
    row("button", "Add", 200, 100),
    row("text", "Whole milk", 10, 140),
    row("button", "Add", 200, 140),
    row("text", "Postal code", 10, 200),
    row("textbox", "", 10, 225, { value: "" }),
    row("button", "thin", 0, 0, { w: 1 }),
  ]);
  assert.deepEqual(
    items.map((r) => r.name),
    [
      "Oat milk",
      "Add (for Oat milk)",
      "Whole milk",
      "Add (for Whole milk)",
      "Postal code",
      "Postal code",
    ],
  );
  assert.equal(
    page(items).split("\n")[0],
    'e1 text "Oat milk"  |  e2 button "Add (for Oat milk)"',
  );
  assert.match(page(items), /e6 textbox "Postal code" empty/);
});

test("one sure click finishes a request without a writer", async () => {
  const { host, log } = computer(
    [[row("button", "Settings", 10, 10), row("button", "Mute", 10, 50)]],
    [["click", "Mute", 0.95]],
  );
  const result = await textSteps("Turn the sound off", host);
  assert.deepEqual(result, { answer: "Done", done: ['clicked button "Mute"'] });
  assert.deepEqual(log.acts, ["click Mute"]);
  assert.deepEqual(log.wrote, []);
});

test("nothing is sent that wasn't asked for", async () => {
  const screen = [[row("button", "Send", 10, 10)]];
  const no = computer(screen, [["click", "Send", 0.95]], { asked: 0.2 });
  const { answer } = await textSteps("Draft a mail to Sam", no.host);
  assert.equal(answer, "Ready. I didn’t press Send.");
  assert.deepEqual(no.log.acts, []);
  const yes = computer(screen, [["click", "Send", 0.95]]);
  await textSteps("Send it", yes.host);
  // The effect goes along, so that Opensky still asks the person.
  assert.deepEqual(yes.log.acts, ["click Send send"]);
  assert.equal(yes.log.consent[0].kind_of_effect, "send");
});

test("a plan stops when something else took the place of the page", async () => {
  const inbox = [
    row("button", "Compose", 10, 10),
    row("text", "Deb", 100, 10),
    row("text", "Lunch", 200, 10),
    row("text", "Priya", 100, 50),
  ];
  const mail = [
    row("button", "Compose", 10, 10),
    row("text", "Are you free?", 100, 90),
    row("button", "Reply", 100, 130),
  ];
  const { host, log } = computer(
    [inbox, mail],
    [
      ["several", "Deb"],
      ["click", "Reply", 0.95],
    ],
    {
      plans: [
        {
          steps: [
            { do: "click", id: "e2", text: "" },
            { do: "click", id: "e1", text: "" },
          ],
          complete: true,
          answer: "",
        },
      ],
    },
  );
  await textSteps("Open the reply to Deb", host);
  assert.deepEqual(log.acts, ["click Deb", "click Reply"]);
  assert.match(log.states[1].screen, /"Reply" \(just appeared\)|"Reply"/);
});

test("a plan that can't work is written again, then left to someone who sees", async () => {
  const screen = [[row("text", "Name", 10, 10), row("textbox", "", 10, 35)]];
  const wrong = {
    steps: [{ do: "fill", id: "e1", text: "Ada" }],
    complete: true,
    answer: "",
  };
  const right = { ...wrong, steps: [{ do: "fill", id: "e2", text: "Ada" }] };
  const fixed = computer(screen, [["several"]], { plans: [wrong, right] });
  assert.equal((await textSteps("My name is Ada", fixed.host)).answer, "Done");
  assert.deepEqual(fixed.log.wrote, [
    ["plan", false],
    ["plan", true],
  ]);
  assert.deepEqual(fixed.log.acts, ["click Name", "type Name Ada"]);
  const lost = computer(screen, [["several"]], { plans: [wrong, wrong] });
  assert.deepEqual(await textSteps("My name is Ada", lost.host), {
    look: "not a field",
    done: [],
  });
  assert.deepEqual(lost.log.acts, []);
});

test("“I can’t see that” doesn't count as having done it", async () => {
  const plans = Array(2).fill({
    steps: [],
    complete: false,
    answer: "Not here",
  });
  const { host } = computer([[row("button", "Dock", 1, 1)]], [["several"]], {
    plans,
  });
  assert.equal((await textSteps("Make it blue", host)).look, "no plan");
});

test("a silent service or a changed screen hands over with what was done", async () => {
  const screens = [
    [row("button", "Apple", 10, 10)],
    [row("button", "Apple", 10, 10), row("button", "Move", 10, 50)],
  ];
  const quiet = computer(screens, [["click", "Apple"]]);
  assert.deepEqual(await textSteps("Move the apple", quiet.host), {
    look: "no decision",
    done: ['clicked button "Apple" → new on the screen: Move'],
  });
  const moved = computer(screens, [["click", "Apple"]]);
  moved.host.act = async () => false;
  assert.equal(
    (await textSteps("Move the apple", moved.host)).look,
    "the screen changed",
  );
  // Taking over isn't a reason to carry on some other way.
  const taken = computer(screens, [["click", "Apple"]]);
  taken.host.act = async () => {
    throw Error("Paused · You took control");
  };
  await assert.rejects(textSteps("Move the apple", taken.host), /took control/);
});

test("nothing is clicked after a request was stopped", async () => {
  const { host, log } = computer(
    [[row("button", "Mute", 10, 10)]],
    [["click", "Mute", 0.95]],
  );
  const decide = host.decide;
  host.decide = async (...args) => {
    log.stopped = true;
    return decide(...args);
  };
  await assert.rejects(textSteps("Mute", host), /Cancelled/);
  assert.deepEqual(log.acts, []);
});

test("the next request knows what the last one did, and who takes over hears it once", async () => {
  const requests = new Requests();
  const screen = [[row("button", "Mute", 10, 10)]];
  await requests.ask(
    "Mute it",
    computer(screen, [["click", "Mute", 0.95]]).host,
  );
  const second = computer(screen, [["look"]], { plans: [null, null] });
  const { message } = await requests.ask("Undo that", second.host);
  assert.deepEqual(second.log.states[0].earlier_requests, [
    { said: "Mute it", did: 'clicked button "Mute"' },
  ]);
  assert.match(message, /Before this, the user said “Mute it”/);
  assert.match(message, /The user said: “Undo that”\./);
  requests.finished("It’s on again.");
  const third = computer(screen, [["look"]], { plans: [null, null] });
  assert.deepEqual(await requests.ask("Louder", third.host), {
    message: "Louder",
  });
  assert.equal(third.log.states[0].earlier_requests[1].did, "It’s on again.");
});

test("both models may only be used where nothing is kept, and get no picture", async () => {
  const sent = [];
  const { signal } = new AbortController();
  const reply = (body) => {
    if (body.questions) return { answers: { q: { noul: 1 } } };
    return { choices: [{ message: { content: '{"answer":"Friday"}' } }] };
  };
  const models = textModels({
    key: "sample",
    signal,
    request: async (url, { body, headers, redirect }) => {
      assert(url.startsWith("https://openrouter.ai/api/v1/"));
      assert.equal(headers.Authorization, "Bearer sample");
      assert.equal(redirect, "error");
      sent.push(JSON.parse(body));
      return Response.json(reply(sent.at(-1)));
    },
  });
  await models.decide({ request: "x" }, { q: { type: "noul" } });
  const state = { request: "When?", screen: 'e1 text "Friday"' };
  assert.deepEqual(await models.write(state, "answer"), { answer: "Friday" });
  for (const body of sent) {
    assert.equal(body.provider.zdr, true);
    assert.doesNotMatch(JSON.stringify(body), /image/);
  }
});

test("a broken answer is asked for once more, with the careful writer", async () => {
  const used = [];
  let calls = 0;
  const models = textModels({
    key: "sample",
    signal: new AbortController().signal,
    request: async (_, { body }) => {
      const { model, questions } = JSON.parse(body);
      used.push(model);
      const whole = ++calls % 2 === 0;
      if (questions) return Response.json({ answers: whole ? { q: {} } : {} });
      const content = whole ? '{"answer":"Yes"}' : '{"answer":"Ye';
      return Response.json({ choices: [{ message: { content } }] });
    },
  });
  await models.decide({}, { q: {} });
  await models.write({ screen: "" }, "answer");
  assert.equal(used[0], used[1]);
  assert.notEqual(used[2], used[3]);
});
