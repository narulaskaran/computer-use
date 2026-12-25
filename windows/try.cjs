const { spawn } = require("node:child_process");
const path = require("node:path");
const root = path.resolve(__dirname, "../.deps");
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const launch = (file, args) => {
  const child = spawn(file, args, { env, detached: true, stdio: "ignore" });
  child.unref();
};
launch(path.join(root, "ComputerUse-win/ComputerUse.exe"), []);
setTimeout(
  () =>
    launch(path.join(root, "opensky/node_modules/electron/dist/electron.exe"), [
      path.join(__dirname, "practice.cjs"),
    ]),
  1500,
);
