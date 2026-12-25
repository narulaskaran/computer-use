const {
  app,
  BrowserWindow,
  desktopCapturer,
  session,
  screen,
} = require("electron");
const path = require("node:path");
const assert = require("node:assert/strict");
const { setTimeout: wait } = require("node:timers/promises");
const {
  WindowOnly,
} = require("../.deps/ComputerUse-win/resources/app/app/window-only");
app.setPath(
  "userData",
  require("node:fs").mkdtempSync(path.join(app.getPath("temp"), "cu-test-")),
);
app.commandLine.appendSwitch("force-renderer-accessibility");
const make = async (html, opts) => {
  const w = new BrowserWindow({
    frame: false,
    show: false,
    webPreferences: { sandbox: true },
    ...opts,
  });
  await w.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
  return w;
};
const adapter = require("../.deps/ComputerUse-win/resources/app/app/controls/windows");
const driver = require("../.deps/ComputerUse-win/resources/app/app/native");
const keys = adapter.createKeys();
let child;
async function check() {
  const w = await make("<title>stream</title>", { width: 320, height: 200 });
  await w.loadFile(path.join(__dirname, "stream.html"));
  w.webContents.setBackgroundThrottling(false);
  child = require("node:child_process").spawn(
    process.execPath,
    [path.join(__dirname, "sample.cjs")],
    { stdio: ["ignore", "inherit", "inherit", "ipc"] },
  );
  const [{ id, bounds }] = await require("node:events").once(child, "message");
  const active = () => driver.active()?.toString() === id;
  await keys.warm();
  const cover = await make('<body style="background:#ff0000">Decoy</body>', {
    x: bounds.x + 200,
    y: bounds.y + 100,
    width: 220,
    height: 180,
    focusable: false,
    alwaysOnTop: true,
  });
  cover.showInactive();
  await wait(650);
  const foreground = async () => {
    if (!active()) return null;
    const f = await keys.focus();
    if (!active() || !f?.frame) return null;
    return {
      id,
      token: f.window,
      frame: f.frame,
      display: screen.getDisplayMatching(bounds),
    };
  };
  const scope = new WindowOnly(
    () => true,
    foreground,
    () =>
      desktopCapturer.getSources({
        types: ["window"],
        thumbnailSize: { width: 0, height: 0 },
        fetchWindowIcons: false,
      }),
  );
  assert(active(), "Fixture lost focus");
  const start = await foreground();
  assert(start, "No Windows focus data");
  await scope.select(start.token);
  assert(cover.isVisible());
  session.defaultSession.setDisplayMediaRequestHandler((req, cb) => {
    if (req.frame !== w.webContents.mainFrame) return cb(null);
    scope.source().then(
      (video) => cb({ video }),
      () => cb(null),
    );
  });
  const js = (s) => w.webContents.executeJavaScript(s, true);
  const pixels = await scope.read(() =>
    js(`(async()=>{
    const stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});
    try {
      const v=document.createElement('video');v.srcObject=stream;await v.play();
      await new Promise(r=>v.requestVideoFrameCallback(r));
      const c=document.createElement('canvas');c.width=64;c.height=40;
      const ctx=c.getContext('2d');ctx.drawImage(v,0,0,64,40);
      const p=ctx.getImageData(0,0,64,40).data;
      let red=0,green=0;
      for(let i=0;i<p.length;i+=4){if(p[i]>180&&p[i+1]<60)red++;if(p[i+1]>150&&p[i]<60)green++}
      return {red,green,width:v.videoWidth,height:v.videoHeight}
    }finally{stream.getTracks().forEach(t=>t.stop())}
  })()`),
  );
  console.log(JSON.stringify(pixels));
  assert(pixels.green > 2000 && pixels.red === 0);
  await scope.verify();
  const view = await adapter.snapshot({ named: true });
  assert(await scope.snapshot(view));
  const control = view.controls.find(
    (c) => c.name === "Next" && c.role === "button",
  );
  assert(control, "Next not found");
  const pressed = await adapter.press({
    window: view.window,
    control,
    check: async () => {
      await scope.verify();
      return active();
    },
  });
  assert.equal(pressed, true);
  await wait(350);
  await scope.verify();
  const after = await adapter.snapshot({ named: true });
  assert(await scope.snapshot(after));
  assert(after.controls.some((c) => c.name === "Done"));
  child.send("resize");
  await wait(250);
  await assert.rejects(scope.verify());
  console.log(
    "PASS: scoped stream, decoy, UI Automation button invocation, resize rejection",
  );
}
function finish(code) {
  if (child?.connected) child.send("exit");
  keys.dispose();
  adapter.close();
  app.exit(code);
}
setTimeout(() => finish(2), 20000);
app
  .whenReady()
  .then(check)
  .then(
    () => finish(0),
    (e) => {
      console.error(e);
      finish(1);
    },
  );
