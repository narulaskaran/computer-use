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
    child.send("handoff");
    await require("node:events").once(child, "message");
    app.emit("second-instance", {}, [], process.cwd(), { waylandOnly: false });
    for (let i = 0; i < 50 && !bar.isFocused(); i++) await wait(50);
    assert(bar.isFocused(), "Bar did not take focus");
    await wait(200);
    if (process.argv.includes("--speech") && text !== "use this window") {
      const name = text === "show numbers" ? "numbers" : "question";
      const data = fs
        .readFileSync(path.resolve(__dirname, "../.deps/" + name + ".wav"))
        .toString("base64");
      await run(`navigator.mediaDevices.getUserMedia=async()=>{
      const ctx=new AudioContext({sampleRate:16000});
      const target=ctx.createMediaStreamDestination();
      const src=ctx.createBufferSource();
      src.buffer=await ctx.decodeAudioData(Uint8Array.from(atob("${data}"),c=>c.charCodeAt(0)).buffer);
      src.connect(target);src.start(ctx.currentTime+0.3);return target.stream;
    };$("go").click();0`);
      for (let i = 0; i < 90 && !(await run("input.value")); i++)
        await wait(100);
      const draft = await run("input.value");
      console.log("Draft", draft);
      assert.equal(
        draft.toLowerCase().replace(/[.?!]$/, ""),
        text.toLowerCase().replace(/[.?!]$/, ""),
      );
      assert(await run('$("sheet").innerText.includes("Enter")'));
    } else await run("input.value=" + JSON.stringify(text) + ";refresh();0");
    await run('results.length=0;$("command").requestSubmit();0');
    for (let i = 0; i < 160; i++) {
      await wait(100);
      const result = await run("results[0]");
      if (result) {
        await wait(150);
        assert(
          bar.isVisible() &&
            (await run('!$("sheet").hidden && $("sheet").innerText.length>0')),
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
