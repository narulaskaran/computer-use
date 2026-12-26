// Gets going while somebody is still talking. It decides what may begin and
// when it may act. The client only knows how to ask its AI.
import type { ProviderCallbacks } from "./provider";
const {
  StepReader,
  corrects,
  reversible,
}: typeof import("./steps") = require("./steps");
const {
  validate,
  navigation,
}: typeof import("./commands") = require("./commands");

// How a client treats work that began ahead of time.
interface Job {
  // False once nobody wants the result any more.
  alive(): boolean;
  // While set, nothing about it shows in the bar.
  quiet: boolean;
  // The last thing it would have shown.
  said?: string;
  // What these steps have to wait for, if anything.
  gate(steps): Promise<void> | null;
  // An answer waits for this.
  held?: { promise: Promise<void>; resolve(): void };
  // Set for a single step. Its answer goes here and not to the person.
  finish?(reply: string): void;
  failed(error: Error): void;
  [key: string]: any;
}
interface Host extends Partial<ProviderCallbacks> {
  closed?: boolean;
  ready?: Promise<unknown>;
  shortcuts;
  language: string;
  point?;
  fail(message: string): void;
  // Ask the AI. Errors can be thrown or go to `failed`.
  work(message: string, job: Job): Promise<void>;
  // Give up the work that `work` began.
  abandon(): void;
}

// Steps that went ahead during one request.
class Early {
  reader = new StepReader();
  // Finished, and begun without anybody knowing how it ended.
  done: string[] = [];
  unsure: string[] = [];
  queue: Promise<void> = Promise.resolve();
  running = false;
  dropped = false;
  failed = false;
  reply = "";
  settle?: () => void;
  // Settles once the person has finished, and didn't take anything back.
  over = Promise.withResolvers<void>();
  ended = false;

  get begun() {
    return this.done.length + this.unsure.length;
  }
  stop() {
    this.dropped = this.reader.halted = true;
    this.settle?.();
  }
  end() {
    this.ended = true;
    this.over.resolve();
  }
}
const quoted = (steps: string[]) => steps.map((s) => `“${s}”`).join(", ");
const onlyThis = (step: string) =>
  `The user is still speaking and will say more. Do only this step now, then stop: “${step}”. Don’t prepare or guess what comes next.`;
// The AI always gets the whole request, since it can explain what's left.
function remaining(full: string, early: Early, text: string, matched) {
  return [
    `The user said: “${full}”.`,
    early.done.length &&
      `Already done while they were speaking: ${quoted(early.done)}. Don’t repeat that.`,
    early.unsure.length &&
      `Started while they were speaking, maybe not finished: ${quoted(early.unsure)}. Check the screen before you do that again.`,
    matched
      ? `Now do the rest: “${text}”`
      : "The words changed since then. Compare the screen with the request and do what is still missing.",
  ]
    .filter(Boolean)
    .join("\n");
}

class HeadStart {
  host: Host;
  early: Early | null = null;
  // The plan for a pause that could be the end, and the one that went on.
  prepared: Job | null = null;
  adopted: Job | null = null;

