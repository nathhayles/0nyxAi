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

// Storage keys our generators write (backend: routes/kling.js kling_<id>.mp4,
// lib/syncLipSync.js lipsync_<id>.mp4, lib/heygenMirror.js
// heygen/avatar_<id>.mp4, routes/music.js rap_<id>.mp3).
const GENERATED_MEDIA_RE = /\/(kling_[^/]+\.mp4|lipsync_[^/]+\.mp4|heygen\/avatar_[^/]+\.mp4|rap_[^/]+\.mp3)(\?|$)/i;

export function isGeneratedMediaUrl(url) {
  return typeof url === "string" && GENERATED_MEDIA_RE.test(url);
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
