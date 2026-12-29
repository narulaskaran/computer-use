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

const click = (id) => ({ do: "click", id, text: "" });
const enter = { do: "press", id: "", text: "enter" };
const plan = (steps, complete = false, answer = "") => ({
  steps,
  complete,
  answer,
});

test("nothing is paid twice because the page stayed the same", async () => {
  const screen = [
    [row("text", "Power", 10, 10), row("button", "Pay", 200, 10)],
  ];
  // The same button again, or Enter, which presses the button in use.
  for (const steps of [[click("e2")], [enter], [enter, click("e2")]]) {
    const { host, log } = computer(
      screen,
      [
        ["click", "Pay", 0.4],
        ["click", "Pay", 0.2, 0.5],
      ],
      { plans: [plan(steps)] },
    );
    const { answer, look } = await textSteps("Pay the power bill", host);
    assert.equal(look, undefined);
    assert.match(answer, /I pressed Pay once/);
    assert.deepEqual(log.acts, ["click Pay pay"]);
  }
});

test("the same Send button works again for the next message", async () => {
  const box = { value: "x" };
  const screen = [
    [row("textbox", "Message", 10, 10, box), row("button", "Send", 200, 10)],
  ];
  const both = [
    { do: "fill", id: "e1", text: "Hi Deb" },
    click("e2"),
    { do: "fill", id: "e1", text: "Hi Sam" },
    click("e2"),
  ];
  const { host, log } = computer(screen, [["several"]], {
    plans: [plan(both, true)],
  });
  assert.equal((await textSteps("Greet Deb and Sam", host)).answer, "Done");
  assert.equal(log.acts.filter((a) => a === "click Send send").length, 2);
});

test("when nothing is left to do, no writer has to invent a step", async () => {
  const screens = [
    [row("button", "Mute", 10, 10)],
    [row("button", "Mute", 10, 10)],
  ];
  const { host, log } = computer(
    screens,
    [
      ["click", "Mute", 0.4],
      ["click", "Mute", 0.2, 0.5],
    ],
    { plans: [plan([], true)] },
  );
  assert.equal((await textSteps("Mute", host)).answer, "Done");
  assert.deepEqual(log.wrote, [["plan", false]]);
  assert.deepEqual(log.acts, ["click Mute"]);
});

test("a harmless click that showed nothing isn't handed on to be made again", async () => {
  const stays = [[row("button", "Join", 10, 10)]];
  const twice = [
    ["click", "Join", 0.4],
    ["click", "Join", 0.3, 0.5],
  ];
  // The plan says that this is all, or the click was likely to be the last one.
  for (const [complete, last] of [
    [true, 0.4],
    [false, 0.6],
  ]) {
    const { host, log } = computer(stays, [["click", "Join", last], twice[1]], {
      plans: [plan([click("e1")], complete)],
    });
    assert.equal((await textSteps("Join the letter", host)).answer, "Done");
    assert.deepEqual(log.acts, ["click Join"]);
  }
  // Something did change, so a second click is what they want.
  const moved = computer(
    [...stays, [...stays[0], row("text", "Song 2", 10, 90)]],
    [...twice],
    {
      plans: Array(2).fill(plan([click("e1")], true)),
    },
  );
  assert.equal((await textSteps("Skip two songs", moved.host)).answer, "Done");
  assert.deepEqual(moved.log.acts, ["click Join", "click Join"]);
});

test("a box counts as ticked only if its own state says so", async () => {
  const box = (on) => [row("checkbox", "News", 10, 10, { on })];
  for (const [after, times] of [
    [true, 1],
    [false, 0],
  ]) {
    let ticked = 0;
    const { host } = computer(
      [box(false), box(after)],
      [["click", "News", 0.95]],
    );
    host.ticked = () => ticked++;
    assert.equal((await textSteps("Tick news", host)).answer, "Done");
    assert.equal(ticked, times);
  }
});

