import { useEffect, useMemo, useRef, useState } from "react";
import { referenceNote } from "../utils/createCost.js";
import { useNavigate } from "react-router-dom";
import { getAuthHeaders } from "../utils/auth.js";
import ReportOutputButton from "../components/ReportOutputButton.jsx";
import { useVideoModels } from "../utils/videoModels.js";
import {
  MAX_COMPARE_MODELS, COMPARE_DURATION, COMPARE_ASPECT_RATIO, IDLE_RESULT,
  compareModelsFrom, initialSelection, toggleSelection, quoteMatches, createQuoteGate, runQuoteRequest, createRunGuard, runCompare, settledSummary, summaryLines, buildReelFromClip,
} from "../utils/compareLogic.js";

// Model comparison. Pick 2-3 models, see the server's exact price, confirm, then
// the same prompt runs on each (one independent job per model, so a failure on
// one is refunded by the server and never touches the others). The logic lives
// in utils/compareLogic.js (tested); this file is only the screen.
// Models come from GET /api/kling/models, the same list as every other picker.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default function ComparePage() {
  const navigate = useNavigate();
  const allModels = useVideoModels();
  const models = useMemo(() => compareModelsFrom(allModels), [allModels]);
  const [prompt, setPrompt] = useState("");
  const [selected, setSelected] = useState(initialSelection);
  const [quote, setQuote] = useState(null);        // null | { loading } | { error } | { perModel, total }
  const [results, setResults] = useState({});
  const [running, setRunning] = useState(false);
  const [summary, setSummary] = useState(null);
  const [usingClip, setUsingClip] = useState(null);
  const [clipError, setClipError] = useState("");
  const [runIds, setRunIds] = useState([]);          // the models the last run STARTED (not the live selection)

  // One run at a time (set synchronously, before any await), and polling stops when the page is left.
  const runGuard = useRef(null);
  if (!runGuard.current) runGuard.current = createRunGuard();
  const abortRef = useRef(null);
  useEffect(() => {
    abortRef.current = new AbortController();
    return () => abortRef.current.abort();
  }, []);

  // A price is only ever shown for the exact prompt and models it was worked out for.
  // Any change to either drops the price and makes a request still in flight stale (gate),
  // and the inputs are locked while a price is loading, so a late answer can't overwrite it.
  const gateRef = useRef(null);
  if (!gateRef.current) gateRef.current = createQuoteGate();
  const latest = useRef({ prompt, selected });
  latest.current = { prompt, selected };
  useEffect(() => {
    gateRef.current.invalidate();
    setQuote(null);
  }, [prompt, selected]);

  const locked = running || !!quote?.loading;
  const quoteOk = quoteMatches(quote, prompt, selected);
  const canQuote = prompt.trim() && selected.length >= 2 && !locked;
  const atCap = selected.length >= MAX_COMPARE_MODELS;

  async function handleQuote() {
    if (!canQuote) return;
    setClipError("");
    setQuote({ loading: true });
    const { applied, quote: result } = await runQuoteRequest({
      gate: gateRef.current, fetchFn: fetch, headers: await getAuthHeaders(),
      prompt: prompt.trim(), selected, getCurrent: () => latest.current,
    });
    if (applied) setQuote(result);
  }

  async function handleConfirm() {
    if (!runGuard.current.tryStart()) return;       // a second click while a run is active does nothing
    const signal = abortRef.current.signal;
    try {
      if (running) return;
      if (!quoteMatches(quote, prompt, selected)) {
        // The price on screen is not for what is selected now: never charge on it.
        setQuote(null);
        setClipError("The prompt or the models changed since the price was shown. Please get the price again.");
        return;
      }
      const confirmed = quote;
      const ids = [...selected];
      setRunning(true); setSummary(null); setClipError(""); setRunIds(ids);
      setResults(Object.fromEntries(ids.map((id) => [id, IDLE_RESULT])));
      const final = await runCompare(ids, {
        prompt: prompt.trim(), fetchFn: fetch, getHeaders: getAuthHeaders, sleep, signal,
        onUpdate: (id, r) => { if (!signal.aborted) setResults((prev) => ({ ...prev, [id]: r })); },
      });
      if (signal.aborted) return;
      setSummary(settledSummary(final, confirmed, ids));
      setQuote(null);
    } finally {
      if (!signal.aborted) setRunning(false);
      runGuard.current.end();
    }
  }

  async function handleUseClip(m, r) {
    setUsingClip(m.id); setClipError("");
    try {
      const h = { ...(await getAuthHeaders()), "Content-Type": "application/json" };
      const res = await fetch("/api/reels", { method: "POST", headers: h, body: JSON.stringify(buildReelFromClip({ videoUrl: r.videoUrl, thumbnailUrl: r.thumbnailUrl, modelLabel: m.label, prompt })) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.id) throw new Error(data?.error || "Could not create the project");
      navigate(`/editor-v2?reelId=${data.id}`);
    } catch (e) {
      setClipError(e.message || "Could not create the project");
      setUsingClip(null);
    }
  }

  const label = (id) => models.find((m) => m.id === id)?.label || id;
  const shown = runIds.filter((id) => results[id]);

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 24px", color: "var(--onyx-text)" }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>Model Comparison</h1>
      <p style={{ fontSize: 13, color: "var(--onyx-text-faint)", marginBottom: 24 }}>
        Run one prompt on 2 or 3 models and compare the clips side by side. Each model makes one {COMPARE_DURATION}s {COMPARE_ASPECT_RATIO} clip. You see the exact price before anything is charged.
      </p>

      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="Describe the shot you want every model to generate…"
        rows={3}
        disabled={locked}
        aria-label="Prompt"
        style={{ width: "100%", padding: 12, borderRadius: 12, border: "1px solid var(--onyx-hairline-strong)", background: "var(--onyx-bg-2)", color: "var(--onyx-text)", boxSizing: "border-box", marginBottom: 16, fontFamily: "inherit", fontSize: 14 }}
      />

      <div style={{ fontSize: 13, marginBottom: 8, color: "var(--onyx-text-faint)" }}>
        Pick 2 to {MAX_COMPARE_MODELS} models ({selected.length} picked){atCap ? " — that's the maximum; untick one to swap." : ""}
      </div>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
        {models.map((m) => {
          const checked = selected.includes(m.id);
          const blocked = !checked && atCap;
          return (
            <label key={m.id} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, cursor: blocked || locked ? "not-allowed" : "pointer", opacity: blocked ? 0.5 : 1 }}>
              <input type="checkbox" checked={checked} onChange={() => setSelected((s) => toggleSelection(s, m.id))} disabled={locked || blocked} />
              {m.label}{m.premium ? " (premium)" : ""}
            </label>
          );
        })}
      </div>

      {!quoteOk && (
        <button
          onClick={handleQuote}
          disabled={!canQuote}
          style={{ padding: "12px 24px", borderRadius: 12, border: "none", fontWeight: 700, fontSize: 14, marginBottom: 12, cursor: canQuote ? "pointer" : "not-allowed",
            background: canQuote ? "linear-gradient(90deg,#4dd0ff,#b48dff)" : "var(--onyx-bg-2)", color: canQuote ? "#06121b" : "var(--onyx-text-faint)" }}
        >
          {quote?.loading ? "Getting the price…" : "See the exact price"}
        </button>
      )}
      {quote?.error && <div role="alert" style={{ fontSize: 13, color: "#f87171", marginBottom: 12 }}>{quote.error}</div>}

      {quoteOk && (
        <div role="group" aria-label="Price confirmation" style={{ border: "1px solid var(--onyx-hairline-strong)", borderRadius: 12, padding: 16, marginBottom: 20, background: "var(--onyx-bg-2)", maxWidth: 520 }}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>This will use {quote.total} credits</div>
          <ul style={{ margin: "0 0 10px", padding: 0, listStyle: "none", fontSize: 13 }}>
            {selected.map((id) => <li key={id} style={{ display: "flex", justifyContent: "space-between" }}><span>{label(id)}{quote.referenceSeconds?.[id] ? ` · ${referenceNote(quote.referenceSeconds[id])}` : ""}</span><span>{quote.perModel[id]} credits</span></li>)}
          </ul>
          <div style={{ fontSize: 12, color: "var(--onyx-text-faint)", marginBottom: 12 }}>
            Each model is charged on its own. If one fails, its credits come back automatically and the others are not affected.
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button onClick={handleConfirm} disabled={running} style={{ padding: "10px 20px", borderRadius: 10, border: "none", fontWeight: 700, cursor: "pointer", background: "linear-gradient(90deg,#4dd0ff,#b48dff)", color: "#06121b" }}>
              Confirm and generate
            </button>
            <button onClick={() => setQuote(null)} disabled={running} style={{ padding: "10px 20px", borderRadius: 10, border: "1px solid var(--onyx-hairline-strong)", background: "transparent", color: "var(--onyx-text)", cursor: "pointer" }}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {running && <div role="status" style={{ fontSize: 13, color: "var(--onyx-text-faint)", marginBottom: 12 }}>Generating… this can take a few minutes. Please stay on this page until it finishes. Jobs already started keep running and are charged, but this page stops tracking them if you leave.</div>}
      {summary && (
        <div role="status" style={{ fontSize: 13, marginBottom: 16 }}>
          {summaryLines(summary, label).join(" ")}
        </div>
      )}
      {clipError && <div role="alert" style={{ fontSize: 13, color: "#f87171", marginBottom: 12 }}>{clipError}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
        {shown.map((id) => {
          const r = results[id] || IDLE_RESULT;
          const m = { id, label: label(id) };
          return (
            <div key={id} style={{ border: "1px solid var(--onyx-hairline-strong)", borderRadius: 12, overflow: "hidden", background: "var(--onyx-bg-2)" }}>
              <div style={{ aspectRatio: "9/16", background: "#000", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {r.status === "completed" && r.videoUrl ? (
                  <video src={r.videoUrl} controls poster={r.thumbnailUrl || undefined} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
                ) : r.status === "failed" || r.status === "timeout" ? (
                  <span style={{ fontSize: 12, color: r.status === "failed" ? "#f87171" : "var(--onyx-text-faint)", padding: 12, textAlign: "center" }}>
                    {r.error}{r.refunded ? " Credits refunded." : ""}
                  </span>
                ) : (
                  <span style={{ fontSize: 12, color: "var(--onyx-text-faint)" }}>{r.status === "submitting" ? "Starting…" : "Generating…"}</span>
                )}
              </div>
              <div style={{ padding: "10px 12px", fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <span>{m.label}</span>
                {r.status === "completed" && r.videoUrl && (
                  <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <button onClick={() => handleUseClip(m, r)} disabled={usingClip !== null} style={{ fontSize: 12, padding: "4px 10px", borderRadius: 8, border: "1px solid var(--onyx-hairline-strong)", background: "transparent", color: "var(--onyx-text)", cursor: usingClip ? "wait" : "pointer" }}>
                      {usingClip === id ? "Opening…" : "Use this clip"}
                    </button>
                    <ReportOutputButton itemId={`compare:${r.jobId || id}`} kind="compare_video" url={r.videoUrl} className="" />
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
