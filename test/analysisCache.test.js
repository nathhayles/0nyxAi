// Run with: npm test
import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { analyseWithCache, mergeCachedScenes, clearAnalysisCache } from "../src/utils/analysisCache.js";

const body = { script: "One. Two.", ratio: "9:16", content_mode: "cinematic", voices: [] };
const result = () => ({ scenes: [
  { scene_index: 0, narration: "@Opal: One.", duration_estimate: 3, visual_direction: "a", speakers: [{ name: "Opal" }] },
  { scene_index: 1, narration: "@Opal: Two.", duration_estimate: 4, visual_direction: "b", speakers: [{ name: "Opal" }] },
  { scene_index: 2, narration: "Three.", duration_estimate: 2, visual_direction: "c", speakers: [] },
] });
let charges;
const fetchAnalysis = async () => { charges++; return result(); };
const run = (over = {}) => analyseWithCache({ userId: "u1", body, fetchAnalysis, ...over });

beforeEach(() => { charges = 0; clearAnalysisCache(); });

describe("analysis cache", () => {
  test("the same request is only analysed (charged) once", async () => {
    await run();
    await run();
    assert.equal(charges, 1);
  });

  test("a merge is applied to the cached result without a new charge", async () => {
    await run();
    mergeCachedScenes({ userId: "u1", body }, 0);
    const out = await run();
    assert.equal(charges, 1);
    assert.deepEqual(out.scenes.map((s) => [s.scene_index, s.narration, s.duration_estimate, s.visual_direction]), [
      [0, "@Opal: One. Two.", 7, "a"],
      [1, "Three.", 2, "c"],
    ]);
    assert.equal(out.scenes[0].speakers.length, 1);
  });

  test("a different script, ratio, mode or user is analysed again", async () => {
    await run();
    await run({ body: { ...body, script: "Other." } });
    await run({ body: { ...body, ratio: "16:9" } });
    await run({ body: { ...body, content_mode: "marketing" } });
    await run({ userId: "u2" });
    await run({ body: { ...body, writing_mode: "verbatim" } });
    await run({ body: { ...body, scene_count: 4 } });
    assert.equal(charges, 7);
  });

  test("a failed analysis is not cached", async () => {
    assert.equal(await run({ fetchAnalysis: async () => null }), null);
    await run();
    assert.equal(charges, 1);
  });

  test("changing a returned result does not change the cache", async () => {
    (await run()).scenes.pop();
    assert.equal((await run()).scenes.length, 3);
  });
});
