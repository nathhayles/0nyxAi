// The editor shows a price before Generate for every model, worked out from
// the same inputs the Generate request sends.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { transformWithEsbuild } from "vite";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { sceneEstimateBody, estimateFor, UNPRICED_TEXT } from "../src/utils/scenePrice.js";

async function render(props) {
  const source = fileURLToPath(new URL("../src/components/ScenePrice.jsx", import.meta.url));
  const { code } = await transformWithEsbuild(fs.readFileSync(source, "utf8"), source, { jsx: "automatic" });
  const tmp = new URL("../src/components/.ScenePrice-under-test.mjs", import.meta.url);
  fs.writeFileSync(tmp, code);
  try {
    const { default: C } = await import(tmp.href);
    return renderToStaticMarkup(h(C, props)).replace(/<[^>]+>/g, "");
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

test("a cheap model with nothing special still shows its price", async () => {
  assert.equal(await render({ estimate: { total: 27 } }), "Estimated cost:27 credits");
});
test("start frame and Veo reference length are named", async () => {
  const text = await render({ estimate: { total: 67, startFrameCredits: 6, referenceSeconds: 8 } });
  assert.match(text, /67 credits \(incl\. 6 for the start frame\) · this scene will be 8 seconds \(Veo reference mode\)/);
});
test("no price: says so and shows no number", async () => {
  const text = await render({ estimate: null });
  assert.equal(text, `Estimated cost:${UNPRICED_TEXT}`.replace("'", "&#x27;"));
  assert.doesNotMatch(text.replace("&#x27;", ""), /\d/);
});
test("while loading there is no number", async () => {
  assert.equal(await render({ loading: true, estimate: { total: 27 } }), "Estimated cost:calculating…");
});
test("a free ambassador model says free", async () => {
  assert.equal(await render({ free: true, estimate: { total: 27 } }), "Estimated cost:Free for you");
});

const base = { scene: { action: "a door opens" }, model: "happy-wan", aspectRatio: "9:16", brandId: null, supportsRefs: false, supportsStartImage: true, supportsEndFrame: true, resolution: null, continueUrl: null };

test("the estimate sends the same text and length as Generate", () => {
  const body = sceneEstimateBody({ ...base, scene: { stylePromptPrefix: "Pop art.", action: "a door opens" } });
  assert.equal(body.scenes[0].text, "Pop art. a door opens");
  assert.equal(body.scenes[0].duration, 5);
  assert.equal(sceneEstimateBody({ ...base, scene: { duration: 3 } }).scenes[0].duration, 3);
});
test("start and end frame together are priced as start-to-end", () => {
  const both = { action: "x", sourceImageUrl: "https://a/s.png", endImageUrl: "https://a/e.png" };
  assert.equal(sceneEstimateBody({ ...base, scene: both }).scenes[0].is_start_end, true);
  assert.equal(sceneEstimateBody({ ...base, scene: { action: "x", endImageUrl: "https://a/e.png" }, continueUrl: "https://a/v.mp4" }).scenes[0].is_start_end, true);
  assert.equal(sceneEstimateBody({ ...base, scene: { action: "x", endImageUrl: "https://a/e.png" } }).scenes[0].is_start_end, false);
  assert.equal(sceneEstimateBody({ ...base, scene: both, supportsEndFrame: false }).scenes[0].is_start_end, false);
});
test("a price for other inputs is never shown", () => {
  const saved = { key: "a", value: { total: 213 } };
  assert.deepEqual(estimateFor(saved, "a"), { loading: false, estimate: { total: 213 } });
  assert.deepEqual(estimateFor(saved, "b"), { loading: true, estimate: null });
  assert.deepEqual(estimateFor({ key: "b", value: null }, "b"), { loading: false, estimate: null });
});

test("the panel shows the line for every model, on the scene that is open", () => {
  const panel = fs.readFileSync(new URL("../src/components/StoryboardPanel.jsx", import.meta.url), "utf8");
  assert.match(panel, /sc\.id === shownId && !isPresenter && !isStock && ambF\.regenerate && \(\s*<ScenePrice/);
  assert.match(panel, /scenes\.findIndex\(\(s\) => s\.id === shownId\)/);
  assert.doesNotMatch(panel, /more than a short scene/);
});
