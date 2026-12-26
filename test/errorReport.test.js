import { test } from "node:test";
import assert from "node:assert/strict";
import { scrubText, frames, pageShape, createReporter } from "../src/utils/errorReport.js";

test("removes emails, tokens and query strings", () => {
  const out = scrubText("Failed for jo@example.com at https://x.co/api/reels/8f14e45f-ceea-467f-a0e6-1b2c3d4e5f60?token=abc123 Bearer sk_live_9a8b7c6d5e4f3a2b1c0d eyJhbGci.eyJzdWIi.sig");
  for (const bad of ["jo@example.com", "token=abc123", "8f14e45f", "sk_live", "eyJhbGci", "x.co"]) assert.ok(!out.includes(bad), `${bad} left in ${out}`);
});

test("removes quoted text but keeps the property name browsers quote", () => {
  assert.equal(scrubText("Cannot read properties of undefined (reading 'map')"), "Cannot read properties of undefined (reading 'map')");
  assert.ok(!scrubText(`Unexpected token 'M', "My secret prompt" is not valid JSON`).includes("secret"));
  assert.ok(!scrubText('Bad value "a fox runs thr').includes("fox"));
  assert.equal(scrubText("can't do it"), "can't do it");
});

test("removes text the user typed, even a piece of it", () => {
  const out = scrubText("No voice for A red fox runs across the frozen lake today", ["A red fox runs across the frozen lake at dawn"]);
  assert.ok(!out.includes("red fox") && !out.includes("frozen lake"), out);
  assert.equal(scrubText("unknown brand Zebulon", ["Zebulon"]), "unknown brand …");
});

test("keeps only stack frames, as file and position", () => {
  const stack = "TypeError: my secret prompt\n    at save (https://onyx-reelz.com/assets/EditorV2-C4SOd97D.js?v=1:10:20)\n@https://onyx-reelz.com/assets/index-BJasLm3e.js:1:2";
  assert.deepEqual(frames(stack), ["save@EditorV2-C4SOd97D.js:10:20", "?@index-BJasLm3e.js:1:2"]);
});

test("page paths lose ids and queries", () => {
  assert.equal(pageShape("/preview/aGVsbG8gd29ybGQxMjM0"), "/preview/:id");
  assert.equal(pageShape("/learn/camera-glossary?x=1#y"), "/learn/camera-glossary");
});

function make(over = {}) {
  const sent = [];
  const report = createReporter({ send: (b) => sent.push(b), page: () => "/create", typed: () => [], ...over });
  return { sent, report };
}

test("sends one report per distinct error and stops after ten", () => {
  const { sent, report } = make();
  for (let i = 0; i < 100; i++) report("error", new TypeError("x is not a function"));
  assert.equal(sent.length, 1);
  for (let i = 0; i < 50; i++) report("error", new TypeError("y".repeat(i + 1) + " is not a function"));
  assert.equal(sent.length, 10);
});

test("never sends the content of a rejection that is not an Error", () => {
  const { sent, report } = make();
  report("rejection", "my secret prompt");
  assert.ok(!JSON.stringify(sent).includes("secret"));
  assert.equal(sent[0].message, "Rejected with a string, not an Error");
});

test("ignores aborts, extensions, noise and old-version errors that are reloading", () => {
  const { sent, report } = make({ reloading: () => true });
  report("rejection", Object.assign(new Error("aborted"), { name: "AbortError" }));
  report("error", new Error("Script error."));
  report("error", new Error("ResizeObserver loop limit exceeded"));
  report("error", Object.assign(new Error("boom"), { stack: "Error: boom\n at a (chrome-extension://abc/x.js:1:1)" }));
  report("rejection", new TypeError("Failed to fetch dynamically imported module: https://x/assets/a.js"));
  assert.equal(sent.length, 0);
});

test("reports a missing chunk when no reload is going to fix it", () => {
  const { sent, report } = make({ reloading: () => false });
  report("crash", new TypeError("Failed to fetch dynamically imported module: https://x/assets/a.js"));
  assert.equal(sent.length, 1);
});

test("a failing send never throws", () => {
  const { report } = make({ send: () => { throw new Error("offline"); } });
  assert.doesNotThrow(() => report("error", new Error("boom")));
});

test("real route names with numbers are kept", () => {
  assert.equal(pageShape("/editor-v2"), "/editor-v2");
  assert.equal(pageShape("/learn/seedance-2-5-prompting"), "/learn/seedance-2-5-prompting");
  assert.equal(pageShape("/preview/8f14e45f-ceea-467f-a0e6-1b2c3d4e5f60"), "/preview/:id");
});

test("removes key=value secrets that are not part of a link", () => {
  const out = scrubText("retry failed token=abc password: hunter2 api_key=Zz9");
  for (const bad of ["abc", "hunter2", "Zz9"]) assert.ok(!out.includes(bad), `${bad} left in ${out}`);
});
