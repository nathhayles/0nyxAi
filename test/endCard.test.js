import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildForm, priceText, confirmText } from "../src/utils/motionTemplates.js";

const fields = { template: "endcard", headline: "Start today", button: "Follow", url: "onyx-reelz.com", brandColor: "#3b6eff", logo: null, brandId: "b1" };

test("an end card sends only its own fields", () => {
  const sent = [...buildForm(fields, { confirmCredits: 1 }).entries()];
  assert.deepEqual(Object.fromEntries(sent), { template: "endcard", headline: "Start today", button: "Follow", url: "onyx-reelz.com", brandColor: "#3b6eff", brandId: "b1", confirmCredits: "1" });
});

test("one credit is written as one credit", () => {
  assert.equal(confirmText({ credits: 1, free: false }), "Render for 1 credit");
  assert.match(priceText({ credits: 1, standardCredits: 1, free: false }), /costs 1 credit,/);
  assert.match(priceText({ credits: 0, standardCredits: 1, free: true }), /others pay 1 credit\)/);
  assert.equal(confirmText({ credits: 15, free: false }), "Render for 15 credits");
});

test("the Templates box offers the end card only when the server prices it, and adding it does not rename the reel", () => {
  const box = readFileSync(new URL("../src/components/MotionTemplatesModal.jsx", import.meta.url), "utf8");
  assert.match(box, /config\.endCard && \["endcard", "End card"\]/);
  assert.match(box, /<EndCardForm /);
  assert.match(readFileSync(new URL("../src/components/EndCardForm.jsx", import.meta.url), "utf8"), /onAdd\(\{ \.\.\.job, headline: "", endCard: true \}\)/);
});
