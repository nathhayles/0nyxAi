// A save asked for while another is being sent must not be dropped.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createSaveQueue } from "../src/utils/saveQueue.js";

function harness() {
  const sent = [], release = [];
  let text = "";
  const save = createSaveQueue(async () => { sent.push(text); await new Promise((r) => release.push(r)); });
  return { sent, save, type: (t) => { text = t; }, finish: async () => { release.shift()(); await new Promise((r) => setImmediate(r)); } };
}

test("edits made during a save are sent afterwards, once, with the newest content", async () => {
  const h = harness();
  h.type("first"); const a = h.save();
  h.type("second"); const b = h.save();
  h.type("third"); h.save();
  assert.deepEqual(h.sent, ["first"]);
  await h.finish();
  assert.deepEqual(h.sent, ["first", "third"]);
  let done = false; b.then(() => { done = true; });
  await new Promise((r) => setImmediate(r));
  assert.equal(done, false, "waiting callers wait for the newest save");
  await h.finish(); await a; await b;
});

test("after a failed save the next one still runs", async () => {
  let calls = 0;
  const save = createSaveQueue(async () => { calls++; if (calls === 1) throw new Error("offline"); });
  await assert.rejects(save());
  await save();
  assert.equal(calls, 2);
});

test("the editor saves through the queue", () => {
  const editor = fs.readFileSync(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
  assert.match(editor, /createSaveQueue\(\(\) => persistRef\.current\(\)\)/);
  assert.doesNotMatch(editor, /saveInFlightRef/);
});
