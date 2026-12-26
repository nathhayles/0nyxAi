// Run with: npm test
// Media domain: the browser swaps the r2.dev address for our own domain only when it works there, and swaps back before saving.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMediaHost, wrapFetch, imageProbe, LEGACY_MEDIA_BASE, PROBE_KEY } from "../src/utils/mediaHost.js";

const L = LEGACY_MEDIA_BASE;
const M = "https://media.onyx-reelz.com";
const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m }; };
const okProbe = () => { const calls = []; const fn = async (u) => { calls.push(u); return true; }; fn.calls = calls; return fn; };
const json = (obj, extra = {}) => new Response(JSON.stringify(obj), { status: 200, headers: { "content-type": "application/json", ...extra } });

test("not configured (no domain, same domain, no probe): nothing changes", async () => {
  for (const cfg of [{ mediaBase: "" }, { mediaBase: L, probe: okProbe() }, { mediaBase: M }]) {
    const h = createMediaHost({ probe: cfg.probe, ...cfg });
    assert.equal(h.configured, false);
    assert.equal(await h.ready(), false);
    assert.equal(h.toMedia(`${L}/a.png`), `${L}/a.png`);
  }
});

test("probe loads the media domain's test image; success turns it on", async () => {
  const probe = okProbe();
  const h = createMediaHost({ mediaBase: M + "/", probe });
  assert.equal(h.isEnabled(), false);
  assert.equal(await h.ready(), true);
  assert.deepEqual(probe.calls, [`${M}/${PROBE_KEY}`]);
  assert.equal(h.toMedia(`${L}/tts/a.mp3`), `${M}/tts/a.mp3`);
  assert.equal(await h.ready(), true);
  assert.equal(probe.calls.length, 1, "probed once");
});

test("a failed, false or throwing probe leaves every address as it was", async () => {
  for (const probe of [async () => false, async () => { throw new Error("blocked"); }, () => Promise.reject(new Error("x"))]) {
    const h = createMediaHost({ mediaBase: M, probe });
    assert.equal(await h.ready(), false);
    assert.equal(h.toMedia(`${L}/a.png`), `${L}/a.png`);
    const res = json({ url: `${L}/a.png` });
    assert.equal(await h.translateResponse(res), res);
  }
});

test("toLegacy always swaps the media address back, plain and URL-encoded", async () => {
  const h = createMediaHost({ mediaBase: M, probe: okProbe() });
  await h.ready();
  assert.equal(h.toLegacy(JSON.stringify({ scenes: [{ url: `${M}/x.mp4` }, { url: `${L}/y.mp4` }] })), JSON.stringify({ scenes: [{ url: `${L}/x.mp4` }, { url: `${L}/y.mp4` }] }));
  assert.equal(h.toLegacy(`/api/render/download?url=${encodeURIComponent(`${M}/r.mp4`)}`), `/api/render/download?url=${encodeURIComponent(`${L}/r.mp4`)}`);
});

test("the result is remembered for the session; an expired or different-domain entry is ignored", async () => {
  const storage = mem(); let t = 1_000;
  const a = createMediaHost({ mediaBase: M, probe: okProbe(), storage, now: () => t });
  await a.ready();
  const probe = okProbe();
  const b = createMediaHost({ mediaBase: M, probe, storage, now: () => t + 1000 });
  assert.equal(b.isEnabled(), true, "on straight away from the cache");
  assert.equal(await b.ready(), true);
  assert.equal(probe.calls.length, 0);
  const c = createMediaHost({ mediaBase: M, probe, storage, now: () => t + 11 * 60 * 1000 });
  assert.equal(c.isEnabled(), false, "10 minutes later it is checked again");
  await c.ready();
  assert.equal(probe.calls.length, 1);
  const d = createMediaHost({ mediaBase: "https://other.example.com", probe, storage, now: () => t });
  assert.equal(d.isEnabled(), false, "a cached answer for another domain does not count");
});

test("a failure is cached for 2 minutes only", async () => {
  const storage = mem(); let t = 0;
  const h = createMediaHost({ mediaBase: M, probe: async () => false, storage, now: () => t });
  await h.ready();
  const probe = okProbe();
  t = 60_000; assert.equal(await createMediaHost({ mediaBase: M, probe, storage, now: () => t }).ready(), false);
  assert.equal(probe.calls.length, 0);
  t = 3 * 60_000; assert.equal(await createMediaHost({ mediaBase: M, probe, storage, now: () => t }).ready(), true);
});

test("subscribers hear when it switches on", async () => {
  const h = createMediaHost({ mediaBase: M, probe: okProbe() });
  const seen = []; h.subscribe((v) => seen.push(v));
  await h.ready();
  assert.deepEqual(seen, [true]);
});

