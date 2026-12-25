// In one-window mode the microphone only fills the editable command field.
// No audio is routed to the provider or the automatic action loop.
let dictation = null;
function collectLocal(block) {
  const d = dictation;
  if (!d || d.pending) return;
  d.blocks.push(new Uint8Array(block));
  const samples = new Int16Array(block);
  let power = 0;
  for (const n of samples) power += n * n;
  if (power / samples.length > 380 ** 2) {
    d.spoken++;
    d.quiet = 0;
  } else d.quiet++;
  if ((d.spoken >= 8 && d.quiet >= 55) || d.blocks.length >= 1000)
    finishLocal();
}
async function finishLocal() {
  const d = dictation;
  if (!d || d.pending) return;
  const pcm = new Uint8Array(d.blocks.length * 640);
  d.blocks.forEach((block, i) => pcm.set(block, i * 640));
  reset();
  if (!pcm.length) return;
  const pending = (dictation = { pending: true });
  show("working", "Transcribing locally");
  try {
    const text = await sky.invoke("dictate", pcm.buffer);
    if (dictation !== pending) return;
    if (!text) throw Error("No speech recognized. Try again.");
    dictation = null;
    show("idle");
    input.value = text;
    const prompt = "Review the transcript, then press Enter to send.";
    openSheet("draft", h("p.sp2", null, prompt));
    announce(prompt);
    refresh();
    input.focus();
  } catch (err) {
    if (dictation !== pending) return;
    dictation = null;
    show("idle");
    fail(err);
  }
}
window.addEventListener("blur", () => {
  if (dictation) reset();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && dictation) reset();
});
