import { useEffect, useMemo, useRef, useState } from "react";
import { getAuthHeaders } from "../utils/auth.js";
import { creditErrorMessage } from "../utils/creditErrors.js";
import ReportOutputButton from "../components/ReportOutputButton.jsx";
import { useVideoModels } from "../utils/videoModels.js";

// Model comparison mode -- first pass (2026-09-06). Lets a user generate the
// same prompt across multiple models and see results side-by-side. Feasibility
// confirmed before building: POST /api/kling/generate already returns a jobId
// immediately (fire-and-forget submit, no shared lock/queue across calls) and
// GET /api/kling/status/:jobId is an independent per-job lookup -- so N models
// are just N ordinary parallel calls to the existing endpoints, no new backend
// surface needed. Deliberately minimal per product direction: no save/export
// of a comparison, no history, plain-CSS single-page UI.
// Models come from GET /api/kling/models (the same list as every other
// picker). Start+end-image-only models can't run from a bare prompt, so
// they're left out. Shown price = that model's real 5s cost at its default
// resolution (resolution: null below), from the backend's own getSceneCost.
function compareModelsFrom(list) {
  return list.filter(m => !m.requiresStartAndEnd).map(m => ({ id: m.id, label: m.label, credits: m.creditsRange?.["5"] ?? m.credits, premium: !!m.premium }));
}

const DURATION = 5;
const ASPECT_RATIO = "9:16";
const POLL_INTERVAL_MS = 5000;
const POLL_DEADLINE_MS = 20 * 60 * 1000;

const IDLE_RESULT = { status: "idle", videoUrl: null, thumbnailUrl: null, error: null };

function initialResults(models) {
  return Object.fromEntries(models.map(m => [m.id, IDLE_RESULT]));
}

