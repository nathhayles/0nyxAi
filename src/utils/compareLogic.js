import { CLIENT_WAIT_MS } from "./videoJobs.js";
// Model Compare: the parts that are not React, so they can be tested with
// plain `node --test` (see test/compareLogic.test.js).
//
// Money rules: every price shown comes from the server (POST
// /api/kling/estimate-scenes, the same getSceneCost the charge uses). Nothing
// is worked out or typed here. Each model is its own /api/kling/generate job,
// so each is charged on its own and the server refunds a failed job on its
// own (kling_refund_failed_job, once per job). One model failing never touches
// the others.

export const MAX_COMPARE_MODELS = 3;
export const COMPARE_DURATION = 5;
export const COMPARE_ASPECT_RATIO = "9:16";
export const POLL_INTERVAL_MS = 5000;
export const POLL_DEADLINE_MS = CLIENT_WAIT_MS;

export const IDLE_RESULT = Object.freeze({ status: "idle", videoUrl: null, thumbnailUrl: null, error: null });

// Models that can run from a bare prompt (start+end-image-only ones cannot).
export function compareModelsFrom(list) {
  return (list || []).filter((m) => !m.requiresStartAndEnd).map((m) => ({ id: m.id, label: m.label, premium: !!m.premium }));
}

// Nothing is pre-selected: the user picks, then sees the exact price.
export const initialSelection = () => [];

// Toggle a model. Adding beyond the cap is refused (selection unchanged).
export function toggleSelection(selected, id, max = MAX_COMPARE_MODELS) {
  if (selected.includes(id)) return selected.filter((x) => x !== id);
  if (selected.length >= max) return selected;
  return [...selected, id];
}

// The server's price for each chosen model. Returns { perModel: {id: credits}, total } or { error }.
export async function fetchCompareQuote(fetchFn, headers, prompt, modelIds) {
  try {
    const res = await fetchFn("/api/kling/estimate-scenes", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        scenes: modelIds.map((model) => ({ text: prompt, model, duration: COMPARE_DURATION })),
        aspect_ratio: COMPARE_ASPECT_RATIO,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !Array.isArray(data.scenes) || data.scenes.length !== modelIds.length) {
      return { error: data?.error || "Could not work out the price" };
    }
    const perModel = {};
    const referenceSeconds = {};
    modelIds.forEach((id, i) => {
      const t = data.scenes[i]?.total;
      perModel[id] = Number.isFinite(t) ? t : null;
      if (data.scenes[i]?.referenceSeconds) referenceSeconds[id] = data.scenes[i].referenceSeconds;
    });
    if (Object.values(perModel).some((v) => v === null)) return { error: "Could not work out the price" };
    // The snapshot records what this price was worked out for, so the page can tell when it is stale.
    return { perModel, ...(Object.keys(referenceSeconds).length ? { referenceSeconds } : {}), total: Object.values(perModel).reduce((a, b) => a + b, 0), snapshot: { prompt: String(prompt).trim(), selected: [...modelIds] } };
  } catch {
    return { error: "Could not work out the price" };
  }
}

