// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { REPORT_REASONS, REPORT_PREFIX, isGeneratedMediaUrl, buildReportPayload } from "../src/utils/reportOutput.js";

const R2 = "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev";

test("generated media is recognised by our generators' storage keys", () => {
  for (const u of [`${R2}/kling_abc123.mp4`, `${R2}/videos/kling_abc.mp4?x=1`, `${R2}/lipsync_t1.mp4`, `${R2}/heygen/avatar_5994423c.mp4`, `${R2}/music/rap_9.mp3`]) {
    assert.equal(isGeneratedMediaUrl(u), true, u);
  }
  for (const u of [`${R2}/uploads/u1/video/clip.mp4`, "https://videos.pexels.com/video-files/1/1.mp4", `${R2}/tts/tts_1_google.mp3`, "", null, undefined]) {
    assert.equal(isGeneratedMediaUrl(u), false, String(u));
  }
});

test("report payload: category general (the feedback table's allowed values), item id, kind, reason, url", () => {
  const p = buildReportPayload({ itemId: "scene:s1", kind: "scene_video", url: `${R2}/kling_x.mp4`, reason: "violent", details: "  too graphic  " });
  assert.equal(p.category, "general");
  assert.equal(p.message, `${REPORT_PREFIX} reason=violent\nitem=scene:s1 kind=scene_video\nurl=${R2}/kling_x.mp4\ndetails: too graphic`);
});

test("details are optional and capped at 1000 characters", () => {
  assert.equal(buildReportPayload({ itemId: "a", reason: "other" }).message, `${REPORT_PREFIX} reason=other\nitem=a kind=media`);
  const long = buildReportPayload({ itemId: "a", reason: "other", details: "x".repeat(5000) }).message;
  assert.ok(long.length < 1100);
});

test("an unknown or missing reason is refused (null), never sent", () => {
  assert.equal(buildReportPayload({ itemId: "a", reason: "nope" }), null);
  assert.equal(buildReportPayload({ itemId: "a" }), null);
  assert.ok(REPORT_REASONS.length >= 5);
});
