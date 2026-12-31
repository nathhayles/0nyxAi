import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { musicToNewEnd } from "../src/utils/musicToNewEnd.js";
import { timelineReducer } from "../src/reducers/timelineReducer.js";

const music = (over = {}) => ({ id: "m1", startTime: 0, trimStart: 0, trimEnd: 8, duration: 8, sourceDuration: 8, fadeOut: true, ...over });
const tracks = (clip) => [{ key: "video", clips: [] }, { key: "music", clips: clip ? [clip] : [] }];

test("music that ran to the old end is stretched to the new end, and keeps its fade-out there", () => {
  const change = musicToNewEnd(tracks(music()), 8, 10.5);
  assert.deepEqual(change, { clipId: "m1", changes: { trimEnd: 10.5, duration: 10.5, sourceDuration: 10.5 } });
  const after = timelineReducer({ tracks: tracks(music()) }, { type: "UPDATE_CLIP", ...change }).tracks[1].clips[0];
  assert.deepEqual([after.trimEnd - after.trimStart, after.fadeOut], [10.5, true]);
});

test("a clip that starts late or is trimmed into the file is stretched by where it ends on the timeline", () => {
  const change = musicToNewEnd(tracks(music({ startTime: 2, trimStart: 30, trimEnd: 36, duration: 6, sourceDuration: 172 })), 8, 10.5);
  assert.deepEqual(change.changes, { trimEnd: 38.5, duration: 8.5, sourceDuration: 172 });
});

test("a deliberately early stop, music already long enough, and no music are all left alone", () => {
  assert.equal(musicToNewEnd(tracks(music({ trimEnd: 6, duration: 6 })), 8, 10.5), null);
  assert.equal(musicToNewEnd(tracks(music({ trimEnd: 20, duration: 20 })), 8, 10.5), null);
  assert.equal(musicToNewEnd(tracks(null), 8, 10.5), null);
  assert.equal(musicToNewEnd([], 8, 10.5), null);
});

test("an end that is a rounding step short of the old end still counts", () => {
  assert.ok(musicToNewEnd(tracks(music({ trimEnd: 7.98, duration: 7.98 })), 8, 10.5));
});

test("only the end card asks for it", () => {
  const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
  assert.match(src("components/EndCardForm.jsx"), /endCard: true/);
  assert.match(src("pages/EditorV2.jsx"), /job\.endCard && musicToNewEnd\(tracks, startTime, startTime \+ seconds\)/);
});
