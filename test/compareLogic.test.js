import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_COMPARE_MODELS, toggleSelection, initialSelection, compareModelsFrom, fetchCompareQuote,
  runCompare, runOneModel, settledSummary, buildReelFromClip,
  quoteMatches, createQuoteGate, runQuoteRequest,
} from "../src/utils/compareLogic.js";
import fs from "node:fs";

const json = (status, body) => ({ ok: status < 400, status, json: async () => body });
const noSleep = async () => {};
let t = 0; const tick = () => (t += 1000);

// A fake server: per-model script of what submit and status return.
function fakeServer(script) {
  const calls = [];
  const jobs = {};
  const fetchFn = async (url, init) => {
    calls.push(url);
    if (url === "/api/kling/generate") {
      const body = JSON.parse(init.body);
      const s = script[body.model];
      if (s.submit) return json(s.submit.status, s.submit.body);
      jobs[`job-${body.model}`] = s;
      return json(200, { jobId: `job-${body.model}` });
    }
    const id = url.split("/").pop();
    return json(200, jobs[id].poll);
  };
  return { fetchFn, calls };
}
const opts = (fetchFn, extra = {}) => ({ prompt: "a fox", fetchFn, getHeaders: async () => ({ Authorization: "x" }), sleep: noSleep, now: tick, ...extra });

test("nothing is pre-selected, and the cap is 3", () => {
  assert.deepEqual(initialSelection(), []);
  let s = [];
  for (const id of ["a", "b", "c", "d"]) s = toggleSelection(s, id);
  assert.deepEqual(s, ["a", "b", "c"]);
  assert.equal(MAX_COMPARE_MODELS, 3);
  assert.deepEqual(toggleSelection(s, "b"), ["a", "c"]);       // can deselect
  assert.deepEqual(toggleSelection(["a", "c"], "d"), ["a", "c", "d"]);
});

test("start+end-only models are left out of the list; no price is invented there", () => {
  const out = compareModelsFrom([{ id: "x", label: "X", requiresStartAndEnd: true, credits: 9 }, { id: "y", label: "Y", premium: true, credits: 7 }]);
  assert.deepEqual(out, [{ id: "y", label: "Y", premium: true }]);
});

test("the quote is the server's number per model, summed; sent with the same prompt, 5s, 9:16", async () => {
  let sent;
  const f = async (url, init) => { sent = { url, body: JSON.parse(init.body) }; return json(200, { scenes: [{ total: 20 }, { total: 33 }], total: 53 }); };
  const q = await fetchCompareQuote(f, {}, "a fox", ["m1", "m2"]);
  assert.deepEqual(q, { perModel: { m1: 20, m2: 33 }, total: 53, snapshot: { prompt: "a fox", selected: ["m1", "m2"] } });
  assert.equal(sent.url, "/api/kling/estimate-scenes");
  assert.deepEqual(sent.body.scenes, [{ text: "a fox", model: "m1", duration: 5 }, { text: "a fox", model: "m2", duration: 5 }]);
  assert.equal(sent.body.aspect_ratio, "9:16");
});

test("a failed or malformed quote gives an error, never a made-up price", async () => {
  assert.match((await fetchCompareQuote(async () => json(500, { error: "Estimate failed" }), {}, "p", ["m1"])).error, /Estimate failed/);
  assert.equal((await fetchCompareQuote(async () => json(200, { scenes: [{}] }), {}, "p", ["m1"])).error, "Could not work out the price");
  assert.equal((await fetchCompareQuote(async () => { throw new Error("offline"); }, {}, "p", ["m1"])).error, "Could not work out the price");
});