test("fetch wrapper: our API gets legacy addresses back in, media addresses out", async () => {
  const h = createMediaHost({ mediaBase: M, probe: okProbe() });
  const seen = [];
  const original = async (input, init) => { seen.push({ input, body: init?.body }); return json({ reel: { scenes: [{ url: `${L}/a.mp4`, voiceoverUrl: `${L}/tts/v.mp3` }] }, n: 1 }); };
  const f = wrapFetch(h, original, (u) => u.startsWith("/api") || u.startsWith("https://app.test"));
  const res = await f("/api/reels/1", { method: "PUT", body: JSON.stringify({ scenes: [{ url: `${M}/a.mp4` }] }) });
  assert.equal(seen[0].body, JSON.stringify({ scenes: [{ url: `${L}/a.mp4` }] }), "storage keeps the canonical address");
  const data = await res.json();
  assert.equal(data.reel.scenes[0].url, `${M}/a.mp4`);
  assert.equal(data.reel.scenes[0].voiceoverUrl, `${M}/tts/v.mp3`);
  assert.equal(data.n, 1);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "application/json");
});

test("fetch wrapper leaves third-party requests, non-JSON bodies and addresses-free JSON untouched", async () => {
  const probe = okProbe();
  const h = createMediaHost({ mediaBase: M, probe });
  const plain = json({ ok: true });
  const bin = new Response("RIFF....", { status: 200, headers: { "content-type": "audio/mpeg" } });
  const mixed = new Response(`{"u":"${L}/a"}`, { status: 200, headers: { "content-type": "text/html" } });
  const responses = [plain, bin, mixed];
  const original = async () => responses.shift();
  const f = wrapFetch(h, original, (u) => u.startsWith("/api"));
  assert.equal(await f("/api/x"), plain, "no address in it: same response object");
  assert.equal(await f("/api/y"), bin);
  assert.equal(await f("/api/z"), mixed, "only JSON is rewritten");
  const third = new Response(`{"u":"${L}/a"}`, { status: 200, headers: { "content-type": "application/json" } });
  const f2 = wrapFetch(h, async () => third, (u) => u.startsWith("/api"));
  assert.equal(await f2("https://api.fal.ai/x"), third, "other hosts are passed through");
  const formBody = new FormData();
  let got;
  await wrapFetch(h, async (i, init) => { got = init.body; return plain; }, () => true)("/api/up", { method: "POST", body: formBody });
  assert.equal(got, formBody, "FormData is passed through as is");
});

test("fetch wrapper does nothing when the media domain is not usable here", async () => {
  const h = createMediaHost({ mediaBase: M, probe: async () => false });
  const res = json({ url: `${L}/a.png` });
  const seen = [];
  const f = wrapFetch(h, async (input, init) => { seen.push([input, init?.body]); return res; }, () => true);
  const out = await f("/api/x", { method: "POST", body: JSON.stringify({ u: `${M}/q` }) });
  assert.equal(out, res);
  assert.equal(await out.text(), JSON.stringify({ url: `${L}/a.png` }));
  assert.equal(seen[0][1], JSON.stringify({ u: `${M}/q` }), "untouched: nothing was translated, so nothing is translated back");
});

test("empty and error responses survive the rewrite", async () => {
  const h = createMediaHost({ mediaBase: M, probe: okProbe() });
  await h.ready();
  const empty = new Response(null, { status: 204, headers: { "content-type": "application/json" } });
  assert.equal(await h.translateResponse(empty), empty);
  const err = new Response(JSON.stringify({ error: "nope", url: `${L}/a` }), { status: 404, statusText: "Not Found", headers: { "content-type": "application/json; charset=utf-8" } });
  const out = await h.translateResponse(err);
  assert.equal(out.status, 404);
  assert.equal(out.statusText, "Not Found");
  assert.deepEqual(await out.json(), { error: "nope", url: `${M}/a` });
});

test("imageProbe: a failed load is off, a slow one is not", async () => {
  class Good { constructor() { this.naturalWidth = 10; } set src(v) { this._src = v; queueMicrotask(() => this.onload()); } get src() { return this._src; } }
  class Broken { set src(v) { queueMicrotask(() => this.onerror()); } }
  class Slow { set src(v) { /* no answer before the timeout */ } }
  class Empty { constructor() { this.naturalWidth = 0; this.width = 0; } set src(v) { queueMicrotask(() => this.onload()); } }
  assert.equal(await imageProbe(`${M}/a.png`, 50, undefined, Good), true);
  assert.equal(await imageProbe(`${M}/a.png`, 50, undefined, Broken), false);
  assert.equal(await imageProbe(`${M}/a.png`, 30, undefined, Slow), true);
  assert.equal(await imageProbe(`${M}/a.png`, 50, undefined, Empty), false);
  assert.equal(await imageProbe(`${M}/a.png`, 50, undefined, null), false);
});

test("a slow probe that errors later switches the media domain off again", async () => {
  let img;
  class LateError { constructor() { img = this; } set src(v) {} }
  const storage = mem();
  const h = createMediaHost({ mediaBase: M, storage, probeTimeoutMs: 20, probe: (u, t, late) => imageProbe(u, t, late, LateError) });
  assert.equal(await h.ready(), true);
  assert.equal(h.toMedia(`${L}/a.png`), `${M}/a.png`);
  img.onerror();
  assert.equal(h.isEnabled(), false);
  assert.equal(await createMediaHost({ mediaBase: M, storage, probe: okProbe() }).ready(), false, "the failure is what gets cached");
});
