import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHistory, newGestureId, createGestureTracker } from "../src/utils/historyStack.js";

const snap = (label) => () => ({ label });

describe("one gesture = one undo step", () => {
  test("300 mouse-move events of ONE drag record exactly one step, and the snapshot is only taken once", () => {
    const h = createHistory();
    const g = newGestureId();
    let taken = 0;
    for (let i = 0; i < 300; i++) h.record(() => { taken++; return { x: i }; }, g);
    assert.equal(h.size, 1);
    assert.equal(taken, 1, "a deep copy of the whole timeline per mouse-move is what made dragging slow");
    assert.deepEqual(h.undo({ x: 299 }), { x: 0 }, "undo goes back to the state BEFORE the drag");
  });
  test("two gestures are two steps", () => {
    const h = createHistory();
    const a = newGestureId(), b = newGestureId();
    for (let i = 0; i < 5; i++) h.record(snap("a" + i), a);
    for (let i = 0; i < 5; i++) h.record(snap("b" + i), b);
    assert.equal(h.size, 2);
    assert.deepEqual(h.undo({}), { label: "b0" });
    assert.deepEqual(h.undo({}), { label: "a0" });
  });
  test("events with no gesture are one step each, as before", () => {
    const h = createHistory();
    for (let i = 0; i < 4; i++) h.record(snap("s" + i));
    assert.equal(h.size, 4);
  });
  test("an ordinary edit in between ends the gesture: the same id again is a new step", () => {
    const h = createHistory();
    const g = newGestureId();
    h.record(snap("g1"), g); h.record(snap("edit")); h.record(snap("g2"), g);
    assert.equal(h.size, 3);
  });
  test("undo ends the gesture too: a late event of an undone gesture starts a new step", () => {
    const h = createHistory();
    const g = newGestureId();
    h.record(snap("g1"), g);
    h.undo({});
    h.record(snap("late"), g);
    assert.equal(h.size, 1);
    assert.deepEqual(h.undo({}), { label: "late" });
  });
  test("ids are unique", () => { assert.notEqual(newGestureId(), newGestureId()); });
});

describe("undo / redo / limit", () => {
  test("redo restores what undo left, and a new step clears redo", () => {
    const h = createHistory();
    h.record(snap("s0"));
    const prev = h.undo({ label: "now" });
    assert.deepEqual(prev, { label: "s0" });
    assert.deepEqual(h.redo({ label: "s0" }), { label: "now" });
    h.undo({ label: "now" });
    h.record(snap("new"));
    assert.equal(h.redo({}), null);
  });
  test("nothing to undo or redo gives null", () => { const h = createHistory(); assert.equal(h.undo({}), null); assert.equal(h.redo({}), null); });
  test("only the last 50 steps are kept", () => {
    const h = createHistory({ limit: 50 });
    for (let i = 0; i < 80; i++) h.record(snap("s" + i));
    assert.equal(h.size, 50);
    assert.deepEqual(h.undo({}), { label: "s79" });
  });
  test("a long drag no longer pushes real history out of the 50", () => {
    const h = createHistory({ limit: 50 });
    for (let i = 0; i < 10; i++) h.record(snap("edit" + i));
    const g = newGestureId();
    for (let i = 0; i < 500; i++) h.record(snap("drag"), g);
    assert.equal(h.size, 11);
  });
});

describe("range inputs and other gestures", () => {
  test("a tracker gives the same id from pointer-down to pointer-up, then none; keyboard changes have none", () => {
    const t = createGestureTracker();
    assert.equal(t.id(), undefined);
    t.begin();
    const a = t.id();
    assert.ok(a); assert.equal(t.id(), a);
    t.end();
    assert.equal(t.id(), undefined);
    t.begin(); assert.notEqual(t.id(), a);
  });
});

describe("wiring", () => {
  const read = (p) => readFile(new URL(p, import.meta.url), "utf8");
  test("every drag, trim, volume-point and slider dispatch in the sequencer carries its gesture id", async () => {
    const src = await read("../src/components/SequencerPanel.jsx");
    for (const type of ["MOVE_CLIP", "TRIM_CLIP", "SET_VOLUME_POINTS", "VOLUME_CLIP"]) {
      const calls = src.match(new RegExp(`dispatch\\(\\{ type: "${type}"[^\\n]*`, "g")) || [];
      assert.ok(calls.length > 0, `no ${type} dispatch found`);
      for (const c of calls) assert.match(c, /gesture/, `${type} dispatch without a gesture id: ${c}`);
    }
  });
  test("the editor records history through the gesture-aware history, and undo/redo use it", async () => {
    const src = await read("../src/pages/EditorV2.jsx");
    assert.match(src, /createHistory\(/);
    assert.match(src, /action\.gesture/);
    assert.doesNotMatch(src, /historyRef\.current\.past\.push/);
  });
  test("the Broll and Text sliders group a drag into one step", async () => {
    for (const f of ["../src/components/BrollPanel.jsx", "../src/components/TextPanel.jsx"]) {
      const src = await read(f);
      assert.match(src, /createGestureTracker|useGesture/, f);
    }
  });
});