test("one model failing (job fails) while the other two succeed: the others still complete, the failure is marked refunded", async () => {
  const { fetchFn } = fakeServer({
    a: { poll: { status: "completed", videoUrl: "a.mp4", thumbnailUrl: "a.jpg" } },
    b: { poll: { status: "failed", error: "Provider rejected the prompt" } },
    c: { poll: { status: "completed", videoUrl: "c.mp4" } },
  });
  const updates = [];
  const results = await runCompare(["a", "b", "c"], opts(fetchFn, { onUpdate: (id, r) => updates.push([id, r.status]) }));
  assert.equal(results.a.status, "completed");
  assert.equal(results.a.videoUrl, "a.mp4");
  assert.equal(results.c.status, "completed");
  assert.equal(results.b.status, "failed");
  assert.equal(results.b.refunded, true);
  assert.match(results.b.error, /rejected/);
  assert.ok(updates.some(([id, s]) => id === "a" && s === "completed"));
  const quote = { perModel: { a: 20, b: 30, c: 25 }, total: 75 };
  const sum = settledSummary(results, quote);
  assert.deepEqual(sum.kept, ["a", "c"]);
  assert.deepEqual(sum.refunded, ["b"]);
  assert.equal(sum.keptCredits, 45);                       // b's 30 is not kept
});

test("one model refused at submit (402) while the others succeed: nothing for that model, others unaffected", async () => {
  const { fetchFn } = fakeServer({
    a: { submit: { status: 402, body: { error: "Insufficient credits", code: "INSUFFICIENT_CREDITS" } } },
    b: { poll: { status: "completed", videoUrl: "b.mp4" } },
  });
  const results = await runCompare(["a", "b"], opts(fetchFn));
  assert.equal(results.a.status, "failed");
  assert.match(results.a.error, /Insufficient credits/);
  assert.equal(results.a.refunded, undefined);              // never charged, so nothing to refund
  assert.equal(results.b.status, "completed");
  assert.deepEqual(settledSummary(results, { perModel: { a: 10, b: 12 }, total: 22 }).kept, ["b"]);
});

test("a network error on one model's submit does not stop the others", async () => {
  const good = fakeServer({ b: { poll: { status: "completed", videoUrl: "b.mp4" } } }).fetchFn;
  const f = async (url, init) => {
    if (url === "/api/kling/generate" && JSON.parse(init.body).model === "a") throw new Error("offline");
    return good(url, init);
  };
  const results = await runCompare(["a", "b"], opts(f));
  assert.equal(results.a.status, "failed");
  assert.equal(results.b.status, "completed");
});

test("a transient poll error is retried; a job still running at the deadline ends as timeout, not failed or refunded", async () => {
  let n = 0;
  const f = async (url) => {
    if (url === "/api/kling/generate") return json(200, { jobId: "j" });
    n += 1;
    if (n === 1) throw new Error("blip");
    return json(200, { status: "pending" });
  };
  let clock = 0;
  const r = await runOneModel("m", opts(f, { now: () => (clock += 400_000), deadlineMs: 1_000_000 }));
  assert.equal(r.status, "timeout");
  assert.equal(r.refunded, undefined);
  assert.match(r.error, /refunds/);
});

test("use this clip: a one-scene reel in the video-to-reel shape, with the clip as media", () => {
  const reel = buildReelFromClip({ videoUrl: "https://r2/x.mp4", thumbnailUrl: "https://r2/x.jpg", modelLabel: "Wan 2.5", prompt: "a fox", now: () => 123 });
  assert.equal(reel.scenes.length, 1);
  assert.equal(reel.scenes[0].mediaUrl, "https://r2/x.mp4");
  assert.equal(reel.scenes[0].url, "https://r2/x.mp4");
  assert.equal(reel.scenes[0].mediaType, "video");
  assert.equal(reel.scenes[0].duration, 5);
  assert.equal(reel.scenes[0].narration, "");
  assert.equal(reel.ratio, "9:16");
  assert.equal(reel.title, "Wan 2.5 clip");
});

// ── a price must describe exactly what is on screen ──────────────────────────
const goodQuote = () => ({ perModel: { m1: 20, m2: 33 }, total: 53, snapshot: { prompt: "a fox", selected: ["m1", "m2"] } });

test("the quote carries a snapshot of the prompt (trimmed) and the models it was priced for, as a copy", async () => {
  const f = async () => json(200, { scenes: [{ total: 1 }, { total: 2 }] });
  const ids = ["m1", "m2"];
  const q = await fetchCompareQuote(f, {}, "  a fox  ", ids);
  assert.deepEqual(q.snapshot, { prompt: "a fox", selected: ["m1", "m2"] });
  ids.push("m3");
  assert.deepEqual(q.snapshot.selected, ["m1", "m2"], "later edits to the selection do not change the snapshot");
});

