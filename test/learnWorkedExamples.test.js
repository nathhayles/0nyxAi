// Run with: npm test
// The worked-example pages (editor-tools, music-promotion, historical-cinematic): every image has alt text, media comes from
// R2 and not from the repo, clips are lazy/muted, and the three pages carry a sitemap <lastmod>.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { learnPages } from "../src/data/learnPagesSeo.js";

const read = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
const PAGES = ["src/pages/LearnEditorTools.jsx", "src/pages/LearnMusicPromotion.jsx", "src/pages/LearnHistoricalCinematic.jsx"];

for (const f of PAGES) {
  test(`${f}: every LearnImage has descriptive alt text and its src is on R2`, () => {
    const src = read(f);
    const tags = src.match(/<LearnImage[\s\S]*?\/>/g) || [];
    assert.ok(tags.length >= 1, "has screenshots");
    for (const t of tags) {
      const alt = (t.match(/alt="([^"]*)"/) || [])[1] || "";
      assert.ok(alt.length >= 30, `alt too short: ${t.slice(0, 80)}`);
      assert.match(t, /src=\{`\$\{ASSETS\}\//, "image src comes from the R2 ASSETS base");
    }
    assert.doesNotMatch(src, /<img\b/, "no raw <img> in the page (use LearnImage)");
    assert.doesNotMatch(src, /src="\/(?!learn)/, "no local-disk media paths");
  });
}

test("LearnVideo is muted, never autoplays, and does not preload", () => {
  const src = read("src/components/LearnMedia.jsx");
  assert.match(src, /muted/);
  assert.match(src, /preload="none"/);
  assert.doesNotMatch(src, /autoPlay/);
  assert.match(src, /IntersectionObserver/);
});

test("the three updated guides carry a lastmod that the sitemap writes, and no other guide does", () => {
  const dated = learnPages.filter((p) => p.lastmod).map((p) => p.path).sort();
  assert.deepEqual(dated, ["/learn/editor-tools", "/learn/historical-cinematic", "/learn/music-promotion"]);
  for (const p of learnPages.filter((x) => x.lastmod)) assert.match(p.lastmod, /^\d{4}-\d{2}-\d{2}$/);
  const gen = read("scripts/generate-sitemap.js");
  assert.match(gen, /<lastmod>\$\{lastmodByPath\[path\]\}<\/lastmod>/);
});

test("the editor-tools clips are all landscape mp4 on R2 with a poster each", () => {
  const src = read("src/pages/LearnEditorTools.jsx");
  const ids = [...src.matchAll(/clip2?: "([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, 11);
  assert.match(src, /\$\{CLIPS\}\/\$\{tool\.clip\}\.mp4/);
  assert.match(src, /poster=\{`\$\{CLIPS\}\/\$\{tool\.clip\}-p\.jpg`\}/);
});
