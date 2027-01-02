import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HELP_VIDEOS } from "../src/utils/helpVideos.js";
import { setHelpHighlight } from "../src/utils/helpHighlight.js";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
const root = () => { const at = new Set(); return { setAttribute: (n) => at.add(n), removeAttribute: (n) => at.delete(n), has: (n) => at.has(n) }; };

test("every help video has a title, a file and a still under help/tutorials/", () => {
  assert.deepEqual(Object.keys(HELP_VIDEOS).sort(), ["audioToVideo", "broll", "campaign", "captions", "characters", "colorGrade", "create", "dashboard", "export", "heygen", "kling", "lyria", "music", "nameStrip", "narration", "pptToVideo", "screenRecorder", "sequencer", "stickman", "templates", "urlToVideo", "videoToReel", "viralHooks", "voiceover", "webcamRecorder"]);
  for (const topic of Object.keys(HELP_VIDEOS)) assert.match(src("components/HelpTooltip.jsx"), new RegExp(`^  ${topic}: \\{`, "m"), topic);
  for (const list of Object.values(HELP_VIDEOS)) for (const v of list) {
    assert.ok(v.title);
    assert.match(v.src, /^https:\/\/pub-[0-9a-f]+\.r2\.dev\/help\/tutorials\/[a-z0-9-]+\.mp4$/);
    assert.equal(v.poster, v.src.replace(/\.mp4$/, ".jpg"));
  }
});

test("Templates lists the general video first, then the Hook card one, which the learn page shows in its own section", () => {
  const [general, hook, ...rest] = HELP_VIDEOS.templates;
  assert.equal(general.title, "How to use Templates");
  assert.equal(hook.title, "How to use the Hook card");
  assert.match(hook.src, /\/help\/tutorials\/hook-card\.mp4$/);
  assert.equal(rest.length, 0);
  const page = src("pages/LearnTemplates.jsx");
  const section = page.slice(page.indexOf(">Hook card</h2>"), page.indexOf(">End card</h2>"));
  assert.match(section, /<TutorialVideo video=\{hookVideo\}/);
  assert.match(page.slice(0, page.indexOf("Where to find them")), /<TutorialVideo video=\{generalVideo\}/);
  assert.match(page, /you can check a free preview before you pay/);
  assert.doesNotMatch(page, /looks the way the preview showed it/);
});

test("Help highlighting is one mark on the page, put on and taken off", () => {
  const r = root();
  setHelpHighlight(true, r); assert.ok(r.has("data-help-on"));
  setHelpHighlight(false, r); assert.ok(!r.has("data-help-on"));
});

test("a video is not downloaded or started until played, and the pop-up sits above the Templates box", () => {
  const tip = src("components/HelpTooltip.jsx");
  assert.match(tip, /preload="none"/);
  assert.doesNotMatch(tip, /autoPlay/);
  assert.match(tip, /createPortal\(/);
  const box = Number(/zIndex: (\d+)/.exec(src("components/MotionTemplatesModal.jsx"))[1]);
  assert.ok(Number(/zIndex: (\d+)/.exec(tip)[1]) > box);
});

test("the new (?) buttons are in the two panels, and the editor's Help button drives the highlight and drops it on leaving", () => {
  assert.match(src("components/StoryReelForm.jsx"), /<HelpTooltip topic="stickman" \/>/);
  assert.match(src("components/MotionTemplatesModal.jsx"), /<HelpTooltip topic="templates" \/>/);
  const editor = src("pages/EditorV2.jsx");
  assert.match(editor, /aria-pressed=\{helpOn\}/);
  assert.match(editor, /return \(\) => setHelpHighlight\(false\)/);
  assert.match(src("styles/onyx.css"), /html\[data-help-on\]/);
});
