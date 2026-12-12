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
export const POLL_DEADLINE_MS = 20 * 60 * 1000;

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
    modelIds.forEach((id, i) => {
      const t = data.scenes[i]?.total;
      perModel[id] = Number.isFinite(t) ? t : null;
    });
    if (Object.values(perModel).some((v) => v === null)) return { error: "Could not work out the price" };
    return { perModel, total: Object.values(perModel).reduce((a, b) => a + b, 0) };
  } catch {
    return { error: "Could not work out the price" };
  }
}

// One model: submit, then poll until completed / failed / deadline. Never throws;
// the outcome is reported through onUpdate(modelId, result) and the return value.
export async function runOneModel(modelId, { prompt, fetchFn, getHeaders, onUpdate, sleep, pollMs = POLL_INTERVAL_MS, deadlineMs = POLL_DEADLINE_MS, now = Date.now }) {
  const set = (r) => { onUpdate?.(modelId, r); return r; };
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
      // Nothing was started, so nothing is kept: the server only keeps a charge for a job it created.
      throw new Error(submitData?.error || (submitRes.status === 402 ? "Not enough credits" : "Could not start") );
    }
    set({ status: "polling", videoUrl: null, thumbnailUrl: null, error: null, jobId: submitData.jobId });
    const deadline = now() + deadlineMs;
    while (now() < deadline) {
      await sleep(pollMs);
      let poll;
      try {
        const ph = await getHeaders();
        poll = await (await fetchFn(`/api/kling/status/${submitData.jobId}`, { headers: ph })).json();
      } catch { continue; }
      if (poll.status === "completed") {
        if (!poll.videoUrl) throw new Error("Completed but no video URL returned");
        return set({ status: "completed", videoUrl: poll.videoUrl, thumbnailUrl: poll.thumbnailUrl || null, error: null, jobId: submitData.jobId });
      }
      if (poll.status === "failed") {
        return set({ status: "failed", videoUrl: null, thumbnailUrl: null, error: poll.error || "Generation failed", jobId: submitData.jobId, refunded: true });
      }
    }
    return set({ status: "timeout", videoUrl: null, thumbnailUrl: null, error: "Still running after 20 minutes. If it fails later the server refunds it.", jobId: submitData.jobId });
  } catch (e) {
    return set({ status: "failed", videoUrl: null, thumbnailUrl: null, error: e?.message || "Failed" });
  }
}

// All chosen models in parallel, each fully independent.
export async function runCompare(modelIds, opts) {
  const entries = await Promise.all(modelIds.map(async (id) => [id, await runOneModel(id, opts)]));
  return Object.fromEntries(entries);
}

// What the user ends up paying: only models that produced a clip (a failed job is refunded by the server).
export function settledSummary(results, quote) {
  const ids = Object.keys(results);
  const kept = ids.filter((id) => results[id]?.status === "completed");
  const refunded = ids.filter((id) => results[id]?.status === "failed" && results[id]?.refunded);
  const keptCredits = quote ? kept.reduce((s, id) => s + (quote.perModel[id] ?? 0), 0) : null;
  return { kept, refunded, keptCredits };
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
