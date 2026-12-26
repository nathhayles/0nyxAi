// POST /api/analyse costs credits, so a successful result is kept for the tab
// and reused while the request is unchanged. Merging two scenes edits the
// kept result, so it never needs a new analysis.
const cache = new Map();
// The same requests without the voice list, which the page only knows once
// Generate is pressed. For "will this be charged again?".
const analysed = new Set();

// What the backend's voice matching reads, so a changed voice list is
// analysed again. Sorted: order alone isn't a change.
const voiceKey = (voices = []) =>
  voices.map((v) => JSON.stringify([v.voice_id ?? v.id, v.name, v.labels, v.settings])).sort();

const keyFor = (userId, { script, ratio, content_mode, writing_mode, scene_count, theme, voices }) =>
  JSON.stringify([userId, String(script || "").trim(), ratio, content_mode || null, writing_mode || null, scene_count || null, theme || null, voiceKey(voices)]);

export async function analyseWithCache({ userId, body, fetchAnalysis }) {
  const key = keyFor(userId, body);
  if (cache.has(key)) return structuredClone(cache.get(key));
  const analysis = await fetchAnalysis();
  if (analysis?.scenes?.length) {
    cache.set(key, structuredClone(analysis));
    analysed.add(keyFor(userId, { ...body, voices: [] }));
  }
  return analysis;
}

// Joins scene `index` with the one after it: both narrations and durations,
// the first one's visuals.
function mergeScenes(analysis, index) {
  const first = analysis.scenes[index];
  const next = analysis.scenes[index + 1];
  if (!first || !next) return analysis;
  const label = String(first.narration || "").match(/@[A-Za-z0-9_]+:/g)?.pop();
  let tail = String(next.narration || "");
  if (label && tail.startsWith(`${label} `)) tail = tail.slice(label.length + 1);
  const speakers = [...(first.speakers || [])];
  for (const s of next.speakers || []) if (!speakers.some((x) => x.name === s.name)) speakers.push(s);
  const merged = {
    ...first,
    narration: [first.narration, tail].filter(Boolean).join(" "),
    duration_estimate: +((first.duration_estimate || 0) + (next.duration_estimate || 0)).toFixed(1),
    speakers,
  };
  const scenes = [...analysis.scenes.slice(0, index), merged, ...analysis.scenes.slice(index + 2)];
  return { ...analysis, scenes: scenes.map((s, i) => ({ ...s, scene_index: i })) };
}

export function mergeCachedScenes({ userId, body }, index) {
  const key = keyFor(userId, body);
  if (!cache.has(key)) return null;
  cache.set(key, mergeScenes(cache.get(key), index));
  return structuredClone(cache.get(key));
}

export function wasAnalysed({ userId, body }) {
  return analysed.has(keyFor(userId, { ...body, voices: [] }));
}

export function clearAnalysisCache() {
  cache.clear();
  analysed.clear();
}
