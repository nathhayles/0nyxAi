import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_COMPARE_MODELS, toggleSelection, initialSelection, compareModelsFrom, fetchCompareQuote,
  runCompare, runOneModel, settledSummary, buildReelFromClip,
  quoteMatches, createQuoteGate, runQuoteRequest, createRunGuard, summaryLines,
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
  const confirm = page.slice(page.indexOf("async function handleConfirm"), page.indexOf("async function handleUseClip"));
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

// ── batch: double-click guard, run-owned summary, honest money wording, safe polling, unmount ──
const res = (id, status, extra = {}) => ({ status, videoUrl: null, thumbnailUrl: null, error: null, jobId: `job-${id}`, ...extra });

test("createRunGuard: a second start while one run is active is refused, and it can start again after end()", () => {
  const g = createRunGuard();
  assert.equal(g.tryStart(), true);
  assert.equal(g.tryStart(), false);       // a double-click in the same tick
  assert.equal(g.tryStart(), false);
  g.end();
  assert.equal(g.tryStart(), true);
});

test("a double-click starts exactly one run (guard + runCompare): each model is submitted once", async () => {
  const { fetchFn, calls } = fakeServer({ a: { poll: { status: "completed", videoUrl: "a.mp4" } }, b: { poll: { status: "completed", videoUrl: "b.mp4" } } });
  const g = createRunGuard();
  const click = async () => { if (!g.tryStart()) return null; try { return await runCompare(["a", "b"], opts(fetchFn)); } finally { g.end(); } };
  const [r1, r2] = await Promise.all([click(), click()]);
  assert.ok((r1 === null) !== (r2 === null));
  assert.equal(calls.filter((u) => u === "/api/kling/generate").length, 2);
});

test("settledSummary: the count comes from the ids the run started, not from anything on screen", () => {
  const results = { a: res("a", "completed"), b: res("b", "failed", { refunded: true }) };
  const s = settledSummary(results, { perModel: { a: 10, b: 12, c: 99 }, total: 121 }, ["a", "b"]);
  assert.equal(s.total, 2);
  assert.deepEqual(s.ids, ["a", "b"]);
  assert.deepEqual(s.kept, ["a"]);
  assert.equal(s.keptCredits, 10);
  // with no explicit ids it falls back to what the run returned
  assert.equal(settledSummary(results, null).total, 2);
});

test("settledSummary: a timeout is pending; a failure WITHOUT refunded is uncertain; refunded stays refunded", () => {
  const results = {
    a: res("a", "completed"),
    b: res("b", "timeout"),
    c: res("c", "failed"),                       // no refunded flag
    d: res("d", "failed", { refunded: true }),
  };
  const s = settledSummary(results, null, ["a", "b", "c", "d"]);
  assert.deepEqual(s.pending, ["b"]);
  assert.deepEqual(s.uncertain, ["c"]);
  assert.deepEqual(s.refunded, ["d"]);
  assert.deepEqual(s.kept, ["a"]);
  assert.equal(s.total, 4);
});

test("summaryLines: says 'still running (credits are held...)' and 'failed without a refund notice, check your credit history', and never calls those refunded", () => {
  const label = (id) => id.toUpperCase();
  const s = settledSummary({ a: res("a", "completed"), b: res("b", "timeout"), c: res("c", "failed"), d: res("d", "timeout") }, { perModel: { a: 10, b: 1, c: 1, d: 1 }, total: 13 }, ["a", "b", "c", "d"]);
  const text = summaryLines(s, label).join(" ");
  assert.match(text, /1 of 4 clips ready/);
  assert.match(text, /2 still running \(credits are held until it finishes or is refunded\)/);
  assert.match(text, /1 failed without a refund notice, check your credit history/);
  assert.doesNotMatch(text, /refunded:/i);      // nothing here was refunded
  const r = summaryLines(settledSummary({ a: res("a", "failed", { refunded: true }) }, null, ["a"]), label).join(" ");
  assert.match(r, /Refunded: A/);
  assert.doesNotMatch(r, /still running|without a refund notice/);
});

test("runOneModel: a null, string or array poll body is a transient problem and polling continues", async () => {
  for (const bad of [null, "oops", [], 7]) {
    let polls = 0;
    const f = async (url) => {
      if (url === "/api/kling/generate") return json(200, { jobId: "j" });
      polls += 1;
      return json(200, polls === 1 ? bad : { status: "completed", videoUrl: "v.mp4" });
    };
    const r = await runOneModel("m", opts(f));
    assert.equal(r.status, "completed", `bad body ${JSON.stringify(bad)}`);
    assert.equal(polls, 2);
  }
});

