// The stick man reel screen: talking to /api/motion-templates/story, and the small decisions it makes.
import { getAuthHeaders } from "./auth.js";

const BASE = "/api/motion-templates/story";
const defaults = { fetchFn: (...a) => fetch(...a), getHeaders: getAuthHeaders };

// A line remembers what it said when its facts were listed, so an edit can be flagged.
export const fromDraft = (storyboard) => storyboard.beats.map((b) => ({ ...b, facts: b.facts || [], checkedSay: b.say }));
export const toStoryboard = (lines) => ({ beats: lines.map(({ checkedSay: _c, ...beat }) => beat) });
export const editLine = (lines, i, change) => lines.map((line, j) => (j === i ? { ...line, ...change } : line));
export const staleLines = (lines) => lines.flatMap((l, i) => (l.say.trim() !== l.checkedSay.trim() ? [i] : []));
export const withFacts = (lines, facts) => lines.map((l, i) => ({ ...l, facts: facts[i] || [], checkedSay: l.say }));

export const spokenSeconds = (lines) => +lines.reduce((t, l) => t + l.say.trim().split(/\s+/).filter(Boolean).length / 2.6 + 0.3, 0).toFixed(1);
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
export const draftReel = async ({ topic, script, instructions }, io = defaults) => (await post("/draft", { topic, script, instructions }, io)).json();
export const listFacts = async (lines, io = defaults) => (await (await post("/facts", { lines: lines.map((l) => l.say) }, io)).json()).facts;
export const sayWord = async ({ word, saidAs, voice }, io = defaults) => (await post("/say", { word, saidAs, voice }, io)).blob();
export const startStory = async ({ lines, look, voice, sayings, brandId = null, newReel = false }, confirmCredits, io = defaults) =>
  (await post("/render", { storyboard: toStoryboard(lines), look, voice, sayings: sayings.filter((s) => s.word.trim() && s.saidAs.trim()), brandId, newReel, confirmCredits }, io)).json();

// A finished render, as editor scenes: one per script line. The words are drawn into the picture, so no editor captions.
export const sceneFields = (job) => job.scenes.map((s, i) => ({
  label: s.title || `Line ${i + 1}`, narration: "", url: s.url, mediaUrl: s.url, mediaType: "video",
  thumbnail: s.thumbnailUrl || s.url, stockThumb: s.thumbnailUrl || s.url,
  duration: s.seconds, trimStart: 0, trimEnd: s.seconds, sourceDuration: s.seconds, captionsEnabled: false,
}));
