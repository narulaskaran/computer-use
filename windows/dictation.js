// Scoped voice mode uses the same window and guarded executor as typed input.
// Keep the mic open, but discard blocks during inference, actions and approval.
let dictation = null;
function newTurn(d) {
  Object.assign(d, { blocks: [], spoken: 0, quiet: 0, pending: false });
}
function collectLocal(block) {
  const d = dictation;
  if (!d || document.hidden || d.pending || busy || mode !== "listening")
    return;
  const samples = new Int16Array(block);
  let power = 0;
  for (const n of samples) power += n * n;
  d.blocks.push(new Uint8Array(block));
  if (power / samples.length > 380 ** 2) {
    d.spoken++;
    d.quiet = 0;
  } else d.quiet++;
  // Retain a short lead-in, never transcribe a long stretch of silence.
  if (d.spoken < 8 && d.quiet >= 15) {
    d.blocks = d.blocks.slice(-12);
    d.spoken = 0;
    d.quiet = 0;
  }
  if (d.spoken >= 8 && d.quiet >= 50) void finishLocal(d);
  else if (d.blocks.length >= 1000) {
    // Don't execute a truncated sentence.
    stopLocal("Voice stopped. Try a shorter command.");
  }
}
function stopLocal(message) {
  reset();
  sky.send("stop");
  if (message) showReply(message);
}
async function finishLocal(d) {
  d.pending = true;
  const pcm = new Uint8Array(d.blocks.length * 640);
  d.blocks.forEach((block, i) => pcm.set(block, i * 640));
  d.blocks = [];
  show("working", "Transcribing locally");
  try {
    const text = await sky.invoke("dictate", pcm.buffer, d.id);
    if (d !== dictation) return;
    if (!text) {
      newTurn(d);
      show("listening");
      return;
    }
    if (
      /^(?:stop|stop listening|stop voice mode|end voice mode)[.!?]*$/i.test(
        text.trim(),
      )
    ) {
      stopLocal("Voice off");
      return;
    }
    show("working", text);
    sky.send("command", text, { voiceSession: d.id });
  } catch (err) {
    if (d !== dictation) return;
    stopLocal("Voice stopped. " + err.message);
  }
}
function resumeLocal(result) {
  const d = dictation;
  if (!d || !d.pending) return;
  if (!["reply", "note", "done", "missed"].includes(result.kind)) {
    reset();
    sky.send("stop");
    return;
  }
  newTurn(d);
  show("listening");
  if (result.text) showReply(result.text);
  announce("Listening");
}
document.addEventListener("visibilitychange", () => {
  // Temporary hiding for capture can race with the completion message.
  if (!document.hidden || !dictation) return;
  const d = dictation;
  setTimeout(() => {
    if (document.hidden && dictation === d && !d.pending) stopLocal();
  }, 350);
});
