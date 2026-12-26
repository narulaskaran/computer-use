const test = require("node:test");
const assert = require("node:assert/strict");
const { isBrowser, browserApp, site } = require("../app/browsers");

test("“browser” is the one in front, or else the default one", () => {
  const brave = () => "Brave Browser.app";
  const front = (id, file) => browserApp({ id, file }, brave);
  assert.equal(front("com.apple.Safari", "Safari.app"), "Safari");
  assert.equal(front("com.apple.Notes", "Notes.app"), "Brave Browser");
  assert.equal(browserApp(null, brave), "Brave Browser");
  assert.equal(
    browserApp(null, () => ""),
    "Safari",
  );
  assert.equal(
    browserApp(null, () => {
      throw Error("Unknown");
    }),
    "Safari",
  );
});

test("only real browsers count as one", () => {
  for (const id of [
    "com.brave.Browser",
    "com.brave.Browser.beta",
    "com.google.Chrome",
    "com.apple.Safari",
    "org.mozilla.firefox",
    "msedge.exe",
  ])
    assert.equal(isBrowser(id), true, id);
  for (const id of [
    "com.apple.mail",
    "com.tinyspeck.slackmacgap",
    "",
    undefined,
  ])
    assert.equal(isBrowser(id), false, id);
});

test("a whole request for one site opens it, and nothing else does", () => {
  for (const [text, url] of [
    ["Go to youtube.com.", "https://youtube.com/"],
    ["go to YouTube", "https://www.youtube.com/"],
    ["Okay, open Gmail please", "https://mail.google.com/"],
    ["Can you go to docs.python.org?", undefined],
    ["Can you go to docs.python.org", "https://docs.python.org/"],
    ["visit the-site.co.uk", "https://the-site.co.uk/"],
  ])
    assert.equal(site(text), url, text);
  for (const text of [
    "open notes.md",
    "go to the settings page",
    "don't open YouTube",
    "go to youtube.com and play a song",
    "go to http://example.com",
    "go to user@example.com",
    "go to example.com:8080",
    "go to 127.0.0.1",
    "open constructor",
    "youtube.com",
  ])
    assert.equal(site(text), undefined, text);
});
