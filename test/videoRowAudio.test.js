// The VIDEO row's mute and volume control the clips' own sound, together with each scene's Clip Audio, in preview and export.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { sourceAudio, videoRow, keepRowSettings, applySourceAudio } from "../src/utils/videoRowAudio.js";
import { sourceAudioVolumeAt } from "../src/utils/clipTiming.js";

const row = (o = {}) => ({ key: "video", volume: 100, muted: false, clips: [], ...o });

test("an untouched row changes nothing", () => {
  assert.deepEqual(sourceAudio({}, row()), { sourceAudioVolume: 100, sourceAudioMuted: false });
  assert.deepEqual(sourceAudio({ sourceAudioVolume: 40, sourceAudioMuted: true }, undefined), { sourceAudioVolume: 40, sourceAudioMuted: true });
});
test("the row combines with the scene's Clip Audio: volumes multiply, either mute silences", () => {
  assert.deepEqual(sourceAudio({ sourceAudioVolume: 50 }, row({ volume: 50 })), { sourceAudioVolume: 25, sourceAudioMuted: false });
  assert.deepEqual(sourceAudio({ sourceAudioVolume: 80 }, row({ muted: true })), { sourceAudioVolume: 0, sourceAudioMuted: true });
  assert.equal(sourceAudio({ sourceAudioMuted: true }, row()).sourceAudioMuted, true);
});
test("the preview level is the same sum, with the clip's volume line on top", () => {
  assert.equal(sourceAudioVolumeAt({ sourceAudioVolume: 50 }, {}, 0, row({ volume: 35 })), 0.175);
  assert.equal(sourceAudioVolumeAt({}, {}, 0), 1);
  const el = {};
  applySourceAudio(el, {}, {}, 0, row({ muted: true }));
  assert.deepEqual([el.muted, el.volume], [true, 0]);
  applySourceAudio(el, { sourceAudioMuted: true }, {}, 0, row());
  assert.equal(el.muted, true);
  applySourceAudio(el, {}, {}, 0, row());
  assert.deepEqual([el.muted, el.volume], [false, 1]);
});
test("the row is found by its key, and keeps its settings when its clips are rebuilt", () => {
  const tracks = [{ key: "music", muted: true }, row({ volume: 20 })];
  assert.equal(videoRow(tracks).volume, 20);
  const kept = keepRowSettings(row({ clips: [{ id: "new" }] }), row({ muted: true, volume: 30 }));
  assert.deepEqual([kept.muted, kept.volume, kept.clips[0].id], [true, 30, "new"]);
});
const src = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
test("every export path and every preview path uses it", () => {
  for (const p of ["pages/EditorV2.jsx", "pages/Dashboard.jsx", "pages/Review.jsx"]) assert.match(src(p), /\.\.\.sourceAudio\(/, p);
  const editor = src("pages/EditorV2.jsx");
  assert.doesNotMatch(editor, /\.muted = (!!\w+\??\.sourceAudioMuted|upMuted)/, "no preview path sets mute from the scene alone");
  assert.doesNotMatch(editor, /sourceAudioVolumeAt\([^()]*, newPH\)/, "no level without the row");
  assert.match(editor, /keepRowSettings\(/);
});
test("the two headings of the stick man script sit in two columns", () => {
  const form = src("components/StoryReelForm.jsx");
  const style = /<div style=\{\{([^}]*)\}\}>\s*<span style=\{\{ flex: "2 1 300px" \}\}>Script \(edit anything\)/.exec(form)[1];
  assert.ok(style.indexOf("...label") < style.indexOf('display: "flex"'), "the label style must not undo the flex row");
});
