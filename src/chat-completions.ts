import type { ProviderCallbacks } from "./provider";
const {
  conversation,
}: typeof import("./conversation") = require("./conversation");
const { Speech, noTranscript }: typeof import("./speech") = require("./speech");
const {
  readMessage,
  IncompleteResponseError,
}: typeof import("./chat-stream") = require("./chat-stream");
const { quickInstructions: instructions } = require("./realtime");
const {
  tool,
  validate,
  maxSteps,
  InvalidPlan,
  InvalidCloseUp,
  InvalidMark,
  LocalCommands,
  oneAtATime,
  repeats,
}: typeof import("./commands") = require("./commands");
const { View, desktopTool }: typeof import("./zoom") = require("./zoom");
const {
  HeadStart,
  sayFor,
}: typeof import("./head-start") = require("./head-start");
const { aim }: typeof import("./aim.cjs") = require("./aim.cjs");

// This check only adds a hint to the displayed answer. Some gateways leave
// a closing tool tag and an extra brace after the JSON. Never dispatch it.
function desktopAsText(content) {
  const text = content.trim();
  if (!text.startsWith("{") && !text.startsWith("<tool_call>")) return false;
  try {
    const plan = JSON.parse(
      text.replace(/^<tool_call>/, "").replace(/}}?\s*<\/tool_call>$/, "}"),
    );
    if (Object.keys(plan).length !== 1) return false;
    validate(plan.steps);
    return true;
  } catch {
    return false;
  }
}

// A rejected request can quote the Authorization header, for example when the
// key contains a line break. Match only known causes. Never show the raw error.
function requestFailure(error) {
  if (error?.name === "TimeoutError") return "{provider} timed out. Try again.";
  if (error instanceof IncompleteResponseError)
    return "The response from {provider} ended early. Check your connection.";
  switch (error?.cause?.code) {
    case "ENOTFOUND":
    case "EAI_AGAIN":
      return "Could not resolve {provider}. Check your network and DNS.";
    case "ECONNREFUSED":
      return "The {provider} connection was refused. Check your network or proxy settings.";
    case "ENETUNREACH":
    case "EHOSTUNREACH":
    case "ENETDOWN":
    case "ETIMEDOUT":
    case "UND_ERR_CONNECT_TIMEOUT":
      return "Could not reach {provider}. Check your network or proxy settings.";
    case "CERT_NOT_YET_VALID":
    case "CERT_HAS_EXPIRED":
    case "CERT_REVOKED":
    case "CERT_UNTRUSTED":
    case "CERT_REJECTED":
    case "CERT_SIGNATURE_FAILURE":
    case "DEPTH_ZERO_SELF_SIGNED_CERT":
    case "SELF_SIGNED_CERT_IN_CHAIN":
    case "UNABLE_TO_GET_ISSUER_CERT":
    case "UNABLE_TO_GET_ISSUER_CERT_LOCALLY":
    case "UNABLE_TO_VERIFY_LEAF_SIGNATURE":
    case "ERR_TLS_CERT_ALTNAME_INVALID":
      return "Could not verify the {provider} server certificate. Check your device clock or contact your network administrator.";
    default:
      return "{provider} request failed. Check your network and API key.";
  }
}

// Weaker models lose track and do the same thing until the rounds run out.
// Skipping a few songs takes the same click too, so allow some. One button
// after another, with nothing in between, can be a year in a calendar. So can
// the same value in one cell after another.
const mostRepeats = 5,
  mostInARow = 12;
const movesOn = ([step, key, ...more]) =>
  step?.action === "type" &&
  key?.action === "press" &&
  /^(?:tab|down|right)$/.test(key.text) &&
  !more.length;
const maxCloseUpCorrections = 3,
  maxMarkCorrections = 3;
const unsure =
  "Opensky did the first part, but can’t tell if it’s finished. Check the screen, then ask for the next step.";
const leavesTraces = ({ action }) => /click|^type$/.test(action);
// What the history says about a request that never got its answer.
const interrupted =
  "The user interrupted this before it was finished. Some of it may be done. Continue it only if the next request is about it.";
