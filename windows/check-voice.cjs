const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { setTimeout: wait } = require("node:timers/promises");
const { app, BrowserWindow } = require("electron");
const resources = path.resolve(__dirname, "../.deps/ComputerUse-win/resources");
const root = path.join(resources, "app");
app.setPath(
  "userData",
  fs.mkdtempSync(path.join(app.getPath("temp"), "cu-dictation-")),
);
delete process.env.OPENSKY_WHISPER_PORT;
const { WhisperServer } = require(path.join(root, "app/whisper"));
const available = WhisperServer.prototype.available;
WhisperServer.prototype.available = function () {
  this.dir = path.join(resources, "whisper");
  return available.call(this);
};
require(path.join(root, "app/main"));
async function check() {
  await wait(1400);
  const bar = BrowserWindow.getAllWindows().find((w) =>
    w.webContents.getURL().endsWith("bar.html"),
  );
  const run = (code) => bar.webContents.executeJavaScript(code, true);
  const settings = await run(
    '({provider:prefs.provider,model:prefs.model,local:prefs.packagedVoice,scope:prefs.oneWindow,hidden:$("go").hidden})',
  );
  console.log(settings);
  assert.deepEqual(settings, {
    provider: "chatgpt",
    model: "gpt-6.1-terra",
    local: true,
    scope: true,
    hidden: false,
  });
  const pcm = fs.readFileSync(
    path.resolve(
      __dirname,
      "../.deps/opensky/test/fixtures/stop-listening.pcm",
    ),
  );
  await run(`navigator.mediaDevices.getDisplayMedia=()=>Promise.reject(Error("no display"));
 navigator.mediaDevices.getUserMedia=async()=>{
 const ctx=new AudioContext({sampleRate:16000});
 const target=ctx.createMediaStreamDestination();
 const src=ctx.createBufferSource();
 const bytes=Uint8Array.from(atob("${pcm.toString("base64")}"),c=>c.charCodeAt(0));
 const raw=new Int16Array(bytes.buffer);
 src.buffer=ctx.createBuffer(1,raw.length,16000);
 src.buffer.getChannelData(0).set(Float32Array.from(raw,x=>x/32768));
 src.connect(target);src.start(ctx.currentTime+0.3);
 return target.stream;
 };$("go").click();0`);
  for (let i = 0; i < 160; i++) {
    await wait(100);
    const state = await run(
      '({mode,stream:!!stream,err:$("sheet").innerText})',
    );
    if (state.err.length > 0 || i === 159) {
      console.log(state);
      assert.match(state.err, /Voice off/i);
      assert(!state.stream);
      break;
    }
  }
  await run('input.value=""; refresh(); $("go").click();0');
  await wait(250);
  await run(
    'document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}));0',
  );
  await wait(650);
  assert(await run('!dictation && !stream && !input.value && mode==="idle"'));
  console.log("Escape cancelled recording");
  if (!process.argv.includes("--live")) return;
  const { Subscription } = require(path.join(root, "app/codex"));
  const image =
    "data:image/png;base64," +
    fs.readFileSync(path.join(root, "assets/icon.png")).toString("base64");
  const { promise, resolve, reject } = Promise.withResolvers();
  const client = new Subscription(null, {
    model: settings.model,
    localVoice: true,
    language: "en",
    provider: "chatgpt",
    frame: async () => image,
    arm() {},
    cancel() {},
    status() {},
    act() {
      throw Error("Input disabled");
    },
    done: resolve,
    error: (m) => reject(Error(m)),
  });
  try {
    await client.ask(
      "What is the dominant color of this app icon? Reply with the color only. Do not act.",
    );
    const reply = await promise;
    console.log("Codex:", reply);
    assert.match(reply, /blue/i);
  } finally {
    client.close();
  }
}
const timer = setTimeout(() => app.exit(2), 50000);
app
  .whenReady()
  .then(check)
  .then(
    () => app.quit(),
    (e) => {
      console.error(e);
      app.exit(1);
    },
  );