// One model: submit, then poll until completed / failed / deadline. Never throws;
// the outcome is reported through onUpdate(modelId, result) and the return value.
export async function runOneModel(modelId, { prompt, fetchFn, getHeaders, onUpdate, sleep, signal, pollMs = POLL_INTERVAL_MS, deadlineMs = POLL_DEADLINE_MS, now = Date.now }) {
  const set = (r) => { onUpdate?.(modelId, r); return r; };
  // The page was left: stop quietly. Nothing is reported to a screen that is gone.
  const aborted = () => ({ status: "aborted", videoUrl: null, thumbnailUrl: null, error: null });
  if (signal?.aborted) return aborted();
  set({ status: "submitting", videoUrl: null, thumbnailUrl: null, error: null });
  try {
    const h = { ...(await getHeaders()), "Content-Type": "application/json" };
    const submitRes = await fetchFn("/api/kling/generate", {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        prompt, sceneId: modelId, aspect_ratio: COMPARE_ASPECT_RATIO, duration: COMPARE_DURATION, model: modelId,
        brand_id: null, image_url: null, end_image_url: null, resolution: null,
        voiceoverUrl: null, voiceoverMultiSpeaker: false, reference_mode: null,
      }),
    });
    const submitData = await submitRes.json().catch(() => ({}));
    if (!submitData?.jobId) {
      // The server refused before creating a job (402, 4xx): nothing was charged. Anything else with no
      // job id (network error, 5xx, an odd 200) is unknown, so it is left to be reported as uncertain.
      const message = submitData?.error || (submitRes.status === 402 ? "Not enough credits" : "Could not start");
      if (submitRes.status >= 400 && submitRes.status < 500) {
        return set({ status: "failed", videoUrl: null, thumbnailUrl: null, error: message, notCharged: true });
      }
      throw new Error(message);
    }
    set({ status: "polling", videoUrl: null, thumbnailUrl: null, error: null, jobId: submitData.jobId });
    const deadline = now() + deadlineMs;
    while (now() < deadline) {
      await sleep(pollMs);
      if (signal?.aborted) return aborted();
      let poll;
      try {
        const ph = await getHeaders();
        poll = await (await fetchFn(`/api/kling/status/${submitData.jobId}`, { headers: ph, signal })).json();
      } catch { if (signal?.aborted) return aborted(); continue; }
      if (signal?.aborted) return aborted();
      // A null, string or array body is a transient problem, not an answer: keep polling.
      if (!poll || typeof poll !== "object" || Array.isArray(poll)) continue;
      if (poll?.status === "completed") {
        // Not refunded and not delivered: say so honestly instead of implying either.
        if (!poll.videoUrl) return set({ status: "failed", videoUrl: null, thumbnailUrl: null, error: "Completed but no video URL returned", jobId: submitData.jobId });
        return set({ status: "completed", videoUrl: poll.videoUrl, thumbnailUrl: poll.thumbnailUrl || null, error: null, jobId: submitData.jobId });
      }
      if (poll?.status === "failed") {
        return set({ status: "failed", videoUrl: null, thumbnailUrl: null, error: poll.error || "Generation failed", jobId: submitData.jobId, refunded: true });
      }
    }
    return set({ status: "timeout", videoUrl: null, thumbnailUrl: null, error: "Still running. If it fails later the server refunds it.", jobId: submitData.jobId });
  } catch (e) {
    return set({ status: "failed", videoUrl: null, thumbnailUrl: null, error: e?.message || "Failed" });
  }
}

// All chosen models in parallel, each fully independent.
export async function runCompare(modelIds, opts) {
  const entries = await Promise.all(modelIds.map(async (id) => [id, await runOneModel(id, opts)]));
  return Object.fromEntries(entries);
}

// ── a price must describe exactly what is on screen ──────────────────────────
// Same ids, ignoring order; a repeated id is a different selection.
function sameIds(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  const x = [...a].sort(), y = [...b].sort();
  return x.every((v, i) => v === y[i]);
}

// true only for a finished quote that was worked out for THIS prompt and THIS set of models,
// has a finite non-negative price for every selected model and nothing else, and whose total
// is exactly their sum. Anything else (loading, error, stale, incomplete) is false.
export function quoteMatches(quote, prompt, selected) {
  if (!quote || typeof quote !== "object" || !quote.perModel || typeof quote.perModel !== "object" || !quote.snapshot) return false;
  if (typeof prompt !== "string" || quote.snapshot.prompt !== prompt.trim()) return false;
  if (!sameIds(quote.snapshot.selected, selected)) return false;
  const priced = Object.keys(quote.perModel);
  if (priced.length !== selected.length || !sameIds(priced, selected)) return false;
  let sum = 0;
  for (const id of selected) {
    const v = quote.perModel[id];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return false;
    sum += v;
  }
  return Number.isFinite(quote.total) && quote.total === sum;
}

