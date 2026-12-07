// "Report this output" for AI-generated media (Google Play's AI-generated
// content policy: users must be able to report offensive AI output inside the
// app). Reports go to the existing feedback endpoint (POST /api/feedback,
// category "general" -- the table's CHECK only allows bug/feature/general),
// with the item id, kind and reason in the message so triage can find it.
// Pure, so it's unit-tested (test/reportOutput.test.js).

export const REPORT_REASONS = Object.freeze([
  { id: "sexual", label: "Sexual or nude content" },
  { id: "violent", label: "Violent or graphic" },
  { id: "hateful", label: "Hateful or harassing" },
  { id: "real_person", label: "Depicts a real person without consent" },
  { id: "harmful", label: "Dangerous or illegal" },
  { id: "other", label: "Something else" },
]);

export const REPORT_PREFIX = "[AI output report]";
const MAX_DETAILS = 1000;

// R2 storage keys only our AI generators write (backend):
//   kling_<id>.mp4             routes/kling.js -- every video model (Kling,
//                              Wan, Veo), upscales (downloadToR2), and
//                              kling_remirror_<id>.mp4 re-mirrors
//   lipsync_<id>.mp4           lib/syncLipSync.js (Sync.so)
//   heygen/avatar_<id>.mp4     lib/heygenMirror.js (HeyGen avatar)
//   presenter/presenter_<id>.mp4  routes/presenter.js (talking presenter)
//   music/<uuid>.mp3           routes/music.js (Suno, Lyria, MiniMax/AI Rapper)
//   music_remirror_<id>.mp3    routes/kling.js re-mirror of Lyria tracks
//   startframes/startframe_<id>.<ext>  lib/startFrame.js (Seedream, Nano Banana)
// Deliberately NOT here: uploads/, renders/, reframe360/, frame_/thumb_/
// firstframe_/charref_ (ffmpeg grabs), presenter/thumb_, presenter/audio_,
// fadr-stems/ (the user's own audio, split), voice-previews/, and tts/ (see
// isGeneratedVoiceoverUrl -- only for the VoiceOver panel).
const GENERATED_KEY_RE = new RegExp(
  "/(" + [
    "kling_[^/?#]+\\.mp4",
    "lipsync_[^/?#]+\\.mp4",
    "heygen/avatar_[^/?#]+\\.mp4",
    "presenter/presenter_[^/?#]+\\.mp4",
    "music/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.mp3",
    "music_remirror_[^/?#]+\\.mp3",
    "startframes/startframe_[^/?#]+\\.(?:jpe?g|png|webp)",
  ].join("|") + ")([?#]|$)",
  "i"
);

// Provider hosts whose files are only ever AI output. HeyGen: we only ever
// get back avatar videos it generated (a stored job keeps its URL when the R2
// copy fails). fal.media and WaveSpeed are NOT here on purpose: the video
// upscaler sends the user's own footage through them, and a failed R2 copy
// leaves that upscaled user footage on the provider's URL.
const GENERATED_HOST_RE = /^https:\/\/([a-z0-9-]+\.)*heygen\.(ai|com)\//i;

export function isGeneratedMediaUrl(url) {
  return typeof url === "string" && (GENERATED_KEY_RE.test(url) || GENERATED_HOST_RE.test(url));
}

// A scene's own media. isAiGenerated only counts while the scene still shows
// the exact URL that was generated (aiMediaUrl): swapping in an upload, a
// library file or stock footage through any path leaves the old flag behind
// otherwise, and the user's own clip would be offered as an AI output.
export function sceneMediaIsAiGenerated(scene) {
  if (!scene) return false;
  const url = scene.mediaUrl || scene.url || "";
  if (!url) return false;
  if (isGeneratedMediaUrl(url)) return true;
  return scene.isAiGenerated === true && !!scene.aiMediaUrl && scene.aiMediaUrl === url;
}

// Generated speech: every TTS path writes tts/tts_<…>.mp3 (routes/tts.mjs,
// lib/sceneDefaults.js, lib/brandApply.js, routes/presenter.js). Voice
// samples live under voice-previews/, and a user's own audio dropped on the
// voice track keeps its uploads/ URL, so neither matches.
const GENERATED_TTS_RE = /\/tts\/tts_[^/?#]+\.mp3([?#]|$)/i;

export function isGeneratedVoiceoverUrl(url) {
  return typeof url === "string" && GENERATED_TTS_RE.test(url);
}

// -> { message, category: "general" } for POST /api/feedback, or null when
// the reason isn't one of REPORT_REASONS.
export function buildReportPayload({ itemId, kind, url, reason, details }) {
  if (!REPORT_REASONS.some((r) => r.id === reason)) return null;
  const extra = String(details || "").trim().slice(0, MAX_DETAILS);
  const lines = [
    `${REPORT_PREFIX} reason=${reason}`,
    `item=${itemId ?? "unknown"} kind=${kind || "media"}`,
    url ? `url=${url}` : null,
    extra ? `details: ${extra}` : null,
  ].filter(Boolean);
  return { message: lines.join("\n"), category: "general" };
}
