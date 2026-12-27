import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { previewObjectPosition } from "../src/utils/previewCrop.js";

test("a left-edge crop shows the left edge", () => {
  assert.equal(previewObjectPosition({ focalPoint: { x: 0, y: 0.5 } }, "cover"), "0% 50%");
});

test("centre when there is no focal point, nothing is cropped, or values are bad", () => {
  assert.equal(previewObjectPosition({}, "cover"), "50% 50%");
  assert.equal(previewObjectPosition(undefined, "cover"), "50% 50%");
  assert.equal(previewObjectPosition({ focalPoint: { x: 0, y: 0.5 } }, "contain"), "50% 50%");
  assert.equal(previewObjectPosition({ focalPoint: { x: 0 } }, "cover"), "50% 50%");
  assert.equal(previewObjectPosition({ focalPoint: { x: 2, y: NaN } }, "cover"), "100% 50%");
});

test("every A-roll preview path in the editor applies it", () => {
  const src = fs.readFileSync(new URL("../src/pages/EditorV2.jsx", import.meta.url), "utf8");
  assert.equal(src.match(/previewObjectPosition\(/g).length, 5);
});
