// Run with: npm test
// Exports of reels over 40 scenes run one at a time on the server. While such an export waits or runs, the editor says so, in plain,
// calm words: it must never look like a failure (no red, no "failed"/"error" wording, no ✗). The polling loop is shared by Export and Share.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { queueNotice, pollRenderJob, CANCELLED_TEXT, calmEnd } from "../src/utils/largeReelQueue.js";

describe("queueNotice: what the user is told", () => {
  test("no queue info (an ordinary reel): nothing is added", () => {
    assert.equal(queueNotice(null), null);
    assert.equal(queueNotice(undefined), null);
    assert.equal(queueNotice({}), null);
  });
  test("next in line", () => {
    const n = queueNotice({ state: "waiting", ahead: 0, exclusive: true });
    assert.match(n.text, /^Large reel: exports one at a time\./);
    assert.match(n.text, /You're next/);
    assert.equal(n.canCancel, true);
  });
  test("others ahead, said in the right number", () => {
    assert.match(queueNotice({ state: "waiting", ahead: 1, exclusive: true }).text, /1 export is ahead of yours/);
    assert.match(queueNotice({ state: "waiting", ahead: 3, exclusive: true }).text, /3 exports are ahead of yours/);
    assert.match(queueNotice({ state: "waiting", ahead: 3, exclusive: true }).text, /starts on its own/);
  });
  test("running: it is exporting on its own, and cannot be cancelled any more", () => {
    const n = queueNotice({ state: "running", exclusive: true });
    assert.match(n.text, /Large reel: exporting on its own/);
    assert.equal(n.canCancel, false);
  });
  test("it never looks like a failure: calm colour, no error words, no cross", () => {
    for (const q of [{ state: "waiting", ahead: 0 }, { state: "waiting", ahead: 2 }, { state: "running" }].map((x) => ({ ...x, exclusive: true }))) {
      const n = queueNotice(q);
      assert.equal(n.tone, "info");
      assert.doesNotMatch(n.text + n.short, /fail|error|✗|sorry|problem|wrong|couldn't/i);
      assert.ok(n.short.length > 0 && n.short.length < 40, "a short line for the toolbar");
    }
  });
  test("a cancelled export is said calmly too", () => {
    assert.match(CANCELLED_TEXT, /cancelled/i); assert.match(CANCELLED_TEXT, /credits were refunded/i);
    assert.doesNotMatch(CANCELLED_TEXT, /fail|error|✗/i);
  });
});

describe("pollRenderJob: the loop Export and Share share", () => {
  const run = (polls, extra = {}) => {
    const seen = []; let i = 0;
    const fetchFn = async (url) => ({ json: async () => polls[Math.min(i++, polls.length - 1)] });
    return pollRenderJob({ jobId: "j1", getAuthHeaders: async () => ({}), fetchFn, sleep: async () => {}, onPoll: (p) => seen.push(p), ...extra }).then((r) => ({ r, seen }));
  };
  test("waits through 'processing' (with queue info passed on each time) and returns the url when completed", async () => {
    const { r, seen } = await run([{ status: "processing", queue: { state: "waiting", ahead: 1, exclusive: true } }, { status: "processing", queue: { state: "running", exclusive: true } }, { status: "completed", url: "/x.mp4", disclosureTriggered: true }]);
    assert.equal(r.status, "completed"); assert.equal(r.url, "/x.mp4"); assert.equal(r.disclosureTriggered, true);
    assert.deepEqual(seen.map((p) => p.queue?.state), ["waiting", "running", undefined]);
  });
  test("a failure comes back with its message", async () => {
    const { r } = await run([{ status: "failed", error: "boom" }]);
    assert.deepEqual({ s: r.status, e: r.error, c: r.cancelled }, { s: "failed", e: "boom", c: false });
    assert.equal((await run([{ status: "failed" }])).r.error, "Render failed");
  });
  test("a cancelled export is reported as cancelled, not as a failure", async () => {
    const { r } = await run([{ status: "failed", error: "Export cancelled. Your credits were refunded.", cancelled: true }]);
    assert.equal(r.status, "failed"); assert.equal(r.cancelled, true);
  });
  test("gives up after the deadline without throwing", async () => {
    let t = 0; const r = await pollRenderJob({ jobId: "j", getAuthHeaders: async () => ({}), fetchFn: async () => ({ json: async () => ({ status: "processing" }) }), sleep: async () => { t += 1000; }, deadlineMs: 3000, now: () => t });
    assert.equal(r.status, "timeout");
  });
  test("polls the status endpoint of the job", async () => {
    const urls = []; await pollRenderJob({ jobId: "abc", getAuthHeaders: async () => ({ a: 1 }), fetchFn: async (u, o) => { urls.push([u, o.headers]); return { json: async () => ({ status: "completed", url: "u" }) }; }, sleep: async () => {} });
    assert.deepEqual(urls, [["/api/render/status/abc", { a: 1 }]]);
  });
});

describe("wiring", () => {
  test("Export and Share both poll through pollRenderJob and show the queue state", async () => {
    const src = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
    assert.equal((src.match(/pollRenderJob\(/g) || []).length, 2, "both loops");
    assert.equal((src.match(/applyQueueNotice\(/g) || []).length >= 2, true);
    assert.doesNotMatch(src, /\/api\/render\/status\/\$\{startData\.jobId\}/, "the old inline loop is gone");
  });
  test("a cancelled export is not shown as a failure", async () => {
    const src = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
    assert.match(src, /\.cancelled/);
    assert.match(src, /CANCELLED_TEXT/);
  });
});

describe("the server restarted while the export was running (Batch 9)", () => {
  const RESTARTED = "The server restarted while your export was running. Your credits were refunded. Please export again.";
  const run = (polls) => { let i = 0; return pollRenderJob({ jobId: "j", getAuthHeaders: async () => ({}), fetchFn: async () => ({ json: async () => polls[Math.min(i++, polls.length - 1)] }), sleep: async () => {} }); };
  test("the poll result says so, with the server's own plain-words message", async () => {
    const r = await run([{ status: "processing" }, { status: "failed", error: RESTARTED, restarted: true }]);
    assert.equal(r.status, "failed"); assert.equal(r.restarted, true); assert.equal(r.error, RESTARTED); assert.equal(r.cancelled, false);
  });
  test("an ordinary failure, a cancel and a success are not 'restarted'", async () => {
    assert.equal((await run([{ status: "failed", error: "Render failed" }])).restarted, false);
    assert.equal((await run([{ status: "failed", error: "x", cancelled: true }])).restarted, false);
    assert.equal((await run([{ status: "completed", url: "u" }])).restarted, false);
  });
  test("calmEnd puts a message in the indicator without any failure styling, then removes it", () => {
    const el = { textContent: "", style: {}, removed: false, remove() { this.removed = true; }, querySelector: () => null };
    let timer = null;
    calmEnd(el, RESTARTED, { setTimeoutFn: (fn, ms) => { timer = { fn, ms }; } });
    assert.equal(el.textContent, RESTARTED);
    assert.equal(el.style.color, "#4dd0ff"); assert.notEqual(el.style.color, "#f87171");
    assert.ok(timer.ms >= 6000, "it stays long enough to read the prompt");
    timer.fn(); assert.equal(el.removed, true);
  });
  test("the message is plain: it says what happened, that credits are back, and what to do", () => {
    assert.match(RESTARTED, /restarted/); assert.match(RESTARTED, /refunded/); assert.match(RESTARTED, /export again/i);
    assert.doesNotMatch(RESTARTED, /fail|error|✗|exception|ffmpeg|500/i);
  });
  test("Export and Share both show it calmly (never as '✗ Render failed')", async () => {
    const src = await readFile(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
    assert.equal((src.match(/polled\.restarted/g) || []).length, 2, "both flows");
    assert.equal((src.match(/calmEnd\(/g) || []).length >= 2, true);
  });
});
