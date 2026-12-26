const {
  canPreviewSpeech,
}: typeof import("./local-services") = require("./local-services");

// The renderer sends 20 ms mono PCM16 blocks at the provider’s native rate.
function waveBuffer(data, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write("RIFF");
  h.writeUInt32LE(data.length + 36, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
function wave(data, rate = 24000) {
  return "data:audio/wav;base64," + waveBuffer(data, rate).toString("base64");
}
const audible = 380 ** 2;
function power(data, ceiling = Infinity) {
  let sum = 0;
  for (let i = 0; i < data.length; i += 2)
    sum += Math.min(data.readInt16LE(i) ** 2, ceiling);
  return sum / (data.length / 2);
}
function isLoud(data) {
  return power(data) > audible;
}
// A fan or a hissing headset can stay above the fixed limit all day, and then
// no request ever seems to end. Speech always has gaps, so the quietest moments
// of the last three seconds are the room itself.
class Room {
  levels = new Float64Array(150);
  sorted = new Float64Array(150);
  count = 0;
  cursor = 0;
  floor = 0;
  limit = audible;
  // A single hit on a key can carry more energy than a whole vowel. When
  // waiting for speech to begin, cap what its peak counts for. The audio itself
  // stays the same.
  loud(data, limitPeaks) {
    const level = power(data);
    if (this.count < 150) {
      this.levels[this.count] = level;
      // Insertion into sorted[0..count]
      let lo = 0,
        hi = this.count;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (this.sorted[mid] < level) lo = mid + 1;
        else hi = mid;
      }
      if (lo < this.count) this.sorted.copyWithin(lo + 1, lo, this.count);
      this.sorted[lo] = level;
      this.count++;
    } else {
      const old = this.levels[this.cursor];
      this.levels[this.cursor] = level;
      this.cursor = (this.cursor + 1) % 150;
      if (old !== level) {
        // Remove `old` from sorted[0..150)
        let lo = 0,
          hi = 150;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (this.sorted[mid] < old) lo = mid + 1;
          else hi = mid;
        }
        const removeAt = lo;
        // Find insertion index for `level` in the 149 remaining elements
        lo = 0;
        hi = 149;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          const v = this.sorted[mid < removeAt ? mid : mid + 1];
          if (v < level) lo = mid + 1;
          else hi = mid;
        }
        if (lo < removeAt) this.sorted.copyWithin(lo + 1, lo, removeAt);
        else if (lo > removeAt)
          this.sorted.copyWithin(removeAt, removeAt + 1, lo + 1);
        this.sorted[lo] = level;
      }
      this.floor = this.sorted[7];
      // Three times the room, but never more than clear speech, or nobody
      // could make a spoken “stop” heard. A room that is about as loud as
      // clear speech needs a little more than itself, or no request would end.
      this.limit = Math.max(
        audible,
        Math.min(
          this.floor * 3 ** 2,
          Math.max(4096 ** 2, this.floor * 1.7 ** 2),
        ),
      );
    }
    const { limit } = this;
    return (limitPeaks ? power(data, limit * 4 ** 2) : level) > limit;
  }
}
function noTranscript(client, pending) {
  // Clear any provisional words so they don't look like an accepted command.
  client.partial?.("");
  if (client.missed) return client.missed(!!pending?.brief);
  const message = "Whisper didn’t recognize a command. Try again or type it.";
  client.done(client.tr?.(message) ?? message);
}
// How long somebody can think in the middle of a sentence, in 20 ms blocks.
// Give a speaker a full second to pick up the sentence, plus a little room
// for the beginning of the next word to register.
const thinkingBlocks = 60;
const onsetBlocks = 4;
const previewBlocks = 15;
// Less sound than this, without any words in it, wasn't somebody speaking.
const briefBlocks = 15;
// A computer that needs this many milliseconds for a clip has none to spare for
// guesses that the next word throws away.
const slow = 600;
// What belongs to the clip being spoken now.
const clipState = [
  ...["parts", "active", "loud", "quiet", "attempts", "partialBlocks", "sound"],
  "limit",
  ...["pending", "partialRequest", "held", "wordless", "late", "skipPreviews"],
];
class Speech {
  declare working: () => boolean;
  declare room: Room;
  declare rate: number;
  declare pauseBlocks: number;
  declare prepare: () => void;
  declare start: () => void;
  declare submit;
  declare late;
  declare recognize: (
    audio: Buffer | string,
    signal: AbortSignal,
  ) => Promise<string>;
  declare rawAudio: boolean;
  declare onPartial: (text: string) => void;
  declare complete: (text: string) => boolean;
  // Only with a head start. Every reading of the clip so far, then a pause that
  // could be the end of it, and the person going on after all.
  declare onReading?: (text: string) => void;
  declare onPause?: (text: string) => void;
  declare onResume?: () => void;
  declare pending;
  declare partialRequest;
  declare skipPreviews: boolean;
  declare sound: number;
  declare parts: Buffer[];
  declare took: number;
  declare held: boolean;
  declare wordless: boolean;
  declare quiet: number;
  declare loud: number;
  declare partialBlocks: number;
  declare attempts: number;
  declare active: boolean;
  declare limit: number;