  constructor(host: Host, speech) {
    this.host = host;
    speech.onReading = (text) => this.reading(text);
    speech.onPause = (text) => this.prepare(text);
    speech.onResume = () => this.dropPrepared();
  }
  // True while somebody is in the middle of a request that has begun. Nothing
  // asks them a question then.
  get talking() {
    return !!this.early && !this.early.ended;
  }
  // The words so far. Steps that are finished run one after another.
  reading(text) {
    if (this.host.closed) return;
    const early = (this.early ??= new Early());
    if (early.ended) return;
    const steps = early.reader.read(text);
    if (corrects(text)) return this.dropStep();
    for (const step of steps)
      early.queue = early.queue.then(() => this.runStep(early, step));
  }
  // The words that no early step stands for.
  remainder(text) {
    const { reader } = this.early ?? {};
    return reader ? reader.rest(text, reader.taken.length).text : text;
  }
  drop() {
    this.host.abandon();
    this.host.cancel();
  }
  // They took something back while a step was under way.
  dropStep() {
    const { early } = this;
    if (!early || early.dropped) return;
    early.stop();
    if (!early.running) return;
    this.drop();
    if (!early.ended) this.host.status("Listening…");
  }
  async runStep(early: Early, step) {
    const { host } = this;
    const alive = () => !host.closed && !early.dropped;
    if (!alive() || early.failed) return;
    // Nothing is known to be on its way yet, so the end of the request can do it.
    if (!host.mayStart?.(step)) {
      early.failed = early.reader.halted = true;
      return;
    }
    early.running = true;
    let sure = false,
      error;
    early.unsure.push(step);
    try {
      await host.ready;
      if (!alive()) return;
      host.arm();
      const command = host.shortcuts.match(step, host.language);
      if (navigation(command)) {
        await host.act(validate([command]), true);
        if (alive()) host.shortcuts.completed(command);
      } else if (!(host.point && (await host.point(step)))) {
        if (!alive()) return;
        const { promise, resolve, reject } = Promise.withResolvers<string>();
        early.settle = () => resolve("");
        const job: Job = {
          alive,
          quiet: true,
          finish: resolve,
          failed: reject,
          gate: (steps) => (reversible(steps) ? null : early.over.promise),
        };
        host.work(onlyThis(step), job).catch(reject);
        early.reply = await promise;
      }
      sure = alive();
    } catch (e) {
      error = e;
    } finally {
      early.running = false;
      if (alive()) {
        // Input that nobody saw arrive counts as unfinished too.
        sure = (host.stepped?.() ?? true) && sure;
        if (sure) early.done.push(early.unsure.pop());
        else early.failed = early.reader.halted = true;
        if (error) {
          host.abandon();
          // The request is complete, so this is no longer ahead of anything.
          if (early.ended) host.fail(error.message);
        }
        if (!early.ended) host.status("Listening…");
      }
    }
  }
  // The person paused, and that could be the end of the request. Look and think
  // already, but hold everything the AI wants to do until it's certain.
  prepare(text) {
    const { host, early } = this;
    if (host.closed || this.prepared) return;
    const held = Promise.withResolvers<void>();
    const prepared: Job = (this.prepared = {
      message: "",
      begun: false,
      quiet: true,
      dropped: false,
      held,
      alive: () => !host.closed && !prepared.dropped,
      gate: () => held.promise,
      failed: (error) => {
        if (!prepared.alive()) return;
        if (!prepared.quiet) return host.fail(error.message);
        // The end of the pause starts over.
        this.dropPrepared();
      },
    });
    const run = async () => {
      await host.ready;
      await early?.queue;
      if (!prepared.alive() || this.early !== early) return;
      const { text: rest, message } = this.left(text, early);
      if (!rest || !host.mayPrepare?.(rest)) return;
      prepared.message = message;
      prepared.begun = true;
      await host.work(message, prepared);
    };
    run().catch(prepared.failed);
  }
  dropPrepared(listening = true) {
    const { prepared, host } = this;
    if (!prepared) return;
    this.prepared = null;
    prepared.dropped = true;
    prepared.held.resolve();
    if (!prepared.begun) return;
    this.drop();
    if (listening) host.status("Listening…");
    else host.arm();
  }
  // What's still to be done of a request, and how to say that to the AI.
  left(full, early: Early | null) {
    if (!early?.begun) return { text: full, message: full };
    const { text, matched } = early.reader.rest(full, early.begun);
    if (matched && !text && early.unsure.length)
      return { text: full, message: remaining(full, early, "", false) };
    return {
      text,
      message: remaining(full, early, text, matched),
      reply: early.reply,
    };
  }
  // The request is complete. Finish the steps that already began, unless the
  // last words took something back. Nothing comes back if it was interrupted.
  async settle(full): Promise<{
    text: string;
    message: string;
    reply?: string;
  } | void> {
    const { early } = this;
    let left = this.left(full, null);
    if (early) {
      if (corrects(this.remainder(full))) this.dropStep();
      early.end();
      await early.queue;
      if (this.host.closed || this.early !== early) return;
      this.early = null;
      left = this.left(full, early);
      if (early.begun) this.host.arm();
    }
    if (this.prepared?.message !== left.message) this.dropPrepared(false);
    return left;
  }
  // Nothing was said after all.
  missed() {
    this.dropPrepared(false);
    this.dropStep();
    this.early = null;
  }
  // The pause was the end. A plan that began then goes on, and may act now.
  adopt(text): Job | null {
    const { prepared } = this;
    if (!prepared) return null;
    this.prepared = null;
    this.adopted = prepared;
    prepared.text = text;
    prepared.quiet = false;
    this.host.status(prepared.said || "Thinking…");
    prepared.held.resolve();
    return prepared;
  }
  // Stop, or a new request.
  forget() {
    const { early, prepared, adopted } = this;
    this.early = this.prepared = this.adopted = null;
    early?.stop();
    early?.end();
    for (const job of [prepared, adopted]) {
      if (!job) continue;
      job.dropped = true;
      job.held.resolve();
    }
  }
}
// Show it, unless nobody should know about this work yet.
function sayFor(host: { status?(text: string): void }, job?: Job) {
  return (text) => {
    if (job) job.said = text;
    if (!job?.quiet) host.status(text);
  };
}
export = { HeadStart, sayFor };
