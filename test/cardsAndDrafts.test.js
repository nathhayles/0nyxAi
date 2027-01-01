import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isTemplateCard } from "../src/utils/templateCard.js";
import { isVideoUrl } from "../src/utils/mediaKind.js";
import { learnPages, draftLearnPages } from "../src/data/learnPagesSeo.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const url = "https://cdn.example/motion-templates/u/template_1.mp4";

test("hook and end cards are told apart from other scenes", () => {
  assert.equal(isTemplateCard({ hookCard: true }), true);
  assert.equal(isTemplateCard({ endCard: true }), true);
  assert.equal(isTemplateCard({ label: "Template", duration: 2.5, mediaUrl: url }), true);   // added before cards were marked
  assert.equal(isTemplateCard({ label: "Template", duration: 7.2, mediaUrl: url }), false);  // a product promo
  assert.equal(isTemplateCard({ label: "Template", duration: 2.5, mediaUrl: "https://x/v.mp4" }), false);
  assert.equal(isTemplateCard({ label: "Scene 1", duration: 2.5, mediaUrl: url }), false);
});

test("a card's scene panel has no Generate button, model picker or price", () => {
  const panel = read("../src/components/StoryboardPanel.jsx");
  assert.match(panel, /!card && sc\.id === shownId && !isPresenter/);
  assert.match(panel, /\{!card && modelPicker\}/);
  assert.match(panel, /\{!card && !isStock && ambF\.regenerate && \(\s*<button/);
  assert.match(read("../src/pages/EditorV2.jsx"), /job\.endCard \? \{ endCard: true \}/);
  assert.match(read("../src/pages/EditorV2.jsx"), /scene\?\.endCard \? \{ endCard: true \}/);
});

test("a video address is recognised, so it is not shown as a picture", () => {
  for (const u of ["https://x/a.mp4", "https://x/a.MOV?sig=1", "/storage/a.webm#t=1"]) assert.equal(isVideoUrl(u), true, u);
  for (const u of ["https://x/a.jpg", "https://x/mp4/a.png", "", null]) assert.equal(isVideoUrl(u), false, String(u));
});

test("the stick man and Templates guides are published: listed, indexable and routed", () => {
  assert.deepEqual(draftLearnPages, []);
  for (const path of ["/learn/stick-man-reels", "/learn/templates"]) {
    const p = learnPages.find((x) => x.path === path);
    assert.ok(p?.title && p.description && !p.noindex, path);
    assert.ok(read("../src/App.jsx").includes(`path="${path}"`), path);
    assert.ok(read("../src/pages/Learn.jsx").includes(`to: "${path}"`), path);
  }
  assert.match(read("../src/pages/LearnTemplates.jsx"), /HELP_VIDEOS\.templates/);
  assert.match(read("../src/pages/LearnStickManReels.jsx"), /HELP_VIDEOS\.stickman/);
});
