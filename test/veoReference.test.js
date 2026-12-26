// Veo reference-mode scenes are 8 seconds: every screen that prices one says so.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { transformWithEsbuild } from "vite";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createCost, referenceNote, reviewConfirmText } from "../src/utils/createCost.js";
import { effectiveSceneDuration } from "../src/utils/sceneDuration.js";
import { fetchCompareQuote } from "../src/utils/compareLogic.js";

async function render(name, props) {
  const source = fileURLToPath(new URL(`../src/components/${name}.jsx`, import.meta.url));
  const { code } = await transformWithEsbuild(fs.readFileSync(source, "utf8"), source, { jsx: "automatic" });
  const tmp = new URL(`../src/components/.${name}-under-test.mjs`, import.meta.url);
  fs.writeFileSync(tmp, code);
  try {
    const { default: C } = await import(tmp.href);
    return renderToStaticMarkup(h(C, props));
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
const noop = () => {};

test("the note names the length and the reason", () => {
  assert.equal(referenceNote(8), "8 seconds (Veo reference mode)");
});

test("Auto review marks the 8-second rows only", async () => {
  const row = (sceneIndex, extra) => ({ sceneIndex, narration: "Line", model: "veo-3", cost: 1, ...extra });
  const html = await render("AutoModelRoutingPreview", {
    preview: { scenes: [row(0, {}), row(1, { referenceSeconds: 8 })], totalCost: 2, overrides: {} },
    modelOptions: [{ id: "veo-3", label: "Veo 3.1" }], onOverride: noop, onConfirm: noop, onCancel: noop,
  });
  assert.equal(html.split("8 seconds (Veo reference mode)").length - 1, 1);
});

test("Presenter review marks an 8-second video scene", async () => {
  const html = await render("TalkingPresenterReview", {
    review: { scenes: [{ sceneIndex: 0, mode: "video", narration: "Line", cost: 1, referenceSeconds: 8 }], totalCost: 1 },
    videoModelLabel: "Veo 3.1", onToggle: noop, onConfirm: noop, onCancel: noop,
  });
  assert.match(html, /8 seconds \(Veo reference mode\)/);
});

test("Create estimate says how many scenes are 8 seconds", () => {
  const out = createCost({ mode: "ai", isAuto: false, hasScript: true, sceneCredits: 320, referenceScenes: 2 });
  assert.match(out.detail, /2 scenes are 8 seconds \(Veo reference mode\)/);
});

const base = { total: 100, estimatedCredits: 100, cappedAt: null, longestSeconds: 5, longLimit: 10, referenceScenes: 0, modelLabel: "Veo 3.1" };

test("Create asks nothing when the price is the one already shown and nothing is unusual", () => {
  assert.equal(reviewConfirmText(base), null);
});

for (const [name, change, says] of [
  ["the price is higher than shown", { total: 120 }, /120 credits/],
  ["the price is lower than shown", { total: 80 }, /80 credits/],
  ["no price had been shown yet", { estimatedCredits: null }, /100 credits/],
  ["a scene is 8 seconds in reference mode", { referenceScenes: 1 }, /1 scene is 8 seconds \(Veo reference mode\)/],
]) {
  test(`Create asks first when ${name}`, () => assert.match(reviewConfirmText({ ...base, ...change }), says));
}

test("a scene with no saved length is shown and priced at what Generate sends", () => {
  const veo = { type: "discrete", values: [4, 6, 8], default: 8 };
  assert.equal(effectiveSceneDuration(undefined, veo), 4); // Generate sends 5, the server makes 4
  assert.equal(effectiveSceneDuration(6, veo), 6);
  assert.equal(effectiveSceneDuration(undefined, { type: "range", min: 3, max: 15, default: 8 }), 5);
  assert.equal(effectiveSceneDuration(20, { type: "range", min: 3, max: 15 }), 15);
  assert.equal(effectiveSceneDuration(undefined, null), 5);
});

test("Compare's quote carries which models will run 8 seconds", async () => {
  const fetchFn = async () => ({ ok: true, json: async () => ({ scenes: [{ total: 213, referenceSeconds: 8 }, { total: 34 }] }) });
  const q = await fetchCompareQuote(fetchFn, {}, "@Mia waves", ["veo-3", "wan-2.7"]);
  assert.deepEqual(q.referenceSeconds, { "veo-3": 8 });
});
