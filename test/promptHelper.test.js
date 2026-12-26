import { test } from "node:test";
import assert from "node:assert/strict";
import { PROMPT_HELPER_GROUPS, hasPhrase, togglePhrase } from "../src/config/promptHelper.js";

const [move, shot, light] = PROMPT_HELPER_GROUPS;

test("adds, then removes, without touching the user's words", () => {
  const added = togglePhrase("A woman holds a cup", light, "lens flare");
  assert.equal(added, "A woman holds a cup, lens flare");
  assert.equal(togglePhrase(added, light, "lens flare"), "A woman holds a cup");
  assert.equal(togglePhrase("", light, "lens flare"), "lens flare");
  assert.equal(togglePhrase("lens flare", light, "lens flare"), "");
});

test("one camera move at a time; lights stack", () => {
  let t = togglePhrase("A street", move, "pan left");
  t = togglePhrase(t, shot, "low angle");
  t = togglePhrase(t, move, "tilt up");
  assert.equal(t, "A street, low angle, tilt up");
  t = togglePhrase(togglePhrase(t, light, "lens flare"), light, "neon night lighting");
  assert.ok(hasPhrase(t, "lens flare") && hasPhrase(t, "neon night lighting"));
});

test("a term inside the user's sentence is not treated as picked or removed", () => {
  const text = "A close-up of a ring, on velvet";
  assert.equal(hasPhrase(text, "close-up"), false);
  assert.equal(togglePhrase(text, shot, "wide establishing shot"), `${text}, wide establishing shot`);
});

test("no comma straight after a full stop, and the choice still toggles off", () => {
  for (const end of [".", "!", "?", "…", '."']) {
    const base = `She sits at the table${end}`;
    const added = togglePhrase(base, light, "lens flare");
    assert.equal(added, `${base} lens flare`);
    assert.ok(hasPhrase(added, "lens flare"), end);
    assert.equal(togglePhrase(added, light, "lens flare"), base);
  }
});

test("after a full stop, further choices are comma separated and removal keeps the sentence", () => {
  let t = togglePhrase("A desk.", move, "pan left");
  t = togglePhrase(t, shot, "low angle");
  assert.equal(t, "A desk. pan left, low angle");
  assert.equal(togglePhrase(t, move, "tilt up"), "A desk. low angle, tilt up");
  assert.equal(togglePhrase(t, move, "pan left"), "A desk. low angle");
  assert.equal(togglePhrase(t, shot, "low angle"), "A desk. pan left");
});
