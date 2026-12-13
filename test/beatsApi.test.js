import { test } from "node:test";
import assert from "node:assert/strict";
import { requestBeats, fetchBeatsCost } from "../src/utils/beatsApi.js";
import { probeMediaDuration, probeAll } from "../src/utils/probeDuration.js";

const reply = (status, body) => async () => ({ ok: status < 400, status, json: async () => body });

test("a good reply is returned, with the url and auth header sent", async () => {
  let sent;
  const f = async (url, init) => { sent = { url, init }; return reply(200, { bpm: 120, beats: [1, 2] })(); };
  const r = await requestBeats("https://x/a.mp3", { fetchFn: f, getHeaders: async () => ({ Authorization: "Bearer t" }) });
  assert.deepEqual(r, { ok: true, data: { bpm: 120, beats: [1, 2] } });
  assert.equal(sent.url, "/api/beats/analyse");
  assert.equal(JSON.parse(sent.init.body).url, "https://x/a.mp3");
  assert.equal(sent.init.headers.Authorization, "Bearer t");
});
test("errors become sentences a person can act on", async () => {
  const get = async (status, body) => requestBeats("u", { fetchFn: reply(status, body), getHeaders: async () => ({}) });
  assert.match((await get(402, { error: "Insufficient credits", code: "INSUFFICIENT_CREDITS", required: 1 })).error, /credit/i);
  assert.match((await get(409, { error: "x", code: "BEATS_BUSY" })).error, /already being analysed/);
  assert.match((await get(503, { error: "x", code: "BEATS_QUEUE_FULL" })).error, /busy/);
  assert.equal((await get(422, { error: "track is silent", code: "BEATS_NO_BEAT" })).error, "track is silent");
  assert.match((await get(500, { error: "Couldn't analyse this track. If you were charged, the credit has been refunded." })).error, /refunded/);
  assert.match((await requestBeats("u", { fetchFn: async () => { throw new Error("down"); } })).error, /connection/i);
});
test("the price falls back to 1 credit", async () => {
  assert.equal(await fetchBeatsCost({ fetchFn: reply(200, { credits: 1 }) }), 1);
  assert.equal(await fetchBeatsCost({ fetchFn: async () => { throw new Error("x"); } }), 1);
});

// ── probing a video's length ─────────────────────────────────────────────────
function fakeVideo(behaviour) {
  const v = { removeAttribute() {}, load() {} };
  Object.defineProperty(v, "src", { set() { setTimeout(() => behaviour(v), 0); } });
  return v;
}
test("probe: reads the duration from the metadata", async () => {
  const d = await probeMediaDuration("a.mp4", { createVideo: () => fakeVideo((v) => { v.duration = 12.5; v.onloadedmetadata(); }) });
  assert.equal(d, 12.5);
});
test("probe: an unreadable file, a stream with no length, a missing url and a timeout all give null", async () => {
  assert.equal(await probeMediaDuration("b.mp4", { createVideo: () => fakeVideo((v) => v.onerror()) }), null);
  assert.equal(await probeMediaDuration("c.mp4", { createVideo: () => fakeVideo((v) => { v.duration = Infinity; v.onloadedmetadata(); }) }), null);
  assert.equal(await probeMediaDuration("", {}), null);
  assert.equal(await probeMediaDuration("d.mp4", { timeoutMs: 30, createVideo: () => fakeVideo(() => {}) }), null);
});
test("probe: a good length is remembered, a failure is not (it can be tried again)", async () => {
  let calls = 0;
  const mk = () => { calls++; return fakeVideo((v) => { v.duration = 4; v.onloadedmetadata(); }); };
  await probeMediaDuration("e.mp4", { createVideo: mk }); await probeMediaDuration("e.mp4", { createVideo: mk });
  assert.equal(calls, 1);
  let tries = 0;
  const bad = () => { tries++; return fakeVideo((v) => v.onerror()); };
  await probeMediaDuration("f.mp4", { createVideo: bad }); await probeMediaDuration("f.mp4", { createVideo: bad });
  assert.equal(tries, 2);
});
test("probeAll: results keyed by clip, at most 4 at a time", async () => {
  let running = 0, peak = 0;
  const probe = async (src) => { running++; peak = Math.max(peak, running); await new Promise((r) => setTimeout(r, 10)); running--; return src.length; };
  const items = Array.from({ length: 10 }, (_, i) => ({ key: `k${i}`, src: "x".repeat(i + 1) }));
  const out = await probeAll(items, { probe });
  assert.equal(out.k0, 1); assert.equal(out.k9, 10);
  assert.ok(peak <= 4, `peak ${peak}`);
});
