const { execFileSync: run } = require("node:child_process");
// macOS ties an ad-hoc app's permissions to its exact build. A certificate gives
// every rebuild the same designated requirement, so granted access survives.
exports.pick = (listing) =>
  listing.match(/^\s*\d+\) ([0-9A-F]{40}) "Apple Development: /m)?.[1];
exports.identity = () => {
  const id =
    process.env.MAC_SIGN_IDENTITY ||
    exports.pick(
      run("security", ["find-identity", "-v", "-p", "codesigning"], {
        encoding: "utf8",
      }),
    );
  if (!id)
    throw Error(
      "No Apple Development certificate. Set MAC_SIGN_IDENTITY to a certificate, or to - for an ad-hoc build that loses permissions on every rebuild.",
    );
  return id;
};
exports.requirement = (bundle) =>
  run("codesign", ["-d", "-r-", bundle], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  })
    .split("designated => ")[1]
    .trim();
