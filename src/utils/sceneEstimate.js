// The Create page Estimator's scene count and Talking presenter pricing,
// before the script is analysed. Everything here is a guess: the real split
// comes from POST /api/analyse, and with Talking presenter on the review
// screen shows the exact total before anything is charged.
//
// The scene count and narration split mirror the backend's
// lib/sceneCount.js: markers win; otherwise a script under 15 words is 1
// scene, else about one per 6.5s of narration at 130 words/min.

// "Scene N:" at the start of a line (any case, optional leading
// whitespace) -- the same rule the backend's /api/analyse uses to keep one
// scene per marker (lib/sceneMarkers.js). "the scene 2 lighting" inside a
// sentence is not a marker.
const SCENE_MARKER_RE = /^[ \t]*scene[ \t]*\d+[ \t]*:/gim;
const SECONDS_PER_SCENE = 6.5;
const SINGLE_SCENE_UNDER_WORDS = 15;
const SENTENCE_END_RE = /[.!?…]["'”’)\]]*$/;
const CLAUSE_END_RE = /[,;:—]$/;

// Same as the backend's (lib/resolveTaggedEntities.js TAG_RE, speaker labels
// "@Name: ", lib/sceneDefaults.js WORDS_PER_MINUTE).
const TAG_RE = /@([A-Za-z0-9_]+)/g;
const SPEAKER_LABEL_RE = /@[A-Za-z0-9_]+:\s*/g;
const WORDS_PER_MINUTE = 130;

// Mirrors lib/presenter.js: fal's rate x 1.33 markup / $0.01 per credit,
// billed seconds rounded up, 5s minimum, 15s maximum (a longer scene uses
// the video model instead).
const PRESENTER_USD_PER_SECOND = { "768P": 0.08, "480P": 0.05 };
const PRESENTER_MIN_SECONDS = 5;
const PRESENTER_MAX_SECONDS = 15;

function words(text) {
  return String(text || "").trim().split(/\s+/).filter(Boolean);
}

// The scene blocks of a script: the text after each marker, up to the next
// one. [] when the script has no markers.
export function splitByMarkers(script) {
  const text = String(script || "");
  const starts = [...text.matchAll(SCENE_MARKER_RE)].map((m) => ({ at: m.index, end: m.index + m[0].length }));
  return starts.map((s, i) => text.slice(s.end, i + 1 < starts.length ? starts[i + 1].at : text.length).trim());
}

const spokenWords = (text) => words(String(text || "").replace(SPEAKER_LABEL_RE, " "));

export function estimateSceneCount(script) {
  const marked = splitByMarkers(script).length;
  if (marked) return marked;
  const count = spokenWords(script).length;
  if (count < SINGLE_SCENE_UNDER_WORDS) return 1;
  return Math.max(1, Math.round(((count / WORDS_PER_MINUTE) * 60) / SECONDS_PER_SCENE));
}

// The script cut into `count` runs of words, at a sentence end (else a
// clause end) near each even split (backend splitNarration, without the
// speaker labels, which don't affect the price).
function splitNarration(script, count) {
  const all = spokenWords(script);
  const n = Math.max(1, Math.min(count, all.length));
  const reach = Math.floor(all.length / n / 2);
  const cuts = [0];
  for (let k = 1; k < n; k++) {
    const ideal = Math.round((k * all.length) / n);
    const min = cuts[k - 1] + 1;
    const max = all.length - (n - k);
    const near = [];
    for (let d = 0; d <= reach; d++) near.push(ideal - d, ideal + d);
    const find = (re) => near.find((c) => c >= min && c <= max && re.test(all[c - 1]));
    cuts.push(find(SENTENCE_END_RE) ?? find(CLAUSE_END_RE) ?? Math.min(max, Math.max(min, ideal)));
  }
  cuts.push(all.length);
  return cuts.slice(0, -1).map((start, i) => all.slice(start, cuts[i + 1]).join(" "));
}

export function presenterCreditsFor(resolution, seconds) {
  const rate = PRESENTER_USD_PER_SECOND[resolution] ?? PRESENTER_USD_PER_SECOND["768P"];
  const billed = Math.max(PRESENTER_MIN_SECONDS, Math.ceil(Math.round(seconds * 1000) / 1000));
  return Math.ceil(+((billed * rate * 1.33) / 0.01).toFixed(6));
}

// Every guessed scene with its cost. A scene is counted as Talking presenter
// when it tags exactly one character and its narration takes 15 seconds or
// less to speak; the backend also needs that character's photos and linked
// voice, which only the review step can check.
export function estimateScenes(script, { videoCredits, presenter = false, presenterResolution = "768P", startFrameCredits = 0 } = {}) {
  const blocks = splitByMarkers(script);
  // Each scene's text, and the text its character tags are read from.
  let scenes;
  if (blocks.length) {
    scenes = blocks.map((text) => ({ text, tagSource: text }));
  } else {
    // No markers: the backend's split, with the whole script's tags applied
    // to each (which scene the visuals tag isn't known yet).
    scenes = splitNarration(script, estimateSceneCount(script)).map((text) => ({
      text,
      tagSource: String(script || ""),
    }));
  }
  return scenes.map(({ text, tagSource }) => {
    const characters = new Set([...tagSource.matchAll(TAG_RE)].map((m) => m[1].toLowerCase()));
    const spoken = words(text.replace(SPEAKER_LABEL_RE, " ").replace(TAG_RE, "$1")).length;
    const seconds = +((spoken / WORDS_PER_MINUTE) * 60).toFixed(2);
    if (presenter && characters.size === 1 && seconds > 0 && seconds <= PRESENTER_MAX_SECONDS) {
      return { mode: "presenter", seconds, credits: presenterCreditsFor(presenterResolution, seconds) + startFrameCredits };
    }
    return { mode: "video", seconds, credits: videoCredits };
  });
}
