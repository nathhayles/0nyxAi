import test from "node:test";
import assert from "node:assert/strict";
import { ANALYSE_SCRIPT } from "../src/data/creditPrices.js";
import { createCost, withAnalysisFee, fetchAutoPreview, autoSubmitBody } from "../src/utils/createCost.js";
import { analyseWithCache, wasAnalysed, clearAnalysisCache } from "../src/utils/analysisCache.js";

test("the analysis fee shown is the 4 credits the server takes", () => {
  assert.equal(ANALYSE_SCRIPT, 4);
});

test("AI video: the total includes the script analysis", () => {
  const c = createCost({ mode: "ai", isAuto: false, hasScript: true, sceneCredits: 67 });
  assert.equal(c.headline, "AI Credits Needed: 71");
  assert.match(c.detail, /67 for scenes \+ 4 for script analysis/);
});

test("AI video with an approximate scene price says so", () => {
  const c = createCost({ mode: "ai", isAuto: false, hasScript: true, sceneCredits: 67, approximate: true });
  assert.equal(c.headline, "AI Credits Needed: about 71");
});

test("stock footage still pays for the analysis", () => {
  const c = createCost({ mode: "standard", isAuto: false, hasScript: true, sceneCredits: null });
  assert.equal(c.headline, "AI Credits Needed: 4");
  assert.match(c.detail, /script analysis/);
});

test("Auto model: the fee is shown now, the scene price in the review", () => {
  const c = createCost({ mode: "ai", isAuto: true, hasScript: true, sceneCredits: null });
  assert.equal(c.headline, "AI Credits Needed: 4 now, scenes priced in the review step");
});

test("no script, nothing to pay", () => {
  assert.equal(createCost({ mode: "ai", isAuto: false, hasScript: false, sceneCredits: null }).headline, "AI Credits Needed: 0");
});

test("while the scene price is loading, the fee is still shown", () => {
  const c = createCost({ mode: "ai", isAuto: false, hasScript: true, sceneCredits: null });
  assert.equal(c.headline, "AI Credits Needed: working out…");
  assert.match(c.detail, /4 for script analysis/);
});

test("a balance that only covers the scenes is not enough", () => {
  assert.equal(withAnalysisFee(67), 71);
  assert.equal(withAnalysisFee(null), null);
});

test("the Auto review is asked for with the pipeline's body and the overrides", async () => {
  let sent;
  const fetchFn = async (url, opts) => { sent = { url, body: JSON.parse(opts.body) }; return { ok: true, json: async () => ({ scenes: [{}], totalCost: 152 }) }; };
  const klingBody = { model: "auto", analysis: { scenes: [1] }, aspect_ratio: "9:16" };
  const data = await fetchAutoPreview(fetchFn, "tok", klingBody, { 1: "kling-2.6-pro" });
  assert.equal(data.totalCost, 152);
  assert.equal(sent.url, "/api/kling/preview-auto-model");
  assert.deepEqual(sent.body, { ...klingBody, sceneModelOverrides: { 1: "kling-2.6-pro" } });
});

test("a failed Auto review throws the server's message", async () => {
  const fetchFn = async () => ({ ok: false, json: async () => ({ error: "nope" }) });
  await assert.rejects(fetchAutoPreview(fetchFn, "tok", {}, {}), /nope/);
});

test("the reviewed total is sent as expected_total", () => {
  assert.deepEqual(autoSubmitBody({ model: "auto" }, { overrides: {}, totalCost: 134 }), { model: "auto", expected_total: 134 });
  assert.deepEqual(
    autoSubmitBody({ model: "auto" }, { overrides: { 0: "veo-3" }, totalCost: 280 }),
    { model: "auto", sceneModelOverrides: { 0: "veo-3" }, expected_total: 280 },
  );
});

test("an unchanged script already analysed in this tab is not counted against the balance again", async () => {
  const body = { script: "Hello there", ratio: "9:16", content_mode: "cinematic", writing_mode: "exact", scene_count: null };
  assert.equal(wasAnalysed({ userId: "u1", body }), false);
  await analyseWithCache({ userId: "u1", body: { ...body, voices: [{ voice_id: "a" }] }, fetchAnalysis: async () => ({ scenes: [{}] }) });
  assert.equal(wasAnalysed({ userId: "u1", body }), true);
  assert.equal(wasAnalysed({ userId: "u1", body: { ...body, script: "Another" } }), false);
  clearAnalysisCache();
  assert.equal(wasAnalysed({ userId: "u1", body }), false);
});

test("tags not yet placed in scenes: the price and the 8-second count are ceilings", () => {
  const c = createCost({ mode: "ai", isAuto: false, hasScript: true, sceneCredits: 426, approximate: true, upTo: true, referenceScenes: 2 });
  assert.equal(c.headline, "AI Credits Needed: up to 430");
  assert.match(c.detail, /^Up to 426 for scenes \+ 4 for script analysis\./);
  assert.match(c.detail, /Up to 2 scenes are 8 seconds \(Veo reference mode\)\.$/);
});
