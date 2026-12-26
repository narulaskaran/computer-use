const test = require("node:test");
const assert = require("node:assert/strict");
const { Subscription } = require("../app/codex");
const { OpenRouterText } = require("../app/openrouter");
const { endpoint } = require("../app/local-services");
const { setImmediate: tick } = require("node:timers/promises");

// A model that answers when the test says so. Nothing here reaches a desktop.
// Each connection only differs in how the AI is asked and answers.
function chatgpt({ words, events, sent, callbacks }) {
  let turns = 0,
    calls = 0;
  class Server {
    account() {
      return true;
    }
    async request(method, p) {
      if (method === "config/read") return { config: {} };
      if (method === "model/list")
        return { data: [{ model: "mock", inputModalities: ["image"] }] };
      if (method === "thread/start") return { thread: { id: "thread" } };
      if (method === "turn/interrupt") return events.push("abort " + p.turnId);
      if (method === "turn/start") {
        events.push("ask");
        sent.push(p.input.at(-1).text);
        return { turn: { id: "turn" + ++turns } };
      }
    }
    send(msg) {
      if (msg.result?.success) events.push("result");
    }
    close() {}
  }
  const bot = new Subscription(
    null,
    {
      ...callbacks,
      localVoice: true,
      request: async (url) => {
        assert.equal(url, endpoint("whisper") + "/inference");
        return Response.json({ text: words() });
      },
    },
    Server,
  );
  return {
    bot,
    call: (steps) =>
      bot.server.onEvent({
        id: ++calls,
        method: "item/tool/call",
        params: {
          threadId: "thread",
          turnId: "turn" + turns,
          tool: "desktop",
          arguments: { steps },
        },
      }),
    complete: (status = "completed") =>
      bot.server.onEvent({
        method: "turn/completed",
        params: { threadId: "thread", turn: { id: "turn" + turns, status } },
      }),
  };
}
function openrouter({ words, events, sent, callbacks }) {
  let turn = 0,
    calls = 0,
    answer = () => {};
  const bot = new OpenRouterText(
    "synthetic",
    { ...callbacks, model: "meta/muse-ember-1.1" },
    async (url, { signal, body }) => {
      if (url === endpoint("whisper") + "/inference")
        return Response.json({ text: words() });
      assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
      const { messages } = JSON.parse(body);
      // The next round of the same turn carries the result of the last one.
      if (messages.some((m) => m.role === "tool")) events.push("result");
      else {
        events.push("ask");
        turn++;
        const last = messages.at(-1).content;
        assert(last.some((part) => part.type === "image_url"));
        sent.push(last[0].text);
      }
      const { promise, resolve, reject } = Promise.withResolvers();
      const name = "abort turn" + turn;
      signal.addEventListener("abort", () => {
        if (answer === resolve) events.push(name);
        reject(signal.reason);
      });
      answer = resolve;
      return promise;
    },
  );
  const reply = (message, finish_reason) => {
    const resolve = answer;
    answer = null;
    resolve?.(
      Response.json({
        choices: [
          { message: { role: "assistant", ...message }, finish_reason },
        ],
      }),
    );
  };
  return {
    bot,
    call: (steps) =>
      reply(
        {
          content: null,
          tool_calls: [
            {
              id: "call" + ++calls,
              type: "function",
              function: {
                name: "desktop",
                arguments: JSON.stringify({ steps }),
              },
            },
          ],
        },
        "tool_calls",
      ),
    complete: (status) => {
      if (status !== "failed") return reply({ content: "Done" }, "stop");
      const resolve = answer;
      answer = null;
      resolve(new Response("", { status: 429 }));
    },
  };
}
function setup(connection, { on = true, ...overrides } = {}) {
  const events = [],
    sent = [];
  let words = "";
  const { bot, call, complete } = connection({
    words: () => words,
    events,
    sent,
    callbacks: {
      headStart: on,
      language: "en",
      preferences: "",
      arm() {},
      cancel: () => events.push("cancel"),
      status() {},
      frame: async () => (events.push("frame"), "sample"),
      act: async (steps) => {
        events.push(steps.map((s) => s.text ?? s.dy ?? s.action).join());
      },
      done: (text) => events.push("done " + text),
      error: (text) => events.push("error " + text),
      partial() {},
      mayStart: () => true,
      mayPrepare: () => true,
      stepped: () => true,
      ...overrides,
    },
  });
  const settle = async () => {
    for (let i = 0; i < 12; i++) await tick();
  };
  const push = async (n, loud) => {
    for (let i = 0; i < n; i++) bot.audio(Buffer.alloc(640, loud ? 20 : 0));
    await settle();
  };
  return {
    bot,
    events,
    sent,
    // Go on talking long enough for one more reading of these words.
    async say(text) {
      words = text;
      if (!bot.speech.active) {
        // The first sounds open a new request.
        await push(4, true);
        assert.equal(events.pop(), "cancel");
      }
      await push(15, true);
    },
    hear: (text) => (words = text),
    quiet: (n) => push(n, false),
    async call(...steps) {
      call(steps.map((s) => ({ effect: "none", ...s })));
      await settle();
    },
    async complete(status) {
      complete(status);
      await settle();
    },
    take: () => events.splice(0),
  };
}
const click = { action: "click", x: 500, y: 500 };
const type = { action: "type", text: "hello" };

