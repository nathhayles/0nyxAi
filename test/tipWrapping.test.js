import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { tipWrapping } from "../src/utils/tipLogic.js";
import { TIPS, tipText } from "../src/data/tooltips.js";

// Some browsers (Firefox, Safari) don't deliver pointer events to a disabled
// <button>, so a tip on a disabled button never shows. Fix: the tip moves to a
// wrapping <span> and the disabled button ignores the pointer, so the span gets the events.

test("tipWrapping: a control with no tip is never wrapped (disabled or not)", () => {
  for (const disabled of [false, true, undefined]) {
    assert.deepEqual(tipWrapping({ tip: undefined, disabled }), { wrap: false, wrapperTip: undefined, buttonTip: undefined, buttonPointerEvents: undefined });
  }
});

test("tipWrapping: an enabled button keeps the tip on the button itself", () => {
  assert.deepEqual(tipWrapping({ tip: "editor.split", disabled: false }), { wrap: false, wrapperTip: undefined, buttonTip: "editor.split", buttonPointerEvents: undefined });
  assert.equal(tipWrapping({ tip: "editor.split" }).wrap, false);
});

test("tipWrapping: a disabled button with a tip is wrapped; the span carries the tip, the button ignores the pointer", () => {
  assert.deepEqual(tipWrapping({ tip: "editor.split", disabled: true }), { wrap: true, wrapperTip: "editor.split", buttonTip: undefined, buttonPointerEvents: "none" });
});

test("tipWrapping: the tip is on exactly one element, never both", () => {
  for (const disabled of [false, true]) {
    const w = tipWrapping({ tip: "editor.delete", disabled });
    assert.equal([w.wrapperTip, w.buttonTip].filter(Boolean).length, 1, `disabled=${disabled}`);
  }
});

const seq = fs.readFileSync(new URL("../src/components/SequencerPanel.jsx", import.meta.url), "utf8");
const tlBtn = seq.slice(seq.indexOf("function TlBtn("), seq.indexOf("function Div()"));

test("TlBtn uses tipWrapping, keeps the title as the button's aria-label, and wraps in an inline-flex span", () => {
  assert.match(seq, /import \{[^}]*tipWrapping[^}]*\} from "\.\.\/utils\/tipLogic\.js"/);
  assert.match(tlBtn, /tipWrapping\(\{ tip, disabled \}\)/);
  assert.match(tlBtn, /aria-label=\{tip \? title : undefined\}/);
  assert.match(tlBtn, /<span data-tip=\{w\.wrapperTip\}[^>]*display: "inline-flex"/);
  assert.match(tlBtn, /pointerEvents: w\.buttonPointerEvents/);
});

test("Redo is tipped like Undo: aria-label plus data-tip, and its copy exists and mentions the shortcut", () => {
  const redo = seq.split("\n").find((l) => l.includes("onClick={onRedo}"));
  assert.ok(redo, "redo button found");
  assert.match(redo, /aria-label="Redo"/);
  assert.match(redo, /data-tip="editor\.redo"/);
  assert.doesNotMatch(redo, /\btitle=/);
  assert.ok(TIPS["editor.redo"], "editor.redo has copy");
  assert.match(tipText("editor.redo"), /Shift/);
});
