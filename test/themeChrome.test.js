import { test } from "node:test";
import assert from "node:assert/strict";
import { chromeFor, applyThemeChrome } from "../src/utils/themeChrome.js";

test("dark theme gets a dark bar with light icons, light theme the opposite", () => {
  assert.deepEqual(chromeFor("onyx"), { color: "#06080d", lightIcons: true });
  assert.deepEqual(chromeFor("opal"), { color: "#f7f7fb", lightIcons: false });
  assert.deepEqual(chromeFor("nonsense"), chromeFor("onyx"));
});

test("applyThemeChrome sets theme-color and drives the native status bar", () => {
  const meta = { v: "", setAttribute(_, v) { this.v = v; } };
  const doc = { querySelector: () => meta };
  const calls = [];
  const bar = { setStyle: (s) => calls.push(["style", s]), setBackgroundColor: (c) => calls.push(["bg", c]) };
  applyThemeChrome("opal", { doc, statusBar: bar });
  assert.equal(meta.v, "#f7f7fb");
  assert.deepEqual(calls, [["style", "LIGHT"], ["bg", "#f7f7fb"]]);
  applyThemeChrome("onyx", { doc, statusBar: bar });
  assert.equal(meta.v, "#06080d");
  assert.deepEqual(calls.slice(2), [["style", "DARK"], ["bg", "#06080d"]]);
});
