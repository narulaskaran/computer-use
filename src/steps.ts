// Finds the steps somebody has finished saying while they're still talking.
// This only reads words. It never runs anything, and when in doubt a step
// waits for the end of the request, as it would without this.
const {
  local,
  navigation,
  withoutCommandPrefix,
}: typeof import("./commands") = require("./commands");

// Words that begin a new step after “and” or a comma. Leave out the ones that
// are often names, as in “open Copy and Paste” or “the Save and Print menu”.
// “Show and Tell” and “Search and Find” are names too.
const verbs =
  "open|go|click|press|type|scroll|switch|select|choose|turn|close|search|write|send|delete|empty|make|create|add|change|read|reply|launch|move|drag|bring|take|put|rename";
// These need something definite behind them to count as a new step.
const others =
  "find|play|pick|check|copy|paste|save|print|get|set|look|lower|raise";
const verb =
  `(?:(?:uh|um)[,]?\\s+)?(?:(?:${verbs})\\s+\\S` +
  `|(?:${others})\\s+(?:the|my|a|an|some|it|out|at|me)\\b|(?:show|tell)\\s+(?:me|us)\\b)`;
// “Then” always moves on. After “and” or punctuation, a verb with something
// behind it has to follow.
const boundary = new RegExp(
  "(?:[,;.!]\\s*|\\s+)(?:and\\s+)?(?:(?:uh|um)[,]?\\s+)?(?:then|after that)\\b[,]?\\s+(?=\\S)" +
    `|(?:[,;.!]\\s*|\\s+)and\\s+(?=${verb})` +
    `|[,;.!]\\s+(?:now\\s+)?(?=${verb})`,
  "gi",
);
// Taking something back, or changing one's mind.
const correction =
  /\b(?:no|nope|not|wait|actually|never ?mind|cancel|scratch that|sorry|i mean|i meant|instead|rather|undo|stop|don['’]?t|hold on|hang on|oops)\b/i;
// These tie a step to other words, so it isn't complete by itself. A name can
// hold anything, even “and then there were none”.
const joined =
  /[,;]\s|\b(?:named|called|titled|saying|says|and|or|but|if|unless|until|when|once|after|before|while|because|so|how|what|why|where|which|who|whether)\b/i;
// Steps that may be hard to undo always wait, whatever verb they begin with.
const lasting =
  /\b(?:delete|remove|erase|empty|send|post|publish|share|buy|pay|order|book|purchase|checkout|subscribe|install|uninstall|run|execute|terminal|shell|sign|log|shut|restart|reboot|format|reset|confirm|accept|agree|allow|submit|call|record)\b/i;
const move =
  /^(?:open(?: up)?|launch|go(?: over)? to|navigate to|switch(?: over)? to|bring up|show(?: me)?|take me to) (?:the |my )?(.+)$/i;
// “Take” in “Take and Go” isn't what they want to open. A second command in the
// same step means that its end was missed.
const command = new RegExp(`\\b(?:${verbs}|${others}|show|tell)\\b`, "i");
const vague = /^(?:now|it|that|this|there|here|one|them|those|these)\b/i;

const key = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const corrects = (text: string) => correction.test(text);

// Every step with another one behind it, and where the next one begins.
function split(text: string) {
  const steps: { text: string; next: number }[] = [];
  let start = 0;
  for (const match of text.matchAll(boundary)) {
    const step = text.slice(start, match.index).trim();
    start = match.index + match[0].length;
    if (step) steps.push({ text: step, next: start });
  }
  return steps;
}

// A step without the words people put in front of it.
const plain = (step: string) =>
  withoutCommandPrefix(
    step
      .trim()
      .replace(
        /^(?:(?:ok|okay|so|now|first|um|uh|well|and|then)\b,?\s+)+/i,
        "",
      ),
  ).trim();

// Only looking around: opening, scrolling, and going somewhere. A step has to
// name its target, since “open that” can depend on what comes next.
function early(step: string) {
  const text = plain(step);
  if (
    !text ||
    text.split(/\s+/).length > 10 ||
    corrects(text) ||
    joined.test(text) ||
    lasting.test(text)
  )
    return false;
  if (navigation(local(text, "en"))) return true;
  if (/^(?:scroll (?:up|down|to)\b|go (?:back|forward)$)/i.test(text))
    return true;
  if (/^(?:click|select|choose)(?: on)? .+ (?:tab|menu)$/i.test(text))
    return true;
  const target = move.exec(text)?.[1];
  return !!target && !vague.test(target) && !command.test(target);
}

// One spoken request. The words can still change while more of it is heard, so
// a step counts only once two readings in a row agree on it.
class StepReader {
  halted = false;
  taken: string[] = [];
  #last: string[] = [];

  // The steps that are new and can go ahead, in order.
  read(text: string): string[] {
    if (this.halted) return [];
    const found = split(text);
    const keys = found.map((step) => key(step.text));
    const last = this.#last;
    this.#last = keys;
    // The words of a step that already went ahead came out differently.
    const changed =
      keys.length >= this.taken.length &&
      this.taken.some((step, i) => step !== keys[i]);
    if (changed || corrects(text)) {
      this.halted = true;
      return [];
    }
    const ready: string[] = [];
    for (let i = this.taken.length; i < keys.length; i++) {
      if (keys[i] !== last[i]) break;
      // A later step can depend on this one, so the order stays.
      if (!early(found[i].text)) {
        this.halted = true;
        break;
      }
      this.taken.push(keys[i]);
      ready.push(plain(found[i].text));
    }
    return ready;
  }
  // What's left of the whole request after its first `count` steps. Without a
  // match, nobody knows which words were done, so everything is left.
  rest(text: string, count: number): { text: string; matched: boolean } {
    if (!count) return { text, matched: true };
    const found = split(text).slice(0, count);
    const matched =
      found.length === count &&
      found.every((step, i) => key(step.text) === this.taken[i]);
    return {
      matched,
      text: matched ? text.slice(found[count - 1].next).trim() : text,
    };
  }
}

// What an AI may do for such a step before the person has finished. Everything
// else it asks for waits until then.
const reversible = (steps: { action: string; effect?: string }[]) =>
  steps.every(
    (step) =>
      (step.effect ?? "none") === "none" &&
      (["open", "scroll", "wait", "move", "label", "box", "line"].includes(
        step.action,
      ) ||
        ["click", "double_click", "click_control"].includes(step.action) ||
        (step.action === "press" && navigation(step))),
  );

export = { StepReader, split, early, corrects, reversible, key };
