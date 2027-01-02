// The stick man reel screen: talking to /api/motion-templates/story, and the small decisions it makes.
import { getAuthHeaders } from "./auth.js";

const BASE = "/api/motion-templates/story";
const defaults = { fetchFn: (...a) => fetch(...a), getHeaders: getAuthHeaders };

// A line remembers what it said when its facts were listed, so an edit can be flagged.
export const fromDraft = (storyboard) => storyboard.beats.map((b) => ({ ...b, facts: b.facts || [], english: b.english || "", checkedSay: b.say }));
export const toStoryboard = (lines) => ({ beats: lines.map(({ checkedSay: _c, ...beat }) => beat) });
export const editLine = (lines, i, change) => lines.map((line, j) => (j === i ? { ...line, ...change } : line));
export const staleLines = (lines) => lines.flatMap((l, i) => (l.say.trim() !== l.checkedSay.trim() ? [i] : []));
export const withFacts = (lines, facts, english = []) => lines.map((l, i) => ({ ...l, facts: facts[i] || [], english: english[i] || "", checkedSay: l.say }));

// `rate` is the language's letters a second, as the server gives it; counting letters works without spaces too.
export const spokenSeconds = (lines, rate = 13) => +lines.reduce((t, l) => t + (l.say.match(/[\p{L}\p{N}]/gu) || []).length / rate + 0.3, 0).toFixed(1);
export const renderMinutes = (seconds) => Math.max(1, Math.ceil((seconds * 3.5) / 60));

const KEY = "onyx-say-as";
export function loadSayings(store = globalThis.localStorage) {
  try { const list = JSON.parse(store.getItem(KEY) || "[]"); return Array.isArray(list) ? list : []; } catch { return []; }
}
export function saveSayings(list, store = globalThis.localStorage) {
  try { store.setItem(KEY, JSON.stringify(list.filter((s) => s.word.trim() && s.saidAs.trim()))); } catch { /* private window */ }
}

async function post(path, body, { fetchFn, getHeaders }) {
  const res = await fetchFn(`${BASE}${path}`, { method: "POST", headers: { ...(await getHeaders()), "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Something went wrong. Please try again.");
  return res;
}

export async function storyOptions({ fetchFn, getHeaders } = defaults) {
  try {
    const res = await fetchFn(`${BASE}/options`, { headers: await getHeaders() });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}
// ElevenLabs voices for an English reel. { premium: [{ id, label }], indexing? }
export const isPremiumStoryVoice = (voice) => String(voice || "").startsWith("eleven:");
export async function storyVoices(language, q, { fetchFn, getHeaders } = defaults) {
  const res = await fetchFn(`${BASE}/voices?${new URLSearchParams({ language, q })}`, { headers: await getHeaders() });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "The voices could not be listed.");
  return res.json();
}
// an ElevenLabs voice costs more
export const storyConfig = (config, voice, premiumCredits) => (isPremiumStoryVoice(voice) ? { ...config, credits: config.free ? 0 : premiumCredits, standardCredits: premiumCredits } : config);
export const draftReel = async ({ topic, script, instructions, language }, io = defaults) => (await post("/draft", { topic, script, instructions, language }, io)).json();
export const listFacts = async (lines, language, io = defaults) => (await post("/facts", { lines: lines.map((l) => l.say), language }, io)).json();
export const sayWord = async ({ word, saidAs, voice }, io = defaults) => (await post("/say", { word, saidAs, voice }, io)).blob();
export const startStory = async ({ lines, look, voice, sayings, brandId = null, newReel = false }, confirmCredits, io = defaults) =>
  (await post("/render", { storyboard: toStoryboard(lines), look, voice, sayings: sayings.filter((s) => s.word.trim() && s.saidAs.trim()), brandId, newReel, confirmCredits }, io)).json();

// What it takes to redo a stick man scene, as the server made it. Kept as it is, and absent where there is none.
export const recipeField = (scene) => (scene?.storyRecipe ? { storyRecipe: scene.storyRecipe } : {});

// A finished render, as editor scenes: one per script line. The words are drawn into the picture, so no editor captions.
// The line goes in Narration only when the server says it will not voice it again (voiceInVideo).
export const sceneFields = (job) => job.scenes.map((s, i) => ({
  label: s.title || `Line ${i + 1}`, name: s.title || `Line ${i + 1}`, narration: s.voiceInVideo ? s.say || "" : "",
  ...(s.voiceInVideo ? { voiceInVideoUrl: s.url } : {}),
  ...recipeField({ storyRecipe: s.recipe }), url: s.url, mediaUrl: s.url, mediaType: "video",
  thumbnail: s.thumbnailUrl || s.url, stockThumb: s.thumbnailUrl || s.url,
  duration: s.seconds, trimStart: 0, trimEnd: s.seconds, sourceDuration: s.seconds, captionsEnabled: false,
}));

// Where a finished reel's scenes go: end to end after whatever video is on the timeline now.
// `makeScene(fields, i)` makes the editor's own scene. -> { added, from, clips: [[scene, startTime]] }
export function placeReelScenes(job, tracks, makeScene) {
  const from = (tracks?.find((t) => t.key === "video")?.clips || []).reduce((max, c) => Math.max(max, (c.startTime || 0) + ((c.trimEnd || 0) - (c.trimStart || 0))), 0);
  const added = sceneFields(job).map(makeScene);
  let at = from;
  const clips = added.map((sc) => { const start = at; at += sc.duration; return sceneClip(sc, start); });
  return { added, from, clips };
}

// The timeline clip for one of those scenes. A new clip has captions on unless told otherwise, and would draw the narration.
export const sceneClip = (scene, startTime) => ({
  trackKey: "video", sceneId: scene.id, startTime, duration: scene.duration, trimStart: 0, trimEnd: scene.duration, sourceDuration: scene.duration,
  src: scene.url, type: "video", label: scene.label, narration: scene.narration, captionsEnabled: false,
});