class ChatCompletions {
  declare static rate: number;
  declare static label: string;
  declare static endpoint: string;
  declare static headers: Record<string, string>;
  declare static stream: boolean;
  declare shortcuts;
  declare key: string;
  declare request;
  declare history;
  declare rate: number;
  declare speech;
  declare status: ProviderCallbacks["status"];
  declare prepare: ProviderCallbacks["prepare"];
  declare working: ProviderCallbacks["working"];
  declare closed: boolean;
  declare turn;
  declare endpoint: string;
  declare arm: ProviderCallbacks["arm"];
  declare partial;
  declare workflow;
  declare done: ProviderCallbacks["done"];
  declare language: string;
  declare numbers;
  declare act: ProviderCallbacks["act"];
  declare point;
  declare preferences: string;
  declare unfinished;
  declare tr: ProviderCallbacks["tr"];
  declare model: string;
  options?(): object;
  // The model has to fill in every field of every step.
  fillsEveryField?(): boolean;
  declare cancel: ProviderCallbacks["cancel"];
  declare error: ProviderCallbacks["error"];
  declare mayStart: ProviderCallbacks["mayStart"];
  declare mayPrepare: ProviderCallbacks["mayPrepare"];
  declare stepped: ProviderCallbacks["stepped"];
  declare headStart: boolean;
  declare head?: InstanceType<typeof HeadStart>;
  // Work that began before the request was complete.
  declare ahead: AbortController | null;

