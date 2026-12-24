import test from "node:test";
import assert from "node:assert/strict";
import { shapeProblem, endFrameNeedsStart, logoModelNames, fitImage } from "../src/utils/frameImages.js";

const kling = { minAspect: 0.4, maxAspect: 2.5, minSide: 300 };

test("shape limits match the server's, inclusive", () => {
  assert.equal(shapeProblem(kling, { width: 1408, height: 480 }), "is too wide");
  assert.equal(shapeProblem(kling, { width: 399, height: 1000 }), "is too tall");
  assert.equal(shapeProblem(kling, { width: 299, height: 600 }), "is too small");
  assert.equal(shapeProblem(kling, { width: 1000, height: 400 }), null);
  assert.equal(shapeProblem(null, { width: 3000, height: 100 }), null);
});
test("an end frame needs a start image, except Kling with a tagged character", () => {
  const base = { model: "happy-wan", endUrl: "https://x/e.png" };
  assert.equal(endFrameNeedsStart(base), true);
  assert.equal(endFrameNeedsStart({ ...base, startUrl: "https://x/s.png" }), false);
  assert.equal(endFrameNeedsStart({ ...base, continues: true }), false);
  assert.equal(endFrameNeedsStart({ ...base, tagged: true }), true);
  assert.equal(endFrameNeedsStart({ ...base, model: "kling-2.6-pro", tagged: true }), false);
  assert.equal(endFrameNeedsStart({ model: "happy-wan", endUrl: "" }), false);
});
test("names only the tested models", () => {
  const caps = { a: { label: "Kling v3 Pro", supportsAddLogo: true }, b: { label: "HappyWan", supportsAddLogo: true }, c: { label: "MAGI-2" } };
  assert.equal(logoModelNames(caps), "Kling v3 Pro and HappyWan");
  assert.equal(logoModelNames({ c: caps.c }), "");
});
test("fitImage sends the fields and surfaces the server's message", async () => {
  let sent;
  await fitImage({ headers: {}, imageUrl: "https://x/l.png", ratio: "9:16", preview: true, fetchImpl: async (_u, o) => { sent = o.body; return { ok: true, json: async () => ({}) }; } });
  assert.deepEqual([...sent.keys()], ["imageUrl", "ratio", "background", "preview"]);
  await assert.rejects(fitImage({ headers: {}, imageUrl: "u", ratio: "1:1", fetchImpl: async () => ({ ok: false, json: async () => ({ error: "Nope." }) }) }), /Nope/);
});
