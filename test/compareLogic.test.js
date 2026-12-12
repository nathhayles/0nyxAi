import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_COMPARE_MODELS, toggleSelection, initialSelection, compareModelsFrom, fetchCompareQuote,
  runCompare, runOneModel, settledSummary, buildReelFromClip,
} from "../src/utils/compareLogic.js";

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
  assert.deepEqual(q, { perModel: { m1: 20, m2: 33 }, total: 53 });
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