  // `working` says whether an earlier request is still under way.
  constructor(start, submit, prepare, rate = 24000, working = () => false) {
    this.working = working;
    this.room = new Room();
    this.rate = rate;
    // With direct audio there are no words yet to tell if this is a whole
    // command. Only a known local shortcut can take the shorter path.
    this.pauseBlocks = thinkingBlocks;
    this.prepare = prepare;
    this.start = start;
    this.submit = submit;
    this.late = [];
    this.reset();
  }
  // `complete` says whether these words are a whole built-in command. It must
  // not act on them.
  useLocalTranscription(
    recognize,
    onPartial,
    complete = (_text: string) => false,
    { raw = false } = {},
  ) {
    this.pauseBlocks = 13;
    this.recognize = recognize;
    this.rawAudio = raw;
    this.onPartial = onPartial;
    this.complete = complete;
  }
  discardTranscript() {
    const { pending } = this;
    pending?.controller.abort();
    this.pending = null;
    if (pending?.told) this.onResume?.();
  }
  // Keep reading a longer request while its steps can still go ahead.
  get longest() {
    return this.onReading ? 500 : 150;
  }
  discardPartial() {
    if (!this.partialRequest) return;
    // Cancelling the response doesn't guarantee the server stopped working.
    // Give the rest of this utterance to the final transcript.
    // Steps are found in these, so with a head start they go on.
    this.skipPreviews = !this.onReading;
    this.partialRequest.controller.abort();
    this.partialRequest = null;
  }
  // Turn what was said so far into text, and note how long that took.
  async read(signal) {
    // Whisper can make up words for a clip that is only the room.
    if (!this.sound) return "";
    const started = performance.now();
    const pcm = Buffer.concat(this.parts);
    const audio = this.rawAudio
      ? waveBuffer(pcm, this.rate)
      : wave(pcm, this.rate);
    const text = await this.recognize(audio, signal);
    this.took = performance.now() - started;
    return text?.trim();
  }
  // Whether there's time to transcribe words while they're still being said.
  get quick() {
    const every = previewBlocks * 20;
    return !(this.took >= every) && canPreviewSpeech(every);
  }
  startPartial() {
    if (!this.onPartial || this.parts.length < 12) return;
    // The work under way waits for this one, so it's worth the time anywhere.
    if (
      !this.undecided &&
      (this.skipPreviews || this.parts.length > this.longest || !this.quick)
    )
      return;
    const controller = new AbortController();
    const request = { controller };
    this.partialRequest = request;
    this.read(controller.signal)
      .then((text) => {
        if (this.partialRequest !== request) return;
        this.heard(text);
        if (text) this.onPartial(text);
        this.tell(text);
      })
      .catch(() => {})
      .finally(() => {
        if (this.partialRequest === request) this.partialRequest = null;
      });
  }
  // A sound during other work belongs to nobody until it has words in it.
  tell(text) {
    if (text && !this.held) this.onReading?.(text);
  }
  async transcript(audio, signal, pending) {
    if (signal.aborted) {
      pending?.controller.abort(signal.reason);
      signal.throwIfAborted();
    }
    if (pending) {
      // A voice trial owns its own signal. Once end() hands off the clip,
      // reset() can no longer stop that local request.
      const caller = signal === pending.controller.signal ? null : signal;
      const cancel = () => pending.controller.abort(signal.reason);
      caller?.addEventListener("abort", cancel, { once: true });
      let text;
      try {
        text = await pending.result;
      } finally {
        caller?.removeEventListener("abort", cancel);
      }
      signal.throwIfAborted();
      const { error, last } = pending;
      // A timed-out clip already used the full Whisper budget. Other failures
      // get one more try.
      if (error && (last || error.cause?.name === "TimeoutError")) throw error;
      if (text || last) return text;
    }
    return this.recognize(audio, signal);
  }
  // Turn what was said so far into text, on this computer only.
  hear(last) {
    const controller = new AbortController();
    const pending: {
      controller: AbortController;
      last: typeof last;
      result?: Promise<unknown>;
      text?: string;
      error?: unknown;
      settled?: boolean;
      told?: boolean;
    } = { controller, last };
    this.pending = pending;
    pending.result = this.read(controller.signal)
      .then(
        (text) => (pending.text = text),
        (error) => (pending.error = error),
      )
      .then(() => {
        pending.settled = true;
        if (this.pending === pending) {
          this.heard(pending.text);
          this.tell(pending.text);
          this.decide();
        }
        const clip = this.late.find((late) => late.pending === pending);
        if (clip) this.arrive(clip);
        return pending.text;
      });
  }
  // A sound during a request could be a door or a new instruction. The work
  // goes on until there are words, but no new step starts before that.
  get unclear() {
    return this.undecided || this.late.some(({ wordless }) => !wordless);
  }
  get undecided() {
    return this.held && !this.wordless;
  }
  heard(text) {
    if (!this.held) return;
    this.wordless = !text;
    if (!text) return;
    this.held = false;
    this.interject();
  }
  // The new instruction takes over. start() forgets every clip, and the person
  // may still be speaking.
  interject() {
    const { ...clip } = this;
    this.pending = this.partialRequest = null;
    this.late = [];
    this.start();
    for (const name of clipState) this[name] = clip[name];
  }
  // A clip that ended before it was turned into text. If that failed, nobody
  // knows what was said. It could have been “stop”.
  arrive(clip) {
    this.late = this.late.filter((late) => late !== clip);
    if (!clip.pending.text && !clip.pending.error) return;
    this.interject();
    this.submit(clip.audio, clip.pending);
  }
  // The shortest pause is over. A whole command ends the request. Anything
  // else gives the speaker time to go on.
  decide() {
    if (this.quiet < this.pauseBlocks || this.loud) return;
    const { pending } = this;
    if (!pending) return this.hear(true);
    if (!pending.settled || pending.stale) return;
    const { text, error, last } = pending;
    if (text) {
      if (this.complete(text)) this.end();
      else if (this.onPause && !this.held && !pending.told) {
        pending.told = true;
        this.onPause(text);
      }
    } else if (last || error?.cause?.name === "TimeoutError") this.end();
    else this.hear(true);
  }
  end() {
    if (this.pending?.stale) this.discardTranscript();
    const { held, wordless } = this;
    if (held && !this.pending) this.hear(true);
    // The submitted turn now owns cancellation of the local request.
    const { pending } = this;
    this.pending = null;
    const pcm = Buffer.concat(this.parts);
    const audio = this.rawAudio
      ? waveBuffer(pcm, this.rate)
      : wave(pcm, this.rate);
    if (pending) pending.brief = this.sound < briefBlocks;
    this.clear();
    if (held) {
      const clip = { audio, pending, wordless };
      this.late.push(clip);
      if (pending.settled) this.arrive(clip);
      return;
    }
    // Local transcription may still be running and may never need a picture.
    // Leave Stop in reach until the request actually asks for the screen.
    if (!this.recognize) this.prepare?.();
    this.submit(audio, pending);
  }
  reset() {
    this.clear();
    for (const { pending } of this.late) pending.controller.abort();
    this.late = [];
  }
  clear() {
    this.discardTranscript();
    this.discardPartial();
    this.held = this.wordless = false;
    this.partialBlocks = 0;
    this.sound = 0;
    this.skipPreviews = false;
    this.attempts = 0;
    this.parts = [];
    this.loud = 0;
    this.quiet = 0;
    this.active = false;
  }
  // The noise of a room starts a clip before anyone knows that it's the room.
  // Then keep only what stands out from it, and a moment before that. Twice the
  // level of the room is enough here, so that a soft first word stays.
  settle() {
    this.limit = this.room.limit;
    const clear = this.parts.map((data) => power(data) > this.room.floor * 4);
    const first = clear.findIndex((loud, i) => loud && clear[i + 1]);
    this.parts = this.parts.slice(first < 0 ? -14 : Math.max(0, first - 14));
    this.sound = first < 0 ? 0 : clear.filter(Boolean).length;
  }
  push(bytes) {
    const data = Buffer.from(bytes);
    if (data.length !== this.rate / 25) return;
    const loud = this.room.loud(data, !this.active && !!this.recognize);
    this.parts.push(data);
    if (!this.active) {
      if (this.parts.length > 14) this.parts.shift();
      this.loud = loud ? this.loud + 1 : 0;
      if (this.loud >= onsetBlocks) {
        const prefix = this.parts;
        // The work can end while its last interruption is still being read.
        this.held =
          !!this.recognize && (this.working() || this.late.length > 0);
        if (!this.held) this.start();
        this.parts = prefix;
        this.active = true;
        this.partialBlocks = 0;
        this.sound = onsetBlocks;
        this.limit = this.room.limit;
      }
    } else {
      if (this.room.limit > 2 * this.limit) this.settle();
      this.loud = loud ? this.loud + 1 : 0;
      if (loud) this.sound++;
      const limit = this.recognize ? thinkingBlocks : this.pauseBlocks;
      // Ignore brief noises in the middle of a pause. Near the end there
      // isn't time to distinguish a noise from the start of the next word,
      // so give the speaker the full pause again.
      const talking =
        loud &&
        (this.quiet < this.pauseBlocks ||
          this.loud >= onsetBlocks ||
          this.quiet >= limit - onsetBlocks);
      if (talking) this.discardTranscript();
      else if (loud && this.pending) this.pending.stale = true;
      // A reading for the next step can finish between two words. Only a pause
      // long enough for a transcript of its own ends it.
      const gap = !!this.onReading && this.quiet < this.pauseBlocks - 8;
      if (!loud && !this.undecided && !gap) this.discardPartial();
      if (talking && !this.partialRequest) {
        this.partialBlocks++;
        // Find out sooner whether to stop the work under way.
        const enough = this.undecided && this.quick ? 8 : previewBlocks;
        if (this.partialBlocks >= enough) {
          this.partialBlocks = 0;
          this.startPartial();
        }
      }
      this.quiet = talking ? 0 : this.quiet + 1;
      // Only Whisper can start early. Keep every action, screenshot and remote
      // request behind the end of speech. Limit repeat work on the local
      // server during longer dictation.
      if (
        this.recognize &&
        this.quiet === this.pauseBlocks - 7 &&
        this.parts.length <= 150 &&
        this.attempts < (this.took > slow ? 1 : 2)
      ) {
        this.attempts++;
        this.hear(false);
      }
      if ((!loud && this.quiet >= limit) || this.parts.length >= 1500)
        this.end();
      else if (this.recognize) this.decide();
    }
  }
}
export = { Speech, wave, waveBuffer, isLoud, noTranscript };