test("runOneModel: 'completed' with no video URL is a failed result WITHOUT a refunded flag, keeping the job id", async () => {
  const f = async (url) => (url === "/api/kling/generate" ? json(200, { jobId: "j9" }) : json(200, { status: "completed" }));
  const r = await runOneModel("m", opts(f));
  assert.equal(r.status, "failed");
  assert.equal(r.refunded, undefined);
  assert.equal(r.jobId, "j9");
  assert.match(r.error, /no video URL/);
  assert.deepEqual(settledSummary({ m: r }, null, ["m"]).uncertain, ["m"]);
});

test("runOneModel: an already-aborted signal never submits (nothing is charged)", async () => {
  const ac = new AbortController(); ac.abort();
  const { fetchFn, calls } = fakeServer({ a: { poll: { status: "completed", videoUrl: "a.mp4" } } });
  const r = await runOneModel("a", opts(fetchFn, { signal: ac.signal }));
  assert.equal(calls.length, 0);
  assert.equal(r.status, "aborted");
});

test("runOneModel: aborting mid-run stops polling at once and reports nothing further", async () => {
  const ac = new AbortController();
  let polls = 0; const updates = [];
  const f = async (url) => {
    if (url === "/api/kling/generate") return json(200, { jobId: "j" });
    polls += 1;
    if (polls === 2) ac.abort();                 // the page unmounts during the second poll
    return json(200, { status: "pending" });
  };
  const r = await runOneModel("m", opts(f, { signal: ac.signal, deadlineMs: 1e12, onUpdate: (id, x) => updates.push(x.status) }));
  assert.equal(r.status, "aborted");
  assert.equal(polls, 2);                        // no third call
  assert.ok(!updates.includes("aborted"), "an unmounted page is not told anything");
});

test("runCompare passes the signal to every model: abort stops them all", async () => {
  const ac = new AbortController();
  let polls = 0;
  const f = async (url) => { if (url === "/api/kling/generate") return json(200, { jobId: "j" }); polls += 1; if (polls === 3) ac.abort(); return json(200, { status: "pending" }); };
  const out = await runCompare(["a", "b"], opts(f, { signal: ac.signal, deadlineMs: 1e12 }));
  assert.equal(out.a.status, "aborted"); assert.equal(out.b.status, "aborted");
  assert.ok(polls <= 4);
});

test("ComparePage: Confirm and Cancel are disabled while running, and handleConfirm takes the run guard before its first await", () => {
  assert.match(page, /onClick=\{handleConfirm\}\s+disabled=\{running\}/);
  assert.match(page, /onClick=\{\(\) => setQuote\(null\)\}\s+disabled=\{running\}/);
  const fn = page.slice(page.indexOf("async function handleConfirm"), page.indexOf("async function handleUseClip"));
  const guardAt = fn.indexOf("tryStart()");
  assert.ok(guardAt > -1 && guardAt < fn.indexOf("await "), "guard taken before the first await");
  assert.match(fn, /finally \{[^}]*runGuard\.current\.end\(\)/);
});

test("ComparePage: the summary uses the run's own ids and total, never the live selection", () => {
  const view = page.slice(page.indexOf("{summary && ("));
  assert.doesNotMatch(view.slice(0, view.indexOf("clipError")), /selected\.length/);
  assert.match(page, /summaryLines\(summary, label\)/);
  assert.match(page, /runIds/);
  assert.match(page, /settledSummary\(final, confirmed, ids\)/);
});

