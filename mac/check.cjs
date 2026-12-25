const { app, BrowserWindow, desktopCapturer } = require("electron"),
  path = require("node:path"),
  fs = require("node:fs"),
  { once } = require("node:events"),
  { setTimeout: wait } = require("node:timers/promises"),
  assert = require("node:assert/strict");
const root = path.resolve(__dirname, "../.deps/mac-preview/app");
app.setPath(
  "userData",
  fs.mkdtempSync(path.join(app.getPath("temp"), "cu-mac-check-")),
);
app.commandLine.appendSwitch("force-renderer-accessibility");
let child, id;
const sources = desktopCapturer.getSources.bind(desktopCapturer);
desktopCapturer.getSources = async (o) => {
  assert.deepEqual(o.types, ["window"]);
  return (await sources(o)).filter((s) => s.id === "window:" + id + ":0");
};
const target = async () => {
  const w = new BrowserWindow({
    width: 660,
    height: 500,
    frame: false,
    resizable: false,
  });
  await w.loadURL(
    "data:text/html," +
      encodeURIComponent(
        '<body style="background:lime"><button style="width:140px;height:60px" onclick="this.innerText=\'Done\'">Next</button>',
      ),
  );
  process.on("message", async (m) => {
    if (m === "quit") return app.exit();
    if (m === "focus") {
      app.focus({ steal: true });
      w.focus();
      await wait(350);
    }
    process.send({
      focused: w.isFocused(),
      label: await w.webContents.executeJavaScript(
        "document.querySelector('button').innerText",
      ),
    });
  });
  process.send("ready");
};
async function run() {
  await wait(1300);
  const windows = () => BrowserWindow.getAllWindows();
  const bar = windows().find((w) =>
    w.webContents.getURL().endsWith("bar.html"),
  );
  const js = (s) => bar.webContents.executeJavaScript(s, true);
  await js(
    'globalThis.results=[];sky.on("ui",(name,data)=>{if(name==="end")results.push(data)});0',
  );
  child = require("node:child_process").spawn(process.execPath, [__filename], {
    stdio: ["ignore", "inherit", "inherit", "ipc"],
  });
  await once(child, "message");
  async function query(m) {
    child.send(m);
    return (await once(child, "message"))[0];
  }
  async function command(text, decision) {
    let reviewed = false;
    assert((await query("focus")).focused);
    id = require(path.join(root, "controls/window-mac")).windows(child.pid)[0]
      .id;
    app.emit("second-instance", {}, [], process.cwd(), { waylandOnly: false });
    for (let i = 0; i < 50 && !bar.isFocused(); i++) await wait(60);
    assert(bar.isFocused(), "bar focus");
    await wait(250);
    if (process.argv.includes("--speech") && decision === "allow") {
      const pcm = require("../.deps/opensky/scripts/synthetic-speech")(
        16000,
        text,
        "Samantha",
      );
      const clip = require(path.join(root, "speech"))
        .wave(pcm, 16000)
        .split(",")[1];
      await js(`results.length=0;navigator.mediaDevices.getUserMedia=async()=>{
 const ctx=new AudioContext({sampleRate:16000}),dest=ctx.createMediaStreamDestination();
 const src=ctx.createBufferSource();src.buffer=await ctx.decodeAudioData(Uint8Array.from(atob("${clip}"),c=>c.charCodeAt(0)).buffer);
 src.connect(dest);src.start(ctx.currentTime+0.8);return dest.stream;
 };$("go").click();0`);
    } else
      await js(
        "results.length=0;input.value=" +
          JSON.stringify(text) +
          ';refresh();$("command").requestSubmit();0',
      );
    for (let i = 0; i < 150; i++) {
      await wait(100);
      const panel = windows().find((w) =>
        w.webContents.getURL().endsWith("review.html"),
      );
      if (panel?.isVisible() && !reviewed && decision) {
        const ready = await panel.webContents.executeJavaScript(
          '!document.getElementById("allow").disabled',
        );
        if (ready) {
          await wait(400);
          assert.equal((await query("state")).label, "Next");
          const pos = await panel.webContents.executeJavaScript(
            '(()=>{const r=document.getElementById("' +
              decision +
              '").getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()',
          );
          for (const type of ["mouseDown", "mouseUp"])
            panel.webContents.sendInputEvent({
              type,
              ...pos,
              button: "left",
              clickCount: 1,
            });
          reviewed = true;
        }
      }
      const result = await js("results[0]");
      if (result) {
        console.log(text, result);
        if (decision) assert(reviewed);
        return result.text || "";
      }
    }
    throw Error(
      "No reply " + windows().map((w) => path.basename(w.webContents.getURL())),
    );
  }
  assert.match(await command("use this window"), /Using this window/);
  assert.match(await command("show numbers"), /click 1/i);
  assert.equal((await query("state")).label, "Next");
  console.log("Selection and numbering passed");
  await command("hide numbers");
  assert.match(await command("Point to Next"), /Marked/);
  await command("Go to the next step", "cancel");
  assert.equal((await query("state")).label, "Next");
  await command("use this window");
  await command("Go to the next step", "allow");
  assert.equal((await query("state")).label, "Done");
  console.log("Jev fixture denial and approval passed");
}
setTimeout(() => {
  child?.kill();
  app.exit(2);
}, 60000).unref();
if (process.send) app.whenReady().then(target);
else {
  require(path.join(root, "providers")).readKey = () => "fake";
  const localFetch = global.fetch;
  global.fetch = async (url, opts) => {
    if (new URL(url).hostname === "127.0.0.1") return localFetch(url, opts);
    assert.equal(url, "https://openrouter.ai/api/v1/decisions");
    const body = JSON.parse(opts.body);
    if (body.questions.target.type === "box") {
      assert.match(body.state[1].image_url.url, /^data:image/);
      return {
        ok: true,
        json: () => ({
          target: {
            box: { left: 0, top: 0, right: 0.2, bottom: 0.1 },
            confidence: 1,
          },
        }),
      };
    }
    assert.match(JSON.parse(body.state[0]).request, /go to the next step/i);
    return {
      ok: true,
      json: async () => ({
        answers: { target: { choice: "b0", confidence: 1 } },
      }),
    };
  };
  require(path.join(root, "main"));
  app
    .whenReady()
    .then(run)
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => {
      child?.send("quit");
      app.exit(process.exitCode || 0);
    });
}
