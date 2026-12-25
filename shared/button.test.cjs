const test = require("node:test");
const assert = require("node:assert/strict");
const { buttonRequest, resolveButton } = require("./button.cjs");
const { hit } = require("../.deps/opensky/app/controls/map");
const { numberCommand } = require("../.deps/opensky/app/controls/numbers");
const next = {
  name: "Next",
  role: "button",
  left: 10,
  top: 10,
  w: 80,
  h: 40,
  x: 50,
  y: 30,
};
const reset = { ...next, name: "Reset", left: 110, x: 150 };
function choose(input, items, active = false) {
  const request = buttonRequest(input, numberCommand(input, active, "en"));
  return request && resolveButton(items, request, hit);
}
test("direct button requests use a unique exact label", () => {
  for (const text of [
    "Click Next",
    "click next.",
    "Please click the Next button!",
  ]) {
    assert.equal(choose(text, [next, reset]), next);
    assert.equal(choose(text, [next, reset], true), next);
  }
  assert.equal(choose("click nex", [next]), null);
});
test("generic command requires exactly one button", () => {
  assert.equal(choose("click the button", [reset]), reset);
  assert.equal(choose("click the button", [next, reset]), null);
  assert.equal(choose("click the button", []), null);
});
test("duplicate labels, wrong roles and overlapping controls are rejected", () => {
  const link = { ...next, role: "link" };
  for (const items of [
    [next, { ...reset, name: "Next" }],
    [link],
    [next, link],
  ]) {
    assert.equal(choose("Click Next", items), null);
  }
});
test("numbered clicks retain the numbered command path", () => {
  for (const text of [
    "click 1",
    "click number 1",
    "click one",
    "click 99",
    "show numbers",
    "What does the button say?",
  ]) {
    assert.equal(buttonRequest(text, numberCommand(text, true, "en")), null);
  }
});