export default function ComparePage() {
  const [prompt, setPrompt] = useState("");
  const allModels = useVideoModels();
  const COMPARE_MODELS = useMemo(() => compareModelsFrom(allModels), [allModels]);
  const [selected, setSelected] = useState(() => new Set());
  const [results, setResults] = useState({});
  // Non-premium models start selected once the list arrives (the old
  // hardcoded default was 4 cheap models, ~200cr); premium ones are opt-in.
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || !COMPARE_MODELS.length) return;
    seeded.current = true;
    setSelected(new Set(COMPARE_MODELS.filter(m => !m.premium).map(m => m.id)));
    setResults(initialResults(COMPARE_MODELS));
  }, [COMPARE_MODELS]);
  const [running, setRunning] = useState(false);

  function toggleModel(id) {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function runOne(modelId) {
    setResults(prev => ({ ...prev, [modelId]: { status: "submitting", videoUrl: null, thumbnailUrl: null, error: null } }));
    try {
      const h = await getAuthHeaders(); h["Content-Type"] = "application/json";
      const submitRes = await fetch("/api/kling/generate", {
        method: "POST",
        headers: h,
        body: JSON.stringify({
          prompt,
          sceneId: modelId,
          aspect_ratio: ASPECT_RATIO,
          duration: DURATION,
          model: modelId,
          brand_id: null,
          image_url: null,
          end_image_url: null,
          resolution: null,
          voiceoverUrl: null,
          voiceoverMultiSpeaker: false,
          reference_mode: null,
        }),
      });
      const submitData = await submitRes.json().catch(() => ({}));
      if (!submitData?.jobId) throw new Error(creditErrorMessage(submitRes.status, submitData) || submitData?.error || "No jobId returned");

      setResults(prev => ({ ...prev, [modelId]: { status: "polling", videoUrl: null, thumbnailUrl: null, error: null } }));

      const deadline = Date.now() + POLL_DEADLINE_MS;
      while (Date.now() < deadline) {
        await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
        let poll;
        try {
          const ph = await getAuthHeaders();
          poll = await (await fetch(`/api/kling/status/${submitData.jobId}`, { headers: ph })).json();
        } catch {
          continue; // transient poll failure, keep trying until deadline
        }
        if (poll.status === "completed") {
          if (!poll.videoUrl) throw new Error("Completed but no video URL returned");
          setResults(prev => ({ ...prev, [modelId]: { status: "completed", videoUrl: poll.videoUrl, thumbnailUrl: poll.thumbnailUrl, error: null, jobId: submitData.jobId } }));
          return;
        }
        if (poll.status === "failed") throw new Error(poll.error || "Generation failed");
      }
      throw new Error("Timed out waiting for video");
    } catch (e) {
      setResults(prev => ({ ...prev, [modelId]: { status: "failed", videoUrl: null, thumbnailUrl: null, error: e.message || "Failed" } }));
    }
  }

  async function handleRun() {
    if (!prompt.trim() || selected.size === 0 || running) return;
    setRunning(true);
    setResults(initialResults(COMPARE_MODELS));
    // Fire all selected models in parallel -- each runOne() call manages its
    // own submit+poll loop independently, none block on the others.
    await Promise.all(Array.from(selected).map(id => runOne(id)));
    setRunning(false);
  }

  const selectedCredits = COMPARE_MODELS.filter(m => selected.has(m.id)).reduce((sum, m) => sum + m.credits, 0);

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 24px", color: "var(--onyx-text)" }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>Model Comparison</h1>
      <p style={{ fontSize: 13, color: "var(--onyx-text-faint)", marginBottom: 24 }}>
        Generate the same prompt across multiple models and compare results side-by-side. First-pass tool — one prompt, one fixed {DURATION}s / {ASPECT_RATIO} clip per model.
      </p>

      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="Describe the shot you want every model to generate…"
        rows={3}
        style={{ width: "100%", padding: 12, borderRadius: 12, border: "1px solid var(--onyx-hairline-strong)", background: "var(--onyx-bg-2)", color: "var(--onyx-text)", boxSizing: "border-box", marginBottom: 16, fontFamily: "inherit", fontSize: 14 }}
      />

      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
        {COMPARE_MODELS.map(m => (
          <label key={m.id} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, cursor: "pointer" }}>
            <input type="checkbox" checked={selected.has(m.id)} onChange={() => toggleModel(m.id)} disabled={running} />
            {m.label} <span style={{ color: "var(--onyx-text-faint)" }}>(~{m.credits}cr)</span>
          </label>
        ))}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 24 }}>
        <button
          onClick={handleRun}
          disabled={!prompt.trim() || selected.size === 0 || running}
          style={{
            padding: "12px 24px", borderRadius: 12, border: "none", fontWeight: 700, fontSize: 14,
            cursor: (!prompt.trim() || selected.size === 0 || running) ? "not-allowed" : "pointer",
            background: (!prompt.trim() || selected.size === 0 || running) ? "var(--onyx-bg-2)" : "linear-gradient(90deg,#4dd0ff,#b48dff)",
            color: (!prompt.trim() || selected.size === 0 || running) ? "var(--onyx-text-faint)" : "#06121b",
          }}
        >
          {running ? "Generating…" : `Generate (~${selectedCredits} credits total)`}
        </button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
        {COMPARE_MODELS.filter(m => selected.has(m.id)).map(m => {
          const r = results[m.id] || IDLE_RESULT;
          return (
            <div key={m.id} style={{ border: "1px solid var(--onyx-hairline-strong)", borderRadius: 12, overflow: "hidden", background: "var(--onyx-bg-2)" }}>
              <div style={{ aspectRatio: "9/16", background: "#000", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {r.status === "completed" && r.videoUrl ? (
                  <video src={r.videoUrl} controls poster={r.thumbnailUrl || undefined} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
                ) : r.status === "failed" ? (
                  <span style={{ fontSize: 12, color: "#f87171", padding: 12, textAlign: "center" }}>{r.error}</span>
                ) : r.status === "idle" ? (
                  <span style={{ fontSize: 12, color: "var(--onyx-text-faint)" }}>Not started</span>
                ) : (
                  <span style={{ fontSize: 12, color: "var(--onyx-text-faint)" }}>{r.status === "submitting" ? "Starting…" : "Generating…"}</span>
                )}
              </div>
              <div style={{ padding: "10px 12px", fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <span>{m.label}</span>
                {r.status === "completed" && r.videoUrl && (
                  <ReportOutputButton itemId={`compare:${r.jobId || m.id}`} kind="compare_video" url={r.videoUrl} className="" />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
