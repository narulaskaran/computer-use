const { test } = require("node:test");
const assert = require("node:assert/strict");
const { repository, selectRepository } = require("../app/gmail.cjs");

test("local selection only handles complete, unscoped repository requests", () => {
  const text = "Select all of the owner/example-repo GitHub emails";
  assert.equal(repository(text), "owner/example-repo");
  assert.equal(
    repository("please select all A/B GitHub notifications."),
    "A/B",
  );
  for (const other of [
    text + " then delete them",
    text + " on this page",
    text + " from yesterday",
    text.replace("all", "all unread"),
    text.replace("owner/", ""),
    text.replace("owner/", "owner/foo/"),
    text.replace("owner/", "owner/:"),
    "Delete all owner/example-repo GitHub emails",
  ])
    assert.equal(repository(other), undefined);
});
test("a missing native helper leaves selection to the existing desktop route", async () => {
  assert.equal(
    await selectRepository(
      "missing-opensky-gmail-helper",
      "a/b",
      10,
      new AbortController().signal,
    ),
    false,
  );
});
