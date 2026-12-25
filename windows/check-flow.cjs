const { app, BrowserWindow, desktopCapturer } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { setTimeout: wait } = require("node:timers/promises");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "../.deps/ComputerUse-win/resources/app");
app.setPath(
  "userData",
  fs.mkdtempSync(path.join(app.getPath("temp"), "cu-flow-")),
);
if (process.argv.includes("--luna"))
  fs.writeFileSync(
    path.join(app.getPath("userData"), "preferences.json"),
    JSON.stringify({ models: { chatgpt: "gpt-6-luna" } }),
  );
let child, fixture;
const sources = desktopCapturer.getSources.bind(desktopCapturer);
desktopCapturer.getSources = async (opts) =>
  (await sources(opts)).filter((s) => s.id === "window:" + fixture + ":0");
const driver = require(path.join(root, "app/native"));
const { Subscription } = require(path.join(root, "app/codex"));
const ask = Subscription.prototype.ask;
Subscription.prototype.ask = function (...args) {
  assert(
    process.argv.includes("--live") &&
      fixture &&
      /^what does the button say[.?!]?$/i.test(args[0]),
  );
  this.act = async () => {
    throw Error("Test is read-only");
  };
  this.bind = () => this.act;
  return ask.apply(this, args);
};
const { WhisperServer } = require(path.join(root, "app/whisper"));
const available = WhisperServer.prototype.available;
WhisperServer.prototype.available = function () {
  this.dir = path.resolve(root, "../whisper");
  return available.call(this);
};
require(path.join(root, "app/main"));
async function check() {
  await wait(1100);
  const bar = BrowserWindow.getAllWindows().find((w) =>
    w.webContents.getURL().endsWith("bar.html"),
  );
  const run = (code) => bar.webContents.executeJavaScript(code, true);
  await run(
    'globalThis.results=[];sky.on("ui",(name,data)=>{if(name==="end")results.push(data)});0',
  );
  if (process.argv.includes("--luna"))
    assert.equal(await run("prefs.model"), "gpt-6-luna");
  child = require("node:child_process").spawn(
    process.execPath,
    [path.join(__dirname, "sample.cjs")],
    { stdio: ["ignore", "inherit", "inherit", "ipc"] },
  );
  const [{ id }] = await require("node:events").once(child, "message");
  fixture = id;
  await wait(600);
  for (let i = 0; i < 140 && driver.active()?.toString() !== id; i++)
    await wait(100);
  async function command(text) {
    assert.equal(driver.active()?.toString(), id, "Fixture lost focus");
    const speech =
      process.argv.includes("--speech") && text !== "use this window";
    const first = text === "show numbers";
    if (!speech || first) {
      child.send("handoff");
      await require("node:events").once(child, "message");
      app.emit("second-instance", {}, [], process.cwd(), {
        waylandOnly: false,
      });
      for (let i = 0; i < 50 && !bar.isFocused(); i++) await wait(50);
      assert(bar.isFocused(), "Bar did not take focus");
      await wait(200);
    }
    await run("results.length=0;0");
    if (speech) {
      if (first)
        await run(`globalThis.micCount=0;
        navigator.mediaDevices.getUserMedia=async()=>{
          micCount++;
          const ctx=new AudioContext({sampleRate:16000});
          const target=ctx.createMediaStreamDestination();
          globalThis.playClip=async(data)=>{
            const src=ctx.createBufferSource();
            src.buffer=await ctx.decodeAudioData(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
            src.connect(target);src.start(ctx.currentTime+0.3);
          };
          return target.stream;
        };$("go").click();0`);
      for (let i = 0; i < 50 && !(await run("audioReady")); i++)
        await wait(100);
      assert(await run("audioReady && micCount===1 && mode==='listening'"));
      const data = fs
        .readFileSync(
          path.resolve(
            __dirname,
            "../.deps/" + (first ? "numbers" : "question") + ".wav",
          ),
        )
        .toString("base64");
      await run("playClip(" + JSON.stringify(data) + ")");
    } else
      await run(
        "input.value=" +
          JSON.stringify(text) +
          ';refresh();$("command").requestSubmit();0',
      );
    for (let i = 0; i < 160; i++) {
      await wait(100);
      const result = await run("results[0]");
      if (result) {
        await wait(150);
        assert(
          bar.isVisible() &&
            (await run('!$("sheet").hidden && $("sheet").innerText.length>0')),
        );
        if (speech)
          assert(
            await run(
              "dictation && !dictation.pending && mode==='listening' && micCount===1 && results.length===1",
            ),
          );
        console.log(text, JSON.stringify(result));
        return result.text || "";
      }
    }
    throw Error("Timeout: " + text);
  }
  assert.match(await command("use this window"), /Using this window/i);
  assert.match(await command("show numbers"), /click 1/i);
  await wait(200);
  const overlay = BrowserWindow.getAllWindows().find((w) =>
    w.webContents.getURL().endsWith("overlay.html"),
  );
  assert(
    overlay.isVisible() &&
      (await overlay.webContents.executeJavaScript(
        'document.body.innerText.includes("1")',
      )),
  );
  if (process.argv.includes("--live"))
    assert.match(await command("What does the button say?"), /Next/i);
  if (process.argv.includes("--speech")) {
    await run('$("stop").click();0');
    await wait(400);
    assert(await run("!stream && !dictation && !voice"));
    console.log("One microphone session, auto-submit and Stop passed");
  }
}
function done(code) {
  if (child?.connected) child.send("exit");
  app.exit(code);
}
setTimeout(() => done(2), 50000);
app
  .whenReady()
  .then(check)
  .then(
    () => done(0),
    (e) => {
      console.error(e);
      done(1);
    },
  );
