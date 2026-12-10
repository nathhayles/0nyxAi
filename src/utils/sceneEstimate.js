// The Create page's scene count before the script is analysed. It follows the
// backend's lib/sceneCount.js; credits come from the backend itself
// (POST /api/kling/estimate-script), so no prices are worked out here.

// "Scene N:" at the start of a line (any case, optional leading
// whitespace) -- the same rule as the backend's lib/sceneMarkers.js. "the
// scene 2 lighting" inside a sentence is not a marker.
const SCENE_MARKER_RE = /^[ \t]*scene[ \t]*\d+[ \t]*:/gim;
const SPEAKER_LABEL_RE = /@[A-Za-z0-9_]+:\s*/g;
const WORDS_PER_MINUTE = 130;
const SECONDS_PER_SCENE = 6.5;
const SINGLE_SCENE_UNDER_WORDS = 15;
export const MAX_PIPELINE_SCENES = 50;
export const WRITTEN_SCENE_OPTIONS = [1, 2, 3, 4, 5, 6];
export const DEFAULT_WRITTEN_SCENES = 2;

// The scene blocks of a script: the text after each marker, up to the next
// one. [] when the script has no markers.
export function splitByMarkers(script) {
  const text = String(script || "");
  const starts = [...text.matchAll(SCENE_MARKER_RE)].map((m) => ({ at: m.index, end: m.index + m[0].length }));
  return starts.map((s, i) => text.slice(s.end, i + 1 < starts.length ? starts[i + 1].at : text.length).trim());
}

// writingMode "write" (Write it for me): the picked length. "verbatim" (Use my
// exact words): 1 scene under 15 words, else about one per 6.5s. Markers win.
export function estimateSceneCount(script, { writingMode = "write", sceneCount = DEFAULT_WRITTEN_SCENES } = {}) {
  const marked = splitByMarkers(script).length;
  if (marked) return Math.min(MAX_PIPELINE_SCENES, marked);
  if (writingMode !== "verbatim") return sceneCount;
  const words = String(script || "").replace(SPEAKER_LABEL_RE, " ").split(/\s+/).filter(Boolean).length;
  if (words < SINGLE_SCENE_UNDER_WORDS) return 1;
  return Math.min(MAX_PIPELINE_SCENES, Math.max(1, Math.round(((words / WORDS_PER_MINUTE) * 60) / SECONDS_PER_SCENE)));
}

// The toggle Create selects by itself: a full script (Scene markers, or 50
// words or more, as the backend counts them) keeps its own words.
export function defaultWritingMode(script) {
  const words = String(script || "").trim().split(/\s+/).length;
  return splitByMarkers(script).length || words >= 50 ? "verbatim" : "write";
}

// `choice` is the user's click: { mode, over: the default it replaced }. It
// holds while that default does, so pasting a full script selects exact words
// again.
export function writingModeFor(script, choice = null) {
  const auto = defaultWritingMode(script);
  return choice?.over === auto ? choice.mode : auto;
}
