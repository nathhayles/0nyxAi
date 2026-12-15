// Run with: npm test
// AI Studio tile: what to draw for a saved item. 20 of the 29 real rows have the VIDEO's own address as their thumbnail,
// which an <img> cannot show (a broken-image icon); those draw a frame of the video instead.
import { test } from "node:test";
import assert from "node:assert/strict";
import { aiThumbSource } from "../src/utils/aiStudioThumb.js";

const R2 = "https://pub.r2.dev";
test("a real image thumbnail is used as an image", () => {
  assert.deepEqual(aiThumbSource({ url: `${R2}/a.mp4`, thumbnail: `${R2}/thumb_a.jpg`, mediaType: "video" }), { kind: "image", src: `${R2}/thumb_a.jpg` });
});
test("a thumbnail that is the video itself draws a frame of the video, not a broken image", () => {
  assert.deepEqual(aiThumbSource({ url: `${R2}/a.mp4`, thumbnail: `${R2}/a.mp4`, mediaType: "video" }), { kind: "video", src: `${R2}/a.mp4#t=0.1` });
});
test("a thumbnail that is some other video file does the same (webm, mov, m4v, query strings)", () => {
  for (const ext of ["webm", "mov", "m4v", "mp4?x=1"]) assert.equal(aiThumbSource({ url: `${R2}/a.mp4`, thumbnail: `${R2}/b.${ext}`, mediaType: "video" }).kind, "video", ext);
});
test("no thumbnail at all: a frame of the video", () => {
  assert.equal(aiThumbSource({ url: `${R2}/a.mp4`, thumbnail: null, mediaType: "video" }).kind, "video");
  assert.equal(aiThumbSource({ url: `${R2}/a.mp4`, mediaType: "video" }).kind, "video");
});
test("an image item uses its own image", () => {
  assert.deepEqual(aiThumbSource({ url: `${R2}/p.png`, thumbnail: `${R2}/p.png`, mediaType: "image" }), { kind: "image", src: `${R2}/p.png` });
});
test("a video whose file type is not in the address (e.g. a provider link) is still treated by its mediaType", () => {
  assert.equal(aiThumbSource({ url: "https://api.sync.so/v1/x", thumbnail: "https://api.sync.so/v1/x", mediaType: "video" }).kind, "video");
});
test("nothing usable: placeholder", () => {
  assert.deepEqual(aiThumbSource({}), { kind: "none", src: "" });
  assert.deepEqual(aiThumbSource(null), { kind: "none", src: "" });
});
test("failed=true (the image did not load) falls back to the video frame, then to the placeholder", () => {
  assert.equal(aiThumbSource({ url: `${R2}/a.mp4`, thumbnail: `${R2}/gone.jpg`, mediaType: "video" }, { imageFailed: true }).kind, "video");
  assert.equal(aiThumbSource({ url: `${R2}/p.png`, thumbnail: `${R2}/p.png`, mediaType: "image" }, { imageFailed: true }).kind, "none");
  assert.equal(aiThumbSource({ url: `${R2}/a.mp4`, thumbnail: `${R2}/a.mp4`, mediaType: "video" }, { imageFailed: true, videoFailed: true }).kind, "none");
});
