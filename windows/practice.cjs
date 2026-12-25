const { app, BrowserWindow } = require("electron");
const path = require("node:path");
app.setPath("userData", path.resolve(__dirname, "../.deps/practice-profile"));
app.commandLine.appendSwitch("force-renderer-accessibility");
let demo;
app.whenReady().then(async () => {
  demo = new BrowserWindow({
    width: 780,
    height: 600,
    minWidth: 660,
    minHeight: 540,
    autoHideMenuBar: true,
    backgroundColor: "#f7f6f1",
    webPreferences: { sandbox: true, contextIsolation: true },
  });
  demo.removeMenu();
  await demo.loadFile(path.join(__dirname, "practice.html"));
  demo.focus();
});
app.on("window-all-closed", () => app.quit());