  constructor(key, callbacks, request = fetch) {
    Object.assign(this, callbacks);
    this.shortcuts ??= new LocalCommands();
    this.key = key;
    this.request = request;
    this.history = [];
    this.rate = (this.constructor as typeof ChatCompletions).rate;
    this.speech = new Speech(
      () => {
        this.interrupt();
        this.status("Listening…");
      },
      (audio, pending) => this.ask(null, audio, pending),
      this.prepare,
      this.rate,
      this.working,
    );
  }
  audio(data) {
    if (this.closed) return;
    this.speech.push(data);
  }
  get talking() {
    return !!this.head?.talking;
  }
  async work(message, job) {
    const turn = (this.ahead = new AbortController());
    job.controller = turn;
    try {
      await this.converse(message, message, null, turn, job);
    } catch (e) {
      if (!turn.signal.aborted) job.failed(Error(this.explain(e)));
    }
  }
  abandon() {
    this.ahead?.abort();
    this.ahead = null;
  }
  async ask(text, audio, pending) {
    if (this.closed) return;
    this.turn?.abort();
    const turn = pending?.controller ?? new AbortController();
    this.turn = turn;
    let said = text,
      message = text;
    try {
      if (audio && this.speech.recognize) {
        this.arm();
        this.status("Transcribing locally…");
        text = await this.speech.transcript(audio, turn.signal, pending);
        if (turn.signal.aborted) return;
        if (!text) {
          this.head?.missed();
          return noTranscript(this, pending);
        }
        this.partial?.(text);
        said = message = text;
        if (this.head) {
          const left = await this.head.settle(text);
          if (!left || turn.signal.aborted) return;
          ({ text, message } = left);
          if (!text) {
            this.remember(said, left.reply || "Done");
            return this.done(left.reply || "Done");
          }
        }
        const workflow = this.workflow?.(text);
        if (workflow) {
          const result = await workflow;
          if (!turn.signal.aborted) this.done(result);
          return;
        }
        const step = this.shortcuts.match(text, this.language);
        const numbered = this.numbers?.(text);
        if (numbered) {
          const result = await numbered;
          if (!turn.signal.aborted) this.done(result);
          return;
        }
        if (step) {
          const result = await this.act(validate([step]), true);
          if (turn.signal.aborted) return;
          this.shortcuts.completed(step);
          this.done(result || "Done · " + text);
          return;
        }
        const quick = this.point && (await this.point(text, message));
        if (turn.signal.aborted) return;
        if (quick && !quick.message) return this.done(quick.answer ?? "Marked");
        // Whoever goes on from here has to know what was done already.
        if (quick) message = quick.message;
        audio = null;
        const plan = !quick && this.head?.adopt(said);
        if (plan) {
          this.turn = plan.controller;
          this.unfinished = { text: said };
          return;
        }
      }
      this.unfinished = { text: said };
      await this.converse(said, message, audio, turn);
    } catch (e) {
      if (turn.signal.aborted) return;
      this.fail(this.explain(e));
    }
  }
  explain(e) {
    return e?.name === "TimeoutError" || e instanceof IncompleteResponseError
      ? this.failure(e)
      : e.message;
  }
  // Look, ask and act until there's an answer. The AI gets `message`, which can
  // say more than `text`, the person's own words. A job began ahead of time.
  async converse(text, message, audio, turn, job?) {
    const { label } = this.constructor as typeof ChatCompletions;
    const endpoint =
      (this.constructor as typeof ChatCompletions).endpoint ?? this.endpoint;
    const say = sayFor(this, job);
    const answered = async (answer, remembered = answer) => {
      await job?.held?.promise;
      if (turn.signal.aborted) return;
      if (job?.finish) return job.finish(answer);
      this.unfinished = null;
      this.remember(job?.text ?? text, remembered);
      this.done(answer);
    };
    // “I meant green” about unfinished work asks for that work, not an answer.
    const dialogue =
      !audio &&
      message === text &&
      this.history.at(-1)?.content !== interrupted &&
      conversation(text, this.history, this.preferences);
    const messages = dialogue || [
      { role: "system", content: instructions + "\n" + this.preferences },
      ...this.history,
    ];
    const prompt = audio
      ? {
          type: "input_audio",
          input_audio: { format: "wav", data: audio.split(",")[1] },
        }
      : { type: "text", text: message };
    const seen = new Set();
    const view = new View(this);
    const past = [];
    let box, correctionRound;
    let corrected = false,
      closeUps = 0,
      marks = 0;
    for (let i = 0; i < 20; i++) {
      // A correction keeps the original screen binding and input baseline.
      if (i !== correctionRound && !job?.quiet) this.arm();
      if (!dialogue && i !== correctionRound) {
        say("Looking…");
        const shot = await view.read(() => !turn.signal.aborted, box);
        if (turn.signal.aborted) return;
        const { image: url, prompt: mode } = shot;
        const hint = aim(url, shot.hint);
        const content = [
          i
            ? {
                type: "text",
                text: mode || "Updated screen after your actions.",
              }
            : prompt,
          ...(hint ? [{ type: "text", text: hint }] : []),
          { type: "image_url", image_url: { url } },
        ];
        messages.push({ role: "user", content });
      }
      say("Thinking…");
      const requestSignal = AbortSignal.any([
        turn.signal,
        AbortSignal.timeout(90000),
      ]);
      const res = await this.request(endpoint, {
        method: "POST",
        redirect: "error",
        signal: requestSignal,
        headers: {
          ...(this.key ? { Authorization: "Bearer " + this.key } : {}),
          "Content-Type": "application/json",
          ...(this.constructor as typeof ChatCompletions).headers,
        },
        body: JSON.stringify(this.payload(messages, dialogue)),
      }).catch((e) => {
        throw Error(this.failure(e));
      });
      if (!res.ok)
        throw Error(
          {
            401: "Check your " + label + " API key.",
            402: label + " needs more credits.",
            429: label + " rate limit reached. Try again shortly.",
          }[res.status] ||
            label +
              " returned " +
              res.status +
              // From 500 on it's the server that failed, not the request.
              (res.status < 500 ? ". Check model availability." : "."),
        );
      const reply = await this.read(
        res,
        requestSignal,
        (partial) => {
          if (!turn.signal.aborted) say(partial);
        },
        label,
      );
      if (turn.signal.aborted) return;
      if (!reply) throw Error("No response from " + label + ".");
      if (!reply.tool_calls?.length) {
        if (typeof reply.content !== "string" || !reply.content.trim())
          throw Error("No answer from this model.");
        let answer = reply.content;
        if (!dialogue && desktopAsText(answer)) {
          const hint =
            "These steps came back as text and didn’t run. Choose a model that supports native tool calls.";
          answer += "\n\n" + (this.tr?.(hint) ?? hint);
        }
        return answered(answer, reply.content);
      }
      const [call, ...others] = reply.tool_calls;
      for (const each of reply.tool_calls) {
        if (dialogue || !each?.id || each.function?.name !== tool.name)
          throw Error("Unsupported tool request.");
        if (typeof each.id !== "string" || seen.has(each.id))
          throw Error("Paused · Duplicate tool request.");
        seen.add(each.id);
      }
      let parsed;
      try {
        parsed = JSON.parse(call.function.arguments);
      } catch {
        throw Error("Invalid tool arguments from " + label + ".");
      }
      let next;
      try {
        next = view.resolve(parsed?.steps);
      } catch (error) {
        if (!(error instanceof InvalidPlan)) throw error;
        // Close-ups go wrong more often and never send input, so they
        // don't use up the one correction for a plan that acts.
        if (error instanceof InvalidCloseUp) {
          if (++closeUps > maxCloseUpCorrections) throw error;
        } else if (error instanceof InvalidMark) {
          if (++marks > maxMarkCorrections) throw error;
        } else if (corrected) throw error;
        else corrected = true;
        // Discard even a string that looks like steps. Only a fresh
        // tool call can supply actions, within the same round limit.
        correctionRound = i + 1;
        const size = box ? "one step" : `1 to ${maxSteps} steps`;
        const reason =
          marks > 1 && error instanceof InvalidMark
            ? " The box or line can’t be read. Leave it out and answer without it."
            : error.hint
              ? ` ${error.message}. ${error.hint}`
              : "";
        messages.at(-1).content.push({
          type: "text",
          text: `Nothing ran in your last call.${reason} Do not repeat earlier actions. Send a steps array with ${size} in the next desktop call, or answer in text if no action is needed.`,
        });
        continue;
      }
      box = next.box;
      const steps = view.forComparison(next.steps ?? []);
      const same = (before) => repeats(before, steps);
      const known = past.filter(same).length;
      const inARow =
        (movesOn(steps) ||
          (steps.length === 1 && steps[0].action === "click")) &&
        past.slice(-known).every(same);
      if (known >= (inARow ? mostInARow : mostRepeats)) {
        return answered(this.tr?.(unsure) ?? unsure, unsure);
      }
      // Some of it waits until the person has finished the request.
      await job?.gate(next.steps ?? []);
      if (turn.signal.aborted) return;
      const result = box
        ? "Read only. No input sent."
        : await view.act(next.steps);
      if (turn.signal.aborted) return;
      // Scrolling on is no sign of trouble. One more item in the cart is.
      if (!view.unsent && steps.some(leavesTraces)) past.push(steps);
      messages.at(-1).content.splice(1);
      messages.push(
        reply,
        {
          role: "tool",
          tool_call_id: call.id,
          content: result || "Executed",
        },
        ...others.map(({ id }) => ({
          role: "tool",
          tool_call_id: id,
          content: oneAtATime,
        })),
      );
    }
    throw Error("Paused after 20 steps.");
  }
  // Services with another request format replace these two.
  payload(
    messages,
    dialogue,
  ): { model: string; tools?: unknown[]; [key: string]: unknown } {
    const { name, description, parameters } = desktopTool(this);
    return {
      model: this.model,
      ...((this.constructor as typeof ChatCompletions).stream
        ? { stream: true }
        : {}),
      messages,
      tools: dialogue
        ? undefined
        : [{ type: "function", function: { name, description, parameters } }],
      ...this.options?.(),
    };
  }
  read(...args: Parameters<typeof readMessage>) {
    return readMessage(...args);
  }
  failure(error) {
    const text = requestFailure(error);
    const values = {
      provider: (this.constructor as typeof ChatCompletions).label,
    };
    return (
      this.tr?.(text, values) ?? text.replace("{provider}", values.provider)
    );
  }
  remember(text, answer) {
    this.history = [
      ...this.history,
      { role: "user", content: text || "Previous spoken request" },
      { role: "assistant", content: answer },
    ].slice(-8);
  }
  interrupt() {
    // “No, make it green” only makes sense next to the request it corrects.
    if (this.unfinished) this.remember(this.unfinished.text, interrupted);
    this.unfinished = null;
    this.turn?.abort();
    this.head?.forget();
    this.abandon();
    this.speech.reset();
    this.cancel();
  }
  close() {
    this.closed = true;
    this.turn?.abort();
    this.head?.forget();
    this.abandon();
    this.speech.reset();
    this.history = [];
    this.unfinished = null;
  }
  fail(message) {
    if (this.closed) return;
    this.close();
    this.error(message);
  }
}
export = ChatCompletions;
