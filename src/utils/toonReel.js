// Talking to /api/motion-templates/toon: the voices for a language, the written reel, its free preview, price and render.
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

// The languages, or null when this account has no cartoon reels.
export const toonOptions = async (deps) => { try { return await call("/options", undefined, deps); } catch { return null; } };
export const toonVoices = (language, q = "", deps) => call(`/voices?language=${encodeURIComponent(language)}&q=${encodeURIComponent(q)}`, undefined, deps);
export const toonDraft = (topic, language, seconds, deps) => call("/draft", { topic, language, seconds }, deps);
export const toonPreview = (plan, voice, deps) => call("/preview", { plan, voice }, deps);
export const toonQuote = (plan, voice, deps) => call("/quote", { plan, voice }, deps);
export const toonRender = (plan, voice, confirmCredits, newReel, deps) => call("/render", { plan, voice, confirmCredits, newReel }, deps);

// what the screen sends to name a voice; the labels and sample addresses stay behind
export const voiceChoice = (v) => (v ? { provider: v.provider, id: v.id, language: v.language } : null);

export async function waitForToon(jobId, { fetchFn = defaults.fetchFn, getHeaders = defaults.getHeaders, wait = (ms) => new Promise((r) => setTimeout(r, ms)), onStatus = () => {} } = {}) {
  for (;;) {
    const job = await call(`/jobs/${encodeURIComponent(jobId)}`, undefined, { fetchFn, getHeaders });
    if (job.status === "done") return job;
    if (job.status === "failed") throw new Error(job.error);
    onStatus(job.status);
    await wait(3000);
  }
}