test("quoteMatches: a fresh quote matches; model order and prompt whitespace do not matter", () => {
  assert.equal(quoteMatches(goodQuote(), "a fox", ["m1", "m2"]), true);
  assert.equal(quoteMatches(goodQuote(), "a fox", ["m2", "m1"]), true);
  assert.equal(quoteMatches(goodQuote(), "  a fox \n", ["m1", "m2"]), true);
});

test("quoteMatches: a changed prompt no longer matches", () => {
  assert.equal(quoteMatches(goodQuote(), "a fox runs", ["m1", "m2"]), false);
  assert.equal(quoteMatches(goodQuote(), "A fox", ["m1", "m2"]), false);
  assert.equal(quoteMatches(goodQuote(), "", ["m1", "m2"]), false);
  assert.equal(quoteMatches(goodQuote(), undefined, ["m1", "m2"]), false);
});

test("quoteMatches: an added model, a removed model, or a swapped model no longer matches", () => {
  assert.equal(quoteMatches(goodQuote(), "a fox", ["m1", "m2", "m3"]), false, "added");
  assert.equal(quoteMatches(goodQuote(), "a fox", ["m1"]), false, "removed");
  assert.equal(quoteMatches(goodQuote(), "a fox", ["m1", "m3"]), false, "swapped");
  assert.equal(quoteMatches(goodQuote(), "a fox", []), false, "all removed");
  assert.equal(quoteMatches(goodQuote(), "a fox", ["m1", "m1"]), false, "a repeated id is not the same selection");
});

test("quoteMatches: a missing, NaN, infinite, negative or non-number price for any selected model fails", () => {
  for (const bad of [undefined, null, NaN, Infinity, -1, "20", {}]) {
    const q = goodQuote(); q.perModel.m1 = bad; q.total = 53;
    assert.equal(quoteMatches(q, "a fox", ["m1", "m2"]), false, `m1 = ${String(bad)}`);
  }
  const missing = goodQuote(); delete missing.perModel.m2; missing.total = 20;
  assert.equal(quoteMatches(missing, "a fox", ["m1", "m2"]), false, "no entry for m2");
});

test("quoteMatches: a total that is not the sum of the per-model prices, or prices for extra models, fails", () => {
  const wrongTotal = goodQuote(); wrongTotal.total = 54;
  assert.equal(quoteMatches(wrongTotal, "a fox", ["m1", "m2"]), false);
  const nanTotal = goodQuote(); nanTotal.total = NaN;
  assert.equal(quoteMatches(nanTotal, "a fox", ["m1", "m2"]), false);
  const extra = goodQuote(); extra.perModel.m9 = 5; extra.total = 58;
  assert.equal(quoteMatches(extra, "a fox", ["m1", "m2"]), false);
});

test("quoteMatches: anything that is not a finished quote never matches", () => {
  for (const q of [null, undefined, {}, { loading: true }, { error: "Could not work out the price" }, { perModel: { m1: 1 }, total: 1 }, "x", 5]) {
    assert.equal(quoteMatches(q, "a fox", ["m1"]), false, JSON.stringify(q));
  }
});

test("the gate: a newer request, or an invalidation, makes an older request stale", () => {
  const g = createQuoteGate();
  const a = g.begin();
  assert.equal(g.isCurrent(a), true);
  const b = g.begin();
  assert.equal(g.isCurrent(a), false);
  assert.equal(g.isCurrent(b), true);
  g.invalidate();
  assert.equal(g.isCurrent(b), false);
});

function deferred() { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; }
const slowQuoteFetch = (d) => async () => { await d.promise; return json(200, { scenes: [{ total: 20 }, { total: 33 }] }); };

test("a late response is ignored when the prompt changed while it was in flight (the gate was invalidated)", async () => {
  const gate = createQuoteGate(); const d = deferred();
  let current = { prompt: "a fox", selected: ["m1", "m2"] };
  const pending = runQuoteRequest({ gate, fetchFn: slowQuoteFetch(d), headers: {}, prompt: "a fox", selected: ["m1", "m2"], getCurrent: () => current });
  current = { prompt: "a wolf", selected: ["m1", "m2"] }; gate.invalidate();   // what the page does when the prompt changes
  d.resolve();
  assert.deepEqual(await pending, { applied: false, quote: null });
});

