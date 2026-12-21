// Mirrors the backend's stripNarrationTags and stripScriptMarkers (lib/resolveTaggedEntities.js in
// 0nyxAi-backend) -- keep the regexes identical. Cleans tag syntax out of
// narration before it's displayed as a caption (the export's burned-in
// captions use the backend copy):
//   - "@Name:" speaker labels are removed entirely ("@Opal: Hello" -> "Hello")
//   - inline "@Name" mentions keep the name ("Welcome @Opal!" -> "Welcome Opal!")
// Capture group instead of a lookbehind for older mobile Safari; the
// preceding-char check leaves emails like a@b.com alone.
const SPEAKER_LABEL_TAG_RE = /(^|[^A-Za-z0-9_.])@[A-Za-z0-9_]+:/g;
const INLINE_MENTION_TAG_RE = /(^|[^A-Za-z0-9_.])@([A-Za-z0-9_]+)/g;

// Timing markers a pasted script carries, such as "**[00:00–00:07]**": they are
// not words, so they are never spoken, captioned or sent on as narration.
// Recognised: [m:ss] or [m:ss–m:ss] in square brackets, (m:ss–m:ss) in round
// brackets (a range only: "(10:30)" is left alone), and a bold **m:ss–m:ss**;
// each with an optional bold/underline wrapper and a trailing ":" or dash.
// Kept identical to the frontend copy (src/utils/narrationTags.js).
const TC_TIME = String.raw`\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?`;
const TC_DASH = String.raw`\s*(?:[-–—]|to)\s*`;
const TC_RANGE = `${TC_TIME}(?:${TC_DASH}${TC_TIME})?`;
const TC_RANGE_DASH = `${TC_TIME}${TC_DASH}${TC_TIME}`;
const TC_EMPH = String.raw`(?:\*{1,3}|__)?`;
const TIMECODE_MARKER_RE = new RegExp(
  `(?:${TC_EMPH}[ \\t]*(?:\\[[ \\t]*${TC_RANGE}[ \\t]*\\]|\\([ \\t]*${TC_RANGE_DASH}[ \\t]*\\))[ \\t]*${TC_EMPH}[ \\t]*[:\\-–—]?[ \\t]*${TC_EMPH}` +
  `|\\*{1,3}[ \\t]*${TC_RANGE_DASH}[ \\t]*\\*{1,3}[ \\t]*[:\\-–—]?)[ \\t]*`,
  "g"
);

// Removes the markers and nothing else (the script's own lines, spacing and
// punctuation stay): a marker between two words leaves one space.
export function stripScriptMarkers(text) {
  const src = String(text ?? "");
  return src.replace(TIMECODE_MARKER_RE, (match, offset) => {
    const before = src[offset - 1];
    const after = src[offset + match.length];
    return before && !/\s/.test(before) && after && !/\s/.test(after) ? " " : "";
  });
}

export function stripNarrationTags(text) {
  return stripScriptMarkers(String(text || ""))
    .replace(SPEAKER_LABEL_TAG_RE, "$1 ")
    .replace(INLINE_MENTION_TAG_RE, "$1$2")
    .replace(/[ \t]+([,.;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
