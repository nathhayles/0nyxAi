// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  REPORT_REASONS, REPORT_PREFIX, isGeneratedMediaUrl, isGeneratedVoiceoverUrl, sceneMediaIsAiGenerated, buildReportPayload,
} from "../src/utils/reportOutput.js";

const R2 = "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev";
const UUID = "3f2b8c1e-9a4d-4e7f-b1c2-0d9e8f7a6b5c";

test("must match: every AI generator's storage key", () => {
  for (const u of [
    `${R2}/kling_abc123.mp4`,                         // Kling / Wan / Veo / upscale
    `${R2}/kling_abc.mp4?x=1`,
    `${R2}/kling_remirror_77.mp4`,                    // re-mirrored video
    `${R2}/lipsync_t1.mp4`,                           // Sync.so
    `${R2}/heygen/avatar_5994423c.mp4`,               // HeyGen, R2 copy
    `${R2}/presenter/presenter_a1b2.mp4`,             // talking presenter
    `${R2}/music/${UUID}.mp3`,                        // Suno / Lyria / MiniMax
    `${R2}/music/${UUID.toUpperCase()}.mp3#t=3`,
    `${R2}/music_remirror_${UUID}.mp3`,               // re-mirrored Lyria
    `${R2}/startframes/startframe_s1.jpg`,            // Seedream / Nano Banana
    `${R2}/startframes/startframe_s1.png`,
    "https://files2.heygen.ai/aws_pacific/avatar_tmp/abc/0123456789abcdef0123456789abcdef.mp4?Expires=1", // HeyGen, not mirrored
    "https://resource.heygen.com/video/x.mp4",
  ]) {
    assert.equal(isGeneratedMediaUrl(u), true, u);
  }
});

test("must not match: user files, renders, ffmpeg grabs, speech, stems, stock, unsafe provider hosts", () => {
  for (const u of [
    `${R2}/uploads/u1/video/clip.mp4`,
    `${R2}/uploads/u1/video/kling_clip.mov`,
    `${R2}/renders/job1.mp4`,
    `${R2}/reframe360/job1.mp4`,
    `${R2}/frame_s1.jpg`, `${R2}/thumb_s1.jpg`, `${R2}/firstframe_s1.jpg`, `${R2}/charref_s1.jpg`,
    `${R2}/presenter/thumb_s1.jpg`, `${R2}/presenter/audio_s1.mp3`,
    `${R2}/tts/tts_1_google.mp3`,
    `${R2}/voice-previews/google/en-US-Chirp3-HD-Aoede.mp3`,
    `${R2}/fadr-stems/u1/task_vocals.mp3`,
    `${R2}/music/rap_9.mp3`,                          // only a temp file name, never stored
    `${R2}/music/stock-track.mp3`,
    `${R2}/music/${UUID}.wav`,
    "https://v3.fal.media/files/rabbit/x.mp4",        // upscaled user footage can live here
    "https://fal.media/files/x.mp4",
    "https://d1q70pf5vjeyhc.cloudfront.net/wavespeed/x.mp4",
    "https://static.wavespeed.ai/x.mp4",
    "https://notheygen.ai/x.mp4",
    "https://videos.pexels.com/video-files/1/1.mp4",
    "", null, undefined,
  ]) {
    assert.equal(isGeneratedMediaUrl(u), false, String(u));
  }
});

test("voiceover: generated TTS files only", () => {
  for (const u of [`${R2}/tts/tts_1_google.mp3`, `${R2}/tts/tts_multispeaker_1_s1.mp3`, `${R2}/tts/tts_brand_1_s1_openai.mp3`, `${R2}/tts/tts_presenter_ab12.mp3?v=2`]) {
    assert.equal(isGeneratedVoiceoverUrl(u), true, u);
  }
  for (const u of [`${R2}/voice-previews/google/x.mp3`, `${R2}/uploads/u1/audio/my_voice.mp3`, `${R2}/uploads/u1/audio/tts_mine.mp3`, `${R2}/music/${UUID}.mp3`, "", null]) {
    assert.equal(isGeneratedVoiceoverUrl(u), false, String(u));
  }
});

test("scene flag only counts while the scene still shows the generated URL", () => {
  const ai = "https://v3.fal.media/files/x/gen.mp4"; // a generation whose R2 copy failed
  assert.equal(sceneMediaIsAiGenerated({ mediaUrl: ai, isAiGenerated: true, aiMediaUrl: ai }), true);
  // swapped for the user's own upload: old flag left behind by the swap path
  assert.equal(sceneMediaIsAiGenerated({ mediaUrl: `${R2}/uploads/u1/video/mine.mp4`, isAiGenerated: true, aiMediaUrl: ai }), false);
  // older reels: flag without a recorded URL never counts on its own
  assert.equal(sceneMediaIsAiGenerated({ mediaUrl: `${R2}/uploads/u1/video/mine.mp4`, isAiGenerated: true }), false);
  // URL alone is enough, flag or not
  assert.equal(sceneMediaIsAiGenerated({ url: `${R2}/kling_1.mp4` }), true);
  assert.equal(sceneMediaIsAiGenerated({ mediaUrl: "", isAiGenerated: true, aiMediaUrl: "" }), false);
  assert.equal(sceneMediaIsAiGenerated(null), false);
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
