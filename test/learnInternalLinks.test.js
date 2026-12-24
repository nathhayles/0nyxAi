// Run with: npm test
// The seven Learn pages Search Console reported as not indexed each need real inbound links from other Learn pages,
// and the homepage's Guides section must link to all of them. Counts links written as <Link to="/learn/..."> in the
// page sources (they render as real <a href> tags, and scripts/prerender-body.mjs puts them in the built HTML).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { homeGuides } from "../src/data/homeGuides.js";
import { learnPages } from "../src/data/learnPagesSeo.js";

const TARGETS = ["kling-prompting", "camera-glossary", "character-consistency", "historical-cinematic", "editor-tools", "choosing-a-model", "music-promotion"];
const dir = new URL("../src/pages/", import.meta.url);
const learnFiles = fs.readdirSync(dir).filter((f) => /^Learn[A-Z].*\.jsx$/.test(f) && f !== "Learn.jsx");
const src = Object.fromEntries(learnFiles.map((f) => [f, fs.readFileSync(new URL(f, dir), "utf8")]));
const own = (slug) => learnFiles.find((f) => src[f].includes(`"/learn/${slug}"`) && src[f].includes("seo={learnPages.find") && new RegExp(`p\\.path === "/learn/${slug}"`).test(src[f]));

for (const slug of TARGETS) {
  test(`/learn/${slug} has at least 3 inbound links from other Learn pages`, () => {
    const me = own(slug);
    assert.ok(me, `page component for ${slug}`);
    const from = learnFiles.filter((f) => f !== me && new RegExp(`<Link to="/learn/${slug}"`).test(src[f]));
    assert.ok(from.length >= 3, `${slug}: ${from.length} inbound (${from.join(", ")})`);
  });
}

test("the homepage Guides section links to all seven pages, with each guide's own title", () => {
  assert.deepEqual(homeGuides.map((g) => g.path).sort(), TARGETS.map((s) => `/learn/${s}`).sort());
  for (const g of homeGuides) assert.equal(g.title, learnPages.find((p) => p.path === g.path).title);
  const landing = fs.readFileSync(new URL("../src/pages/LandingPage.jsx", import.meta.url), "utf8");
  assert.match(landing, /homeGuides\.map/);
  assert.match(landing, /<Link to=\{g\.path\}>\{g\.title\}<\/Link>/);
});
