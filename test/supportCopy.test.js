import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SECTIONS } from "../src/data/supportSections.js";
import { parseBrandLimit } from "../src/utils/brandLimit.js";
import { AI_SCENE_FROM } from "../src/data/creditPrices.js";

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

// The other places these claims appear.
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\s+/g, " ");

test("no stale price or claim elsewhere", () => {
  const stale = {
    "src/pages/PricingPage.jsx": /75-149|3 credits\/scene|cost:"10 credits"/,
    "src/components/AvatarPanel.jsx": /40 credits per minute/,
    "src/components/HelpTooltip.jsx": /18–150|3 credits per scene|10 credits(?! per reel)|OpenAI|2 track options|Score My Reel|Instagram, YouTube/,
    "src/pages/Music.jsx": /Generate Track — 10 credits/,
    "src/pages/Account.jsx": /10 credits\/min/,
    "src/components/BrandingPanel.jsx": /uses? credits per scene/,
    "src/components/VoiceOverPanel.jsx": /speak any language/,
    "src/components/SupportPanel.jsx": /~8 credits per separation|YouTube, TikTok, Instagram, LinkedIn/,
    "src/pages/Review.jsx": /post to TikTok/,
    "src/pages/ContentPlan.jsx": /free_for_plan|Free for your plan/,
  };
  for (const [file, pattern] of Object.entries(stale)) assert.doesNotMatch(read(file), pattern, file);
});

test("page descriptions don't promise Instagram or TikTok posting", () => {
  for (const file of ["index.html", "public/manifest.json", "scripts/prerender-seo.js", "src/data/staticPagesSeo.js"]) {
    assert.doesNotMatch(read(file), /auto-posting to [^."]*(Instagram|TikTok)/i, file);
  }
  assert.match(read("index.html"), /TikTok (&amp;|&|and) Instagram coming soon/);
});

test("an unlimited brand limit is Infinity, so the page shows ∞ and never blocks", () => {
  assert.equal(parseBrandLimit("unlimited"), Infinity);
  assert.equal(parseBrandLimit(1), 1);
  assert.equal(parseBrandLimit(undefined), 1);
  assert.ok(!(50 >= parseBrandLimit("unlimited")));
  assert.match(read("src/pages/Account.jsx"), /setBrandLimit\(parseBrandLimit\(d\.limit\)\)/);
});

test("pricing quotes the cheapest scene as 'From N credits'", () => {
  assert.equal(AI_SCENE_FROM, 8);
  assert.match(read("src/pages/PricingPage.jsx"), /feature:"AI Video Scene", cost:`From \$\{AI_SCENE_FROM\} credits`, note:"By model, length and resolution; shown before you generate"/);
});
