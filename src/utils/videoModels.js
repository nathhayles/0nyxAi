import { useEffect, useState } from "react";
import { getAuthHeaders } from "./auth.js";

// The generation-model list every picker renders (Create, the editor's
// Storyboard regenerate picker, Compare), from GET /api/kling/models -- the
// backend's VIDEO_MODELS registry, minus Reshoot edit models and models
// hidden from pickers. Each entry: { id, label, description, provider,
// credits (per-scene max, for "enough credits?" pre-checks), creditsMin,
// creditsLabel, creditsRange {"5","10"}, premium, requiresStartAndEnd }.
// Fetched once per page load and shared by every caller.
let cached = null;
let inflight = null;

export function loadVideoModels() {
  if (cached) return Promise.resolve(cached);
  if (!inflight) {
    inflight = (async () => {
      const res = await fetch("/api/kling/models", { headers: await getAuthHeaders() });
      if (!res.ok) throw new Error(`models ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("models: bad response");
      cached = data;
      return data;
    })().finally(() => { inflight = null; });
  }
  return inflight;
}

// [] until loaded (or on failure); callers render a loading state for that.
export function useVideoModels() {
  const [models, setModels] = useState(cached || []);
  useEffect(() => {
    if (cached) return;
    let alive = true;
    loadVideoModels()
      .then((list) => { if (alive) setModels(list); })
      .catch((e) => console.error("[videoModels] failed to load model list:", e));
    return () => { alive = false; };
  }, []);
  return models;
}

// Scenes longer than this get an explicit cost confirmation before generating.
export const LONG_SCENE_SECONDS = 10;
