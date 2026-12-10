// Run with: npm test
//
// Every picker that preselects a generation model starts on HappyWan (the
// backend's default resolution for it is 480p).
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_VIDEO_MODEL } from "../src/utils/defaultVideoModel.js";

const source = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

describe("default video model", () => {
  test("is HappyWan", () => assert.equal(DEFAULT_VIDEO_MODEL, "happy-wan"));

  for (const [name, path, pattern] of [
    ["Create", "pages/Create.jsx", /\[videoModel, setVideoModel\] = useState\(DEFAULT_VIDEO_MODEL\)/],
    ["the editor's regenerate picker", "pages/EditorV2.jsx", /\[regenModel, setRegenModel\] = useState\(DEFAULT_VIDEO_MODEL\)/],
    ["the Storyboard panel", "components/StoryboardPanel.jsx", /regenModel = DEFAULT_VIDEO_MODEL,/],
    ["Quick Create", "components/QuickCreatePanel.jsx", /useState\(videoModelOptions\?\.\[0\]\?\.id \|\| DEFAULT_VIDEO_MODEL\)/],
  ]) {
    test(`${name} starts on it`, () => assert.match(source(path), pattern));
  }
});
