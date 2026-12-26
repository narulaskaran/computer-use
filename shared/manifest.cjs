// Only the staged package metadata differs. Both builds ship the same app/.
module.exports = function manifest(platform) {
  const pkg = structuredClone(require("../package.json"));
  pkg.name = "computer-use-preview";
  if (platform === "darwin") {
    // Keep the installed app's identity and permissions.
    pkg.build.appId = "app.opensky.desktop.dev";
    pkg.build.extraResources = [{ from: "LICENSE", to: "OPENSKY-LICENSE.txt" }];
  } else if (platform === "win32") {
    pkg.productName = "Computer Use Preview";
    delete pkg.build;
  } else throw Error("Unsupported desktop platform");
  return pkg;
};
