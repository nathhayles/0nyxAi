// Talking to /api/motion-templates/toon: cartoon reels made of ready-made scenes (superadmin only for now).
import { getAuthHeaders } from "./auth.js";

const BASE = "/api/motion-templates/toon";
const defaults = { fetchFn: (...a) => fetch(...a), getHeaders: getAuthHeaders };

async function call(path, body, { fetchFn, getHeaders } = defaults) {
  const headers = await getHeaders();
  const res = await fetchFn(`${BASE}${path}`, body === undefined ? { headers } : { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const answer = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(answer.error || "Something went wrong. Please try again.");
  return answer;
}

// A scene made by a cartoon reel. It is redone from its own box, so nothing that generates over it or charges is offered.
export const isToonScene = (scene) => !!scene?.storyRecipe?.toon;

// What the screen needs, or null when this account has no cartoon reels.
export const toonOptions = async (deps) => { try { return await call("/options", undefined, deps); } catch { return null; } };
export const toonVoices = (language, q = "", deps) => call(`/voices?language=${encodeURIComponent(language)}&q=${encodeURIComponent(q)}`, undefined, deps);
export const toonDraft = (topic, deps) => call("/draft", { topic }, deps);
export const toonPreview = (plan, voice, deps) => call("/preview", { plan, voice }, deps);
export const toonQuote = (plan, voice, deps) => call("/quote", { plan, voice }, deps);
export const toonRender = (plan, voice, confirmCredits, deps) => call("/render", { plan, voice, confirmCredits }, deps);
// without `confirmCredits`: what the scene says now and what a redo costs; with it: the redo itself
export const toonRedo = ({ reelId, sceneId, lines, confirmCredits }, deps) => call("/redo", { reelId, sceneId, ...(lines ? { lines } : {}), ...(confirmCredits === undefined ? {} : { confirmCredits }) }, deps);

// what the screen sends to name a voice; the labels and sample addresses stay behind
export const voiceChoice = (v) => (v ? { provider: v.provider, id: v.id, language: v.language } : null);
export const editLine = (plan, scene, line, say) => ({ ...plan, beats: plan.beats.map((b, i) => (i === scene ? { ...b, lines: b.lines.map((l, j) => (j === line ? { ...l, say } : l)) } : b)) });
export const tooLong = (say) => String(say).trim().split(/\s+/).filter(Boolean).length > 6;

export const SCENE_NAMES = { inbed: "In bed scrolling", asleep: "Fast asleep", alarm: "Alarm goes off", drink: "Coffee at the table", handover: "Handing over water",
  laptop: "At a laptop", sofa: "On the sofa", walk: "Out walking", counter: "At a shop counter", celebrate: "Celebrating" };

export async function waitForToon(jobId, { fetchFn = defaults.fetchFn, getHeaders = defaults.getHeaders, wait = (ms) => new Promise((r) => setTimeout(r, ms)), onStatus = () => {} } = {}) {
  for (;;) {
    const job = await call(`/jobs/${encodeURIComponent(jobId)}`, undefined, { fetchFn, getHeaders });
    if (job.status === "done") return job;
    if (job.status === "failed") throw new Error(job.error);
    onStatus(job.status);
    await wait(3000);
  }
}