test("half sure of being finished isn't finished", async () => {
  const screens = [
    [row("button", "Photos", 10, 10)],
    [row("button", "Photos", 10, 10), row("button", "Move", 10, 50)],
  ];
  const { host, log } = computer(
    screens,
    [["click", "Photos", 0.1], ["finished"]],
    { plans: [plan([click("e2")], true)] },
  );
  const { decide } = host;
  host.decide = async (...args) => {
    const answer = await decide(...args);
    if (answer.next?.choice === "finished")
      answer.next.probabilities.finished = 0.6;
    return answer;
  };
  assert.equal((await textSteps("Move the photos", host)).answer, "Done");
  assert.deepEqual(log.acts, ["click Photos", "click Move move"]);
});

test("words that didn't arrive are never sent", async () => {
  const screen = [
    [
      row("textbox", "Message", 10, 10, { value: "" }),
      row("button", "Send", 200, 10),
    ],
  ];
  const plans = [
    plan([{ do: "fill", id: "e1", text: "Hi" }, click("e2")], true),
  ];
  const { host, log } = computer(screen, [["several"]], { plans });
  const { look } = await textSteps("Say hi", host);
  assert.equal(look, "the text isn’t there");
  assert.deepEqual(log.acts, ["click Message", "type Message Hi"]);
});

