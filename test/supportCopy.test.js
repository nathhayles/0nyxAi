import { test } from "node:test";
import assert from "node:assert/strict";
import { SECTIONS } from "../src/data/supportSections.js";

// The /support page. Prices and platforms must match what the backend does.
const items = SECTIONS.flatMap((s) => s.items);
const all = items.map((i) => `${i.q} ${i.a}`).join("\n");
const answer = (q) => items.find((i) => i.q === q)?.a || "";

test("prices", () => {
  assert.match(all, /1\.5 credits per 100 characters \(about 12 per minute\)/);
  assert.match(all, /music costs 15 credits per song/i);
  assert.match(all, /hooks cost 2 credits/i);
  assert.match(all, /caption costs 1 credit/i);
  assert.match(all, /2 credits per post/);
  assert.match(all, /varies by model, length and resolution/);
  assert.doesNotMatch(all, /3 credits per scene|10 credits per song/);
});

test("only models in the picker are quoted, with today's ranges", () => {
  assert.doesNotMatch(all, /Wan 2\.5|Wan 2\.7|Vidu|Seedance 2\.0|10-second maximum/);
  const cost = answer("How much does AI video generation cost?");
  for (const range of ["14-1197", "46-227", "107-213", "8-48", "110-1845", "43-320"]) assert.ok(cost.includes(range), range);
});

test("YouTube and LinkedIn publish; TikTok and Instagram are coming soon", () => {
  assert.match(answer("Which platforms can I publish to?"), /^YouTube and LinkedIn\. TikTok and Instagram publishing are coming soon\./);
  assert.doesNotMatch(all, /publish to Instagram, YouTube|Instagram, YouTube, and LinkedIn|connections are account-wide|ready for publishing/);
});

// The native apps drop any answer mentioning an add-on (Support.jsx), so the
// platform answer mustn't.
test("the platform answer survives in the apps", () => {
  assert.doesNotMatch(answer("Which platforms can I publish to?"), /add-on|\$\d|pricing/i);
});

test("nothing retired is offered", () => {
  assert.doesNotMatch(all, /OpenAI|speak any language|motion ref|style ref|Pro\/Agency/i);
});
