const { app, BrowserWindow } = require("electron");
const path = require("node:path");
app.setPath(
  "userData",
  require("node:fs").mkdtempSync(path.join(app.getPath("temp"), "cu-sample-")),
);
app.commandLine.appendSwitch("force-renderer-accessibility");
let w;
app.whenReady().then(async () => {
  w = new BrowserWindow({
    width: 640,
    height: 400,
    frame: false,
    show: false,
    webPreferences: { sandbox: true },
  });
  await w.loadURL(
    "data:text/html;charset=utf-8," +
      encodeURIComponent(
        `<title>Computer Use test</title><body style="background:#00cc00"><button style="width:120px;height:50px" onclick="this.textContent='Done'">Next</button>`,
      ),
  );
  w.show();
  w.focus();
  process.send({
    id: w.getNativeWindowHandle().readUInt32LE().toString(),
    bounds: w.getBounds(),
  });
  process.on("message", (msg) => {
    if (msg === "handoff" && w.isFocused()) {
      const ok = require("../.deps/opensky/node_modules/koffi")
        .load("user32.dll")
        .func("int AllowSetForegroundWindow(uint32_t)")(process.ppid);
      process.send({ ok });
    }
    if (msg === "resize") w.setSize(600, 400);
    if (msg === "exit") app.quit();
  });
});
setTimeout(() => app.exit(2), 45000);
