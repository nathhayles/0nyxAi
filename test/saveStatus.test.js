// A failed save has to be seen: red, announced, and never cut short to make room for something else.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { isFailure } from "../src/utils/saveStatus.js";
import { NO_CREDITS_TEXT } from "../src/utils/nativeApp.js";

const read = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");

test("every failure message the editor shows counts as a failure, and ordinary progress does not", () => {
  for (const msg of ["Save failed", "Load error", "Render error", "Share failed", "✗ Render failed", "✗ Download failed", "✗ Share failed", "Not enough credits", NO_CREDITS_TEXT])
    assert.ok(isFailure(msg), msg);
  for (const msg of ["–", "Loaded", "Loaded (no scenes)", "Saved", "Saved 04:12 PM", "Rendering…", "✓ Downloading…", "Share link copied!", "Export cancelled", "Still rendering…", "", undefined])
    assert.ok(!isFailure(msg), String(msg));
  // nothing the editor sets that reads like a failure slips past
  for (const [, msg] of read("pages/EditorV2.jsx").matchAll(/setSavedMsg\("([^"]*(?:fail|error)[^"]*)"/gi)) assert.ok(isFailure(msg), msg);
});

test("a failure is marked, never shrinks or clips, and the title shrinks instead", () => {
  const page = read("pages/EditorV2.jsx"), css = read("styles/editorPolish.css");
  assert.match(page, /className=\{`onyx-saved\$\{isFailure\(saved\) \? " failed" : ""\}`\}/);
  assert.match(page, /role=\{isFailure\(saved\) \? "alert" : undefined\}/);
  const rule = /\.onyx-header > \.onyx-saved\.failed \{([^}]*)\}/.exec(css)?.[1] || "";
  assert.match(rule, /flex-shrink: 0/);
  assert.match(rule, /white-space: normal/);
  assert.doesNotMatch(rule, /overflow: hidden|ellipsis/);
  assert.ok(css.indexOf(".onyx-saved.failed") > css.indexOf(".onyx-header > .onyx-saved {") || css.indexOf(".onyx-saved.failed") > css.indexOf(".onyx-header > .onyx-title, .onyx-header > .onyx-saved"));
});
