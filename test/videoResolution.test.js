// Run with: npm test
//
// The resolution the editor sends to /api/kling/generate (which charges and
// generates it) and prices on the scene card.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sceneResolution } from "../src/utils/videoResolution.js";

const happyWan = { resolutionOptions: { values: ["480p", "720p", "1080p"], default: "480p" } };
const seedance = { resolutionOptions: { values: ["480p", "720p"], default: "720p" } };
const source = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

describe("sceneResolution", () => {
  test("a pick is sent as picked", () => {
    for (const r of ["480p", "720p", "1080p"]) assert.equal(sceneResolution(r, happyWan), r);
    assert.equal(sceneResolution("480p", seedance), "480p");
  });

  test("no pick, or one left over from another model: the model's default", () => {
    assert.equal(sceneResolution(undefined, happyWan), "480p");
    assert.equal(sceneResolution("1080p", seedance), "720p");
  });

  test("the 1080p-upgrade toggle and models without resolutions are unchanged", () => {
    assert.equal(sceneResolution("1080p", { supports1080pUpgrade: true }), "1080p");
    assert.equal(sceneResolution(undefined, { supports1080pUpgrade: true }), "720p");
    assert.equal(sceneResolution("1080p", {}), null);
  });

  test("the editor's generate request and the scene card's price both use it", () => {
    assert.match(source("pages/EditorV2.jsx"), /resolution: sceneResolution\(scene\.resolution, \{ resolutionOptions, supports1080pUpgrade \}\)/);
    assert.match(source("components/StoryboardPanel.jsx"), /activeResolution = sceneResolution\(activeSceneObj\?\.resolution, \{ resolutionOptions, supports1080pUpgrade \}\)/);
  });
});