test("ComparePage: useClip is renamed handleUseClip", () => {
  assert.doesNotMatch(page, /\buseClip\b/);
  assert.match(page, /async function handleUseClip\(/);
  assert.match(page, /onClick=\{\(\) => handleUseClip\(m, r\)\}/);
});

test("ComparePage: leaving the page aborts polling and nothing is set afterwards", () => {
  assert.match(page, /new AbortController\(\)/);
  assert.match(page, /return \(\) => abortRef\.current\.abort\(\)/);
  assert.match(page, /const signal = abortRef\.current\.signal/);
  assert.match(page, /getHeaders: getAuthHeaders, sleep, signal,/);
  assert.match(page, /if \(signal\.aborted\) return;/);
});

test("compareLogic: the 'What the user ends up paying' comment sits directly above settledSummary", () => {
  const src = fs.readFileSync(new URL("../src/utils/compareLogic.js", import.meta.url), "utf8");
  const i = src.indexOf("// What the user ends up paying");
  assert.ok(i > -1);
  assert.match(src.slice(i, i + 400), /^\/\/ What the user ends up paying[^\n]*\n(\/\/[^\n]*\n)*export function settledSummary/);
});

// ── round 3: confirm box is gone after a run; "could not start" is told apart from "uncertain"; stay-on-page text ──
test("ComparePage: after a completed run the quote is cleared (non-aborted path only), so a second charge needs a NEW price", () => {
  const fn = page.slice(page.indexOf("async function handleConfirm"), page.indexOf("async function handleUseClip"));
  const abortedAt = fn.indexOf("if (signal.aborted) return;");
  const summaryAt = fn.indexOf("setSummary(settledSummary(final, confirmed, ids));");
  const clearAt = fn.indexOf("setQuote(null);", summaryAt);
  assert.ok(abortedAt > -1 && summaryAt > abortedAt, "summary only after the aborted check");
  assert.ok(clearAt > summaryAt && clearAt < fn.indexOf("} finally {"), "setQuote(null) directly after setSummary, before finally");
  // and with no quote, handleConfirm cannot charge again
  assert.equal(quoteMatches(null, "a fox", ["a", "b"]), false);
});

test("runOneModel: no job id + HTTP 402 or another 4xx is failed with notCharged, never uncertain", async () => {
  for (const status of [400, 402, 403, 409, 429]) {
    const f = async () => json(status, { error: "Refused" });
    const r = await runOneModel("m", opts(f));
    assert.equal(r.status, "failed", String(status));
    assert.equal(r.notCharged, true, String(status));
    assert.equal(r.refunded, undefined);
    assert.equal(r.error, "Refused");
  }
  const s = settledSummary({ m: await runOneModel("m", opts(async () => json(402, { error: "x" }))) }, null, ["m"]);
  assert.deepEqual(s.notStarted, ["m"]);
  assert.deepEqual(s.uncertain, []);
});

test("runOneModel: no job id with a network error, a 5xx, or a 200 without a job id stays uncertain (never notCharged)", async () => {
  const cases = [
    async () => { throw new Error("offline"); },
    async () => json(500, { error: "boom" }),
    async () => json(503, {}),
    async () => json(200, {}),
  ];
  for (const f of cases) {
    const r = await runOneModel("m", opts(f));
    assert.equal(r.status, "failed");
    assert.notEqual(r.notCharged, true);
    const s = settledSummary({ m: r }, null, ["m"]);
    assert.deepEqual(s.uncertain, ["m"]);
    assert.deepEqual(s.notStarted, []);
  }
});

test("a failure that HAS a job id is never notCharged, even with a 4xx on the submit", async () => {
  const f = async (url) => (url === "/api/kling/generate" ? { ok: false, status: 409, json: async () => ({ jobId: "j1", error: "x" }) } : json(200, { status: "completed" }));
  const r = await runOneModel("m", opts(f));
  assert.notEqual(r.notCharged, true);
});

test("summaryLines: 'N could not start (nothing was charged).' is shown, and is not mixed up with the uncertain or refunded wording", () => {
  const label = (x) => x;
  const mix = settledSummary({ a: res("a", "failed", { notCharged: true, jobId: undefined }), b: res("b", "failed", { notCharged: true }), c: res("c", "failed"), d: res("d", "completed") }, null, ["a", "b", "c", "d"]);
  const text = summaryLines(mix, label).join(" ");
  assert.match(text, /2 could not start \(nothing was charged\)\./);
  assert.match(text, /1 failed without a refund notice, check your credit history\./);
  assert.doesNotMatch(summaryLines(settledSummary({ a: res("a", "failed", { notCharged: true }) }, null, ["a"]), label).join(" "), /refund notice|Refunded/);
});

test("ComparePage: the running text asks the user to stay and says what leaving does", () => {
  assert.match(page, /Please stay on this page until it finishes\. Jobs already started keep running and are charged, but this page stops tracking them if you leave\./);
  assert.doesNotMatch(page, /You can leave this page open/);
});
