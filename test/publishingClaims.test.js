import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// TikTok and Instagram publishing aren't approved yet; YouTube and LinkedIn are.
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\s+/g, " ");
const help = read("../public/help.html");
const influencer = read("../src/pages/LearnInfluencerContent.jsx");
const branding = read("../src/pages/LearnMarketingBranding.jsx");

test("TikTok and Instagram publishing is described as coming soon", () => {
  for (const page of [help, influencer, branding]) assert.match(page, /coming soon/i);
  assert.doesNotMatch(influencer, /publish directly to TikTok|Publish to TikTok|publishing on TikTok|connect your TikTok/i);
  assert.doesNotMatch(help, /LinkedIn, YouTube, Instagram and TikTok/);
  assert.doesNotMatch(branding, /declaration for TikTok and other platforms/);
});

test("the help page quotes no flat price per AI scene", () => {
  assert.doesNotMatch(help, /AI scene uses \d+ credits/);
  assert.match(help, /varies by model, length and resolution/);
});