// Each price request takes a ticket; changing the prompt or the models (invalidate) or starting a
// newer request makes every older ticket stale, so a late answer is dropped.
export function createQuoteGate() {
  let current = 0;
  return { begin: () => ++current, invalidate: () => { current += 1; }, isCurrent: (ticket) => ticket === current };
}

// Fetch a price and say whether it may still be shown. It is applied only if the request is the
// latest one AND the prompt and models on screen right now (getCurrent) are the ones it was
// worked out for. Errors are held to the same rule, so a stale failure is not shown either.
export async function runQuoteRequest({ gate, fetchFn, headers, prompt, selected, getCurrent }) {
  const ticket = gate.begin();
  const askedPrompt = String(prompt).trim();
  const askedIds = [...selected];
  const quote = await fetchCompareQuote(fetchFn, headers, askedPrompt, askedIds);
  if (!gate.isCurrent(ticket)) return { applied: false, quote: null };
  const now = getCurrent();
  if (String(now.prompt).trim() !== askedPrompt || !sameIds(now.selected, askedIds)) return { applied: false, quote: null };
  return { applied: true, quote };
}

// What the user ends up paying: only models that produced a clip (a failed job is refunded by the server).
// ids are the models the run STARTED (never the live selection). A timed-out job is "pending"
// (credits held); a refusal with no job (4xx) is "notStarted"; any other failure without a refund notice
// is "uncertain". None of these is called refunded.
export function settledSummary(results, quote, runIds) {
  const ids = Array.isArray(runIds) ? [...runIds] : Object.keys(results);
  const kept = ids.filter((id) => results[id]?.status === "completed");
  const refunded = ids.filter((id) => results[id]?.status === "failed" && results[id]?.refunded);
  const pending = ids.filter((id) => results[id]?.status === "timeout");
  const notStarted = ids.filter((id) => results[id]?.status === "failed" && results[id]?.notCharged && !results[id]?.refunded);
  const uncertain = ids.filter((id) => results[id]?.status === "failed" && !results[id]?.refunded && !results[id]?.notCharged);
  const keptCredits = quote ? kept.reduce((s, id) => s + (quote.perModel[id] ?? 0), 0) : null;
  return { ids, total: ids.length, kept, refunded, pending, notStarted, uncertain, keptCredits };
}

// The sentences shown after a run.
export function summaryLines(summary, label = (id) => id) {
  const lines = [`${summary.kept.length} of ${summary.total} clips ready.`];
  if (summary.keptCredits != null) lines.push(`Credits kept: ${summary.keptCredits}.`);
  if (summary.refunded.length) lines.push(`Refunded: ${summary.refunded.map(label).join(", ")}.`);
  if (summary.pending.length) lines.push(`${summary.pending.length} still running (credits are held until it finishes or is refunded).`);
  if (summary.notStarted.length) lines.push(`${summary.notStarted.length} could not start (nothing was charged).`);
  if (summary.uncertain.length) lines.push(`${summary.uncertain.length} failed without a refund notice, check your credit history.`);
  return lines;
}

// One run at a time: tryStart() is true once, synchronously, until end(). A double-click cannot start two.
export function createRunGuard() {
  let active = false;
  return { tryStart: () => { if (active) return false; active = true; return true; }, end: () => { active = false; } };
}

// "Use this clip": a one-scene reel in the same scene shape /api/video-to-reel makes.
export function buildReelFromClip({ videoUrl, thumbnailUrl, modelLabel, prompt, now = Date.now }) {
  const title = `${modelLabel || "Compare"} clip`;
  return {
    title,
    ratio: COMPARE_ASPECT_RATIO,
    thumbnail_url: thumbnailUrl || null,
    scenes: [{
      id: `compare_scene_1_${now()}`,
      narration: "",
      action: String(prompt || "").slice(0, 200),
      mediaUrl: videoUrl,
      url: videoUrl,
      mediaType: "video",
      thumbnail: thumbnailUrl || videoUrl,
      duration: COMPARE_DURATION,
      trimStart: 0,
      trimEnd: COMPARE_DURATION,
      source: "ai-compare",
    }],
  };
}
