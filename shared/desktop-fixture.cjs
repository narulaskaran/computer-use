// The VM tests append fixture setup in the same scope as the desktop handlers.
// Extract the compiled entry function without running it on the host.
const { readFileSync } = require("node:fs");
module.exports = function desktopFixture(filename) {
  const source = readFileSync(filename, "utf8");
  const body =
    /^function startDesktop\(\) \{([\s\S]+)\}\s*startDesktop\(\);\s*$/.exec(
      source,
    );
  if (!body) throw Error("Cannot find compiled desktop entry");
  return body[1];
};