test("a long page is scrolled as long as that brings something new", async () => {
  const part = (n) => [row("text", "Part " + n, 10, 10)];
  const { host, log } = computer(
    [part(1), part(2), [...part(3), row("button", "Join", 10, 60)]],
    [
      ["down", "", 0],
      ["down", "", 0],
      ["click", "Join", 0.95],
    ],
  );
  host.move = async (command) =>
    host.act([{ action: command, effect: "none" }]);
  assert.equal((await textSteps("Join at the bottom", host)).answer, "Done");
  assert.deepEqual(log.acts, ["scroll down", "scroll down", "click Join"]);
  // The end of the page shows nothing new.
  const end = computer(
    [part(1)],
    [
      ["down", "", 0],
      ["down", "", 0],
    ],
  );
  assert.equal(
    (await textSteps("Join at the bottom", end.host)).look,
    "repeats itself",
  );
  assert.deepEqual(end.log.acts, ["scroll down"]);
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

test("a page of equal paragraphs can be scrolled to its end", async () => {
  const words = (y) =>
    row("text", "The harbour wakes slowly in winter.", 10, y);
  const screens = [
    [words(400)],
    [words(200)],
    [words(90), row("button", "Join", 10, 300)],
  ];
  const { host, log } = computer(screens, [
    ["down"],
    ["down"],
    ["click", "Join", 1],
  ]);
  // The browser says where things are now only a few reads later.
  let late = 0;
  host.read = async () => {
    if (late && !--late) screens.shift();
    return screens[0];
  };
  host.move = async (command) => {
    log.acts.push(command);
    late = 4;
  };
  const { answer } = await textSteps("Join at the end of this page", host);
  assert.equal(answer, "Done");
  assert.deepEqual(log.acts, ["scroll down", "scroll down", "click Join"]);
  assert.equal(
    log.states[1].steps_done_so_far[0],
    "scroll down → the page moved",
  );
});

test("a plan has to call its target by the right name", async () => {
  const keys = ["1", "2", "9", "Multiply"].map((name, i) =>
    row("button", name, 100 * i, 10),
  );
  const step = (name, id) => ({ do: "click", name, id, text: "" });
  const { host, log } = computer([keys], [["several"]], {
    plans: [
      { steps: [step("1", "e1"), step("Multiply", "e3")], complete: true },
      { steps: [step("1", "e1"), step("Multiply", "e4")], complete: true },
    ],
  });
  assert.equal((await textSteps("One times", host)).answer, "Done");
  assert.deepEqual(log.acts, ["click 1", "click Multiply"]);
  assert.deepEqual(log.wrote, [
    ["plan", false],
    ["plan", true],
  ]);
});

test("a row number can be called a row", async () => {
  const { host, log } = computer([[row("button", "1", 0, 10)]], [["several"]], {
    plans: [
      {
        steps: [{ do: "click", name: "row 1", id: "e1", text: "" }],
        complete: true,
      },
    ],
  });
  assert.equal((await textSteps("Pick the first row", host)).answer, "Done");
  assert.deepEqual(log.wrote, [["plan", false]]);
});
test("a part of a number is another number", async () => {
  const keys = [row("button", "1", 0, 10), row("button", "2", 100, 10)];
  const step = (name, id) => ({ do: "click", name, id, text: "" });
  const { host, log } = computer([keys], [["several"]], {
    plans: [
      { steps: [step("12", "e1")], complete: true },
      { steps: [step("1", "e1"), step("2", "e2")], complete: true },
    ],
  });
  assert.equal((await textSteps("Type in twelve", host)).answer, "Done");
  assert.deepEqual(log.acts, ["click 1", "click 2"]);
});

test("a press without a visible result is read once more before anybody doubts it", async () => {
  const join = row("button", "Join", 0, 10);
  for (const [after, sure] of [
    [[join, row("text", "Welcome", 0, 60)], true],
    // Being pressed can move a button. That says nothing.
    [[{ ...join, y: 12 }], false],
  ]) {
    const { host } = computer([[join], after], [["click", "Join", 0.95]]);
    let quiet = "Join";
    host.quiet = () => quiet;
    host.noticed = () => (quiet = null);
    assert.equal((await textSteps("Sign me up", host)).answer, "Done");
    assert.equal(quiet, sure ? null : "Join");
  }
});
test("a plan with nothing left to do ends there, unless more was asked for", async () => {
  const screen = [[row("button", "Join", 0, 10)]];
  for (const [last, ended] of [
    [0.6, true],
    [0.3, false],
  ]) {
    const nothing = { steps: [], complete: false, answer: "" };
    const { host, log } = computer(
      screen,
      [["click", "Join", last], ["several"]],
      { plans: [nothing, nothing] },
    );
    const { answer, look } = await textSteps("Sign me up", host);
    assert.deepEqual(
      [answer, look],
      ended ? ["Done", undefined] : [undefined, "no plan"],
    );
    assert.deepEqual(log.acts, ["click Join"]);
  }
});

test("a button is pressed as often as was asked, as long as that shows", async () => {
  const next = row("button", "Next", 0, 10);
  const pages = ["One", "Two", "Three", "Four"].map((name) => [
    next,
    row("text", name, 0, 60),
  ]);
  const { host, log } = computer(pages, [
    ["click", "Next"],
    ["click", "Next"],
    ["click", "Next", 0.95],
  ]);
  let noticed = 0;
  host.noticed = () => noticed++;
  assert.equal((await textSteps("Go to the last page", host)).answer, "Done");
  assert.deepEqual(log.acts, ["click Next", "click Next", "click Next"]);
  assert.equal(noticed, 2);

  // A tab that says how much memory it needs is no result.
  const tab = (name) => [next, row("tab", name, 0, 0)];
  const other = computer(
    [tab("Tour"), tab("Tour, 210 MB")],
    [["click", "Next", 0.95]],
  );
  other.host.noticed = () => assert.fail("a tab counted");
  other.host.quiet = () => "Next";
  await textSteps("Go on", other.host);
});

test("a plan that lists what was just done isn't done again", async () => {
  const sheet = [row("button", "1", 0, 90), row("button", "Bold", 0, 10)];
  const steps = [
    { do: "click", name: "1", id: "e2", text: "" },
    { do: "click", name: "Bold", id: "e1", text: "" },
  ];
  const { host, log } = computer([sheet], [["several"], ["several"]], {
    plans: [
      { steps, complete: false },
      { steps, complete: true },
    ],
  });
  assert.equal(
    (await textSteps("Make the first row bold", host)).answer,
    "Done",
  );
  assert.deepEqual(log.acts, ["click 1", "click Bold"]);
});