test("a late response is ignored when a model was added or removed in flight, even if the gate was not invalidated yet", async () => {
  for (const changed of [["m1", "m2", "m3"], ["m1"], ["m1", "m3"]]) {
    const gate = createQuoteGate(); const d = deferred();
    let current = { prompt: "a fox", selected: ["m1", "m2"] };
    const pending = runQuoteRequest({ gate, fetchFn: slowQuoteFetch(d), headers: {}, prompt: "a fox", selected: ["m1", "m2"], getCurrent: () => current });
    current = { prompt: "a fox", selected: changed };                             // the page's effect has not run yet: only the live values differ
    d.resolve();
    assert.deepEqual(await pending, { applied: false, quote: null }, changed.join());
  }
});

test("an older request that finishes after a newer one never overwrites it", async () => {
  const gate = createQuoteGate(); const slow = deferred(); const fast = deferred();
  const cur = () => ({ prompt: "a fox", selected: ["m1", "m2"] });
  const first = runQuoteRequest({ gate, fetchFn: slowQuoteFetch(slow), headers: {}, prompt: "a fox", selected: ["m1", "m2"], getCurrent: cur });
  const second = runQuoteRequest({ gate, fetchFn: slowQuoteFetch(fast), headers: {}, prompt: "a fox", selected: ["m1", "m2"], getCurrent: cur });
  fast.resolve(); const r2 = await second;
  slow.resolve(); const r1 = await first;
  assert.equal(r2.applied, true);
  assert.equal(r1.applied, false);
});

test("an unchanged request is applied, and a current failure is applied as an error (never a made-up price)", async () => {
  const gate = createQuoteGate(); const d = deferred();
  const pending = runQuoteRequest({ gate, fetchFn: slowQuoteFetch(d), headers: {}, prompt: " a fox ", selected: ["m1", "m2"], getCurrent: () => ({ prompt: "a fox", selected: ["m2", "m1"] }) });
  d.resolve();
  const r = await pending;
  assert.equal(r.applied, true);
  assert.equal(quoteMatches(r.quote, "a fox", ["m1", "m2"]), true);
  const failed = await runQuoteRequest({ gate: createQuoteGate(), fetchFn: async () => json(500, { error: "Estimate failed" }), headers: {}, prompt: "a fox", selected: ["m1"], getCurrent: () => ({ prompt: "a fox", selected: ["m1"] }) });
  assert.equal(failed.applied, true);
  assert.match(failed.quote.error, /Estimate failed/);
});

// ── the page is wired to it ───────────────────────────────────────────────────
const page = fs.readFileSync(new URL("../src/pages/ComparePage.jsx", import.meta.url), "utf8");

test("ComparePage: the quote request goes through the gate, and a change to the prompt or models invalidates it", () => {
  assert.match(page, /createQuoteGate/);
  assert.match(page, /runQuoteRequest\(/);
  assert.match(page, /useEffect\(\(\) => \{\s*gateRef\.current\.invalidate\(\);\s*setQuote\(null\);\s*\}, \[prompt, selected\]\)/);
});

test("ComparePage: the confirm box and handleConfirm only proceed for a quote that matches the current prompt and models", () => {
  assert.match(page, /const quoteOk = quoteMatches\(quote, prompt, selected\)/);
  assert.match(page, /\{quoteOk && \(/);
  const confirm = page.slice(page.indexOf("async function handleConfirm"), page.indexOf("async function useClip"));
  assert.match(confirm, /if \(!quoteMatches\(quote, prompt, selected\)\)/);
  assert.match(confirm, /setQuote\(null\)/);
  assert.match(page, /get the price again/i);
});

test("ComparePage: the prompt and the model checkboxes are locked while a price is loading", () => {
  assert.match(page, /const locked = running \|\| !!quote\?\.loading/);
  assert.match(page, /disabled=\{locked\}\s*\n\s*aria-label="Prompt"/);
  assert.match(page, /disabled=\{locked \|\| blocked\}/);
});

test("ComparePage: asking for a new price clears the old 'get the price again' notice", () => {
  const handle = page.slice(page.indexOf("async function handleQuote"), page.indexOf("async function handleConfirm"));
  assert.match(handle, /setClipError\(""\)/);
});
