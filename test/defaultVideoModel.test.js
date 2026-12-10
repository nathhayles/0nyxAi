// Run with: npm test
//
// Every picker that preselects a generation model starts on HappyWan (the
// backend's default resolution for it is 480p).
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_VIDEO_MODEL, defaultVideoModelFor } from "../src/utils/defaultVideoModel.js";
import { isFreeVideoModel } from "../src/utils/ambassador.js";

const source = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

describe("default video model", () => {
  test("is HappyWan", () => assert.equal(DEFAULT_VIDEO_MODEL, "happy-wan"));

  test("Pro ambassadors start on their free model, everyone else on HappyWan", () => {
    assert.equal(defaultVideoModelFor({ ambassador: true, tier: "pro" }), "seedance-1-pro");
    assert.ok(isFreeVideoModel("seedance-1-pro", { ambassador: true, tier: "pro" }));
    for (const amb of [null, undefined, { ambassador: true, tier: "limited" }, { ambassador: false }]) {
      assert.equal(defaultVideoModelFor(amb), "happy-wan");
    }
  });

  for (const [name, path] of [
    ["Create", "pages/Create.jsx"],
    ["the editor's regenerate picker", "pages/EditorV2.jsx"],
    ["Quick Create", "components/QuickCreatePanel.jsx"],
  ]) {
    test(`${name} starts on it, and a pick replaces it`, () => {
      assert.match(source(path), /= chosen\w*Model \?\? defaultVideoModelFor\(ambassador\);/);
    });
  }
});