for (const [name, connection] of Object.entries({ chatgpt, openrouter })) {
  // A reply over HTTP is complete before it asks for a step. By then there is
  // no request left to end.
  const ended = connection === chatgpt ? ["abort turn1", "cancel"] : ["cancel"];
  test(
    name + ": without the setting, nothing leaves before the pause is over",
    async () => {
      const { bot, say, quiet, take, sent } = setup(connection, { on: false });
      await bot.ready;
      take();
      const text = "Open the pricing page then tell me what it costs";
      for (let i = 0; i < 3; i++) await say(text);
      await quiet(59);
      assert.deepEqual(take(), []);
      await quiet(1);
      assert.deepEqual(take(), ["frame", "ask"]);
      assert.deepEqual(sent, [text]);
      bot.close();
    },
  );

  test(
    name +
      ": a finished step runs while the person goes on, and the rest follows once",
    async () => {
      const { bot, say, quiet, take, sent, call, complete } = setup(connection);
      await bot.ready;
      await say("Open the pricing page");
      await say("Open the pricing page then tell");
      assert.deepEqual(take(), []);
      await say("Open the pricing page then tell me what");
      assert.deepEqual(take(), ["frame", "ask"]);
      assert.match(sent[0], /still speaking.*“Open the pricing page”/);
      await call(click);
      assert.deepEqual(take(), ["click", "frame", "result"]);
      await complete();
      const text = "Open the pricing page then tell me what it costs";
      await say(text);
      assert.deepEqual(take(), []);
      await quiet(60);
      assert.deepEqual(take(), ["frame", "ask"]);
      assert(sent[1].includes(`The user said: “${text}”.`));
      assert.match(sent[1], /Already done .*“Open the pricing page”/);
      assert.match(sent[1], /do the rest: “tell me what it costs”/);
      await complete();
      assert.deepEqual(take(), ["done Done"]);
      bot.close();
    },
  );

  test(
    name + ": built-in steps run early without a picture or a model",
    async () => {
      const { bot, say, quiet, take } = setup(connection);
      await bot.ready;
      const text = "Open calculator and then scroll down";
      await say(text);
      await say(text);
      assert.deepEqual(take(), ["calculator"]);
      // What's left is a whole command too, so it needs only the short pause.
      await quiet(13);
      assert.deepEqual(take(), ["600", "done Done · scroll down"]);
      bot.close();
    },
  );

  test(
    name +
      ": anything lasting in an early step waits for the end of the request",
    async () => {
      const { bot, say, quiet, take, call, complete, sent } = setup(connection);
      await bot.ready;
      const text = "Open the notes page then tell me what it says";
      await say(text);
      await say(text);
      take();
      await call(click, type);
      await say(text);
      assert.deepEqual(take(), []);
      await quiet(60);
      assert.deepEqual(take(), ["click,hello", "frame", "result"]);
      // The rest waits for that step.
      assert.equal(sent.length, 1);
      await complete();
      assert.equal(sent.length, 2);
      bot.close();
    },
  );

  test(
    name + ": a correction stops an early step and nothing else runs early",
    async () => {
      const { bot, say, quiet, take, call, sent } = setup(connection);
      await bot.ready;
      await say("Open the pricing page then tell me");
      await say("Open the pricing page then tell me");
      take();
      await say("Open the pricing page then tell me no wait");
      assert.deepEqual(take(), ["abort turn1", "cancel"]);
      // Its answer arrives too late.
      await call(click);
      assert.deepEqual(take(), []);
      await say(
        "Open the pricing page then tell me no wait open the help page",
      );
      await quiet(60);
      assert.deepEqual(take(), ["frame", "ask"]);
      assert.match(sent[1], /maybe not finished: “Open the pricing page”/);
      assert.doesNotMatch(sent[1], /Already done/);
      bot.close();
    },
  );

  test(
    name +
      ": a correction in the last words reaches a step that is still waiting",
    async () => {
      const { bot, say, hear, quiet, take, call } = setup(connection);
      await bot.ready;
      await say("Open the notes page then tell me");
      await say("Open the notes page then tell me");
      await call(type);
      take();
      hear("Open the notes page then tell me never mind");
      await quiet(60);
      const seen = take();
      assert(!seen.includes("hello"), String(seen));
      assert.deepEqual(seen.slice(0, ended.length), ended);
      bot.close();
    },
  );

  test(
    name + ": the AI thinks during the pause but acts only after it",
    async () => {
      const { bot, say, quiet, take, call, complete, sent } = setup(connection);
      await bot.ready;
      const text = "Turn on dark mode in the settings for me";
      await say(text);
      assert.deepEqual(take(), []);
      await quiet(13);
      assert.deepEqual(take(), ["frame", "ask"]);
      assert.deepEqual(sent, [text]);
      await call(click);
      await quiet(46);
      assert.deepEqual(take(), []);
      await quiet(1);
      assert.deepEqual(take(), ["click", "frame", "result"]);
      await complete();
      assert.deepEqual(take(), ["done Done"]);
      assert.equal(sent.length, 1);
      bot.close();
    },
  );

  test(name + ": an answer during the pause waits for its end", async () => {
    const { bot, say, quiet, take, complete } = setup(connection);
    await bot.ready;
    await say("What does this warning on the page mean");
    await quiet(13);
    take();
    await complete();
    assert.deepEqual(take(), []);
    await quiet(47);
    assert.deepEqual(take(), ["done Done"]);
    bot.close();
  });

  test(
    name +
      ": going on after a pause drops the plan and sends the whole request",
    async () => {
      const { bot, say, quiet, take, call, sent } = setup(connection);
      await bot.ready;
      await say("Turn on dark mode in the settings");
      await quiet(13);
      await call(click);
      take();
      const text = "Turn on dark mode in the settings but only for tonight";
      await say(text);
      assert.deepEqual(take(), ended);
      await quiet(60);
      assert.deepEqual(take(), ["frame", "ask"]);
      assert.equal(sent.at(-1), text);
      bot.close();
    },
  );

  test(
    name + ": a plan that fails during the pause starts over at its end",
    async () => {
      const { bot, say, quiet, take, complete } = setup(connection);
      await bot.ready;
      await say("Turn on dark mode in the settings for me");
      await quiet(13);
      await complete("failed");
      assert(!bot.closed);
      take();
      await quiet(47);
      assert.deepEqual(take(), ["frame", "ask"]);
      // From here on it's an ordinary request.
      await complete("failed");
      assert(bot.closed);
    },
  );

  test(
    name + ": a step that fails or can't be confirmed isn't reported as done",
    async () => {
      for (const [kind, overrides] of [
        ["failed", { act: async () => Promise.reject(Error("Paused · X")) }],
        ["unconfirmed", { stepped: () => false }],
      ]) {
        const { bot, say, quiet, call, complete, sent, take } = setup(
          connection,
          overrides,
        );
        await bot.ready;
        const text = "Open the notes page then go to sound then tell me more";
        await say(text);
        await say(text);
        await call(click);
        if (kind === "unconfirmed") await complete();
        assert(!bot.closed, name);
        assert.equal(sent.length, 1, name);
        await quiet(60);
        assert.equal(sent.length, 2, name);
        assert.match(sent[1], /maybe not finished: “Open the notes page”/);
        assert.match(sent[1], /the rest: “go to sound then tell me more”/);
        assert(!take().some((e) => e.startsWith("error")), name);
        bot.close();
      }
    },
  );

  test(
    name + ": a step the app holds back is part of the final request",
    async () => {
      const { bot, say, quiet, take, sent } = setup(connection, {
        mayStart: () => false,
      });
      await bot.ready;
      const text = "Open the notes page then tell me what it says";
      await say(text);
      await say(text);
      assert.deepEqual(take(), []);
      await quiet(60);
      assert.deepEqual(sent, [text]);
      bot.close();
    },
  );

  test(
    name + ": Stop ends early steps, plans and everything that waits for them",
    async () => {
      for (const paused of [false, true]) {
        const { bot, say, quiet, take, call } = setup(connection);
        await bot.ready;
        const text = paused
          ? "What does this warning on the page mean"
          : "Open the notes page then tell me what it says";
        await say(text);
        await say(text);
        if (paused) await quiet(13);
        await call(type);
        take();
        bot.interrupt();
        await quiet(80);
        assert.deepEqual(take(), ended);
        assert(!bot.talking);
        bot.close();
      }
    },
  );

  test(
    name + ": nobody is asked a question in the middle of a sentence",
    async () => {
      const { bot, say, quiet } = setup(connection);
      await bot.ready;
      assert(!bot.talking);
      await say("Open the notes page then tell me");
      assert(bot.talking);
      await quiet(60);
      assert(!bot.talking);
      bot.close();
    },
  );
}

test("OpenRouter remembers a request once, in the person's own words", async () => {
  const { bot, say, quiet, call, complete } = setup(openrouter);
  const text = "Open the pricing page then tell me what it costs";
  await say(text);
  await say(text);
  await call(click);
  await complete();
  assert.deepEqual(bot.history, []);
  await quiet(60);
  await complete();
  const question = "What does this warning on the page mean";
  await say(question);
  await quiet(13);
  assert.equal(bot.history.length, 2);
  await quiet(47);
  await complete();
  assert.deepEqual(
    bot.history.map((m) => m.content),
    [text, "Done", question, "Done"],
  );
  bot.close();
});

test("a plan that went on can still be interrupted", async () => {
  for (const connection of [chatgpt, openrouter]) {
    const { bot, say, quiet, take, call } = setup(connection);
    await bot.ready;
    await say("What does this warning on the page mean");
    await quiet(60);
    take();
    bot.interrupt();
    await call(click);
    assert.deepEqual(take(), ["abort turn1", "cancel"]);
    bot.close();
  }
});
