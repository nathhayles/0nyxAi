import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getAuthHeaders } from "../utils/auth.js";
import { buildSnapInputs, gridTimes, planSnap, BEAT_STEPS, DEFAULT_STEP } from "../utils/beatSnap.js";
import { requestBeats, fetchBeatsCost, LOOSE_STEADINESS } from "../utils/beatsApi.js";
import { probeAll } from "../utils/probeDuration.js";
import { createRequestGate } from "../utils/copyWriter.js";

// "Snap cuts to beat". Analyses the music (1 credit per track; snapping the same track again is free), then
// moves every cut between scenes to the nearest beat line, every 1, 2, 4 (default) or 8 beats. The sheet shows
// the result BEFORE anything changes (old and new cuts on a strip, and a line per cut); "Apply" changes the
// timeline in one step, and "Undo" goes back in one click. A scene that cannot snap keeps its cut and says why.
//
// Phone: a bottom sheet (full width, 48 px buttons, 16 px inputs, clear of the home bar). Desktop: a dialog.
//   timelineState / scenes   the editor's state             onApply   called with the planned changes
//   onUndo                   the editor's one-step undo
const beatsCache = new Map(); // track url -> analysis result, kept for the session (re-opening costs nothing)

function useNarrow() {
  const query = "(max-width: 640px)";
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return undefined;
    const on = () => setNarrow(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return narrow;
}

const btn = { minHeight: 48, borderRadius: 10, fontSize: 15, fontWeight: 700, cursor: "pointer", padding: "0 14px", border: "1px solid var(--onyx-hairline-strong)", background: "var(--onyx-surface)", color: "var(--onyx-text)" };
const primary = { ...btn, border: "none", background: "var(--btn-primary-grad)", color: "var(--btn-primary-text)" };
const label = { fontSize: 12, fontWeight: 700, letterSpacing: 0.4, textTransform: "uppercase", color: "var(--onyx-text-faint)", margin: "14px 0 6px" };
const fmt = (t) => `${t.toFixed(2)}s`;
const signed = (d) => `${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(2)}s`;
const COLORS = { snapped: "#34d399", flagged: "#f87171", aligned: "#94a3b8" };

export default function BeatSnapSheet({ open, onClose, timelineState, scenes, onApply, onUndo }) {
  const narrow = useNarrow();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [gate] = useState(createRequestGate);
  const dialogRef = useRef(null);

  const { music, clips, voiceMin, locked } = useMemo(() => buildSnapInputs({ timelineState, scenes }), [timelineState, scenes]);
  const [phase, setPhase] = useState("idle"); // idle | analysing | ready | error | applied | undone
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [cost, setCost] = useState(1);
  const [everyN, setEveryN] = useState(DEFAULT_STEP);
  const [nudgeMs, setNudgeMs] = useState(0);
  const [beatPhase, setBeatPhase] = useState(0);
  const [sourceLengths, setSourceLengths] = useState(null);
  const [applied, setApplied] = useState(null);

  // Reset when the sheet OPENS only (not on every parent render).
  useEffect(() => {
    if (!open) return undefined;
    gate.reset();
    setError(""); setNudgeMs(0); setBeatPhase(0); setEveryN(DEFAULT_STEP); setApplied(null); setSourceLengths(null);
    const cached = music?.src ? beatsCache.get(music.src) : null;
    setData(cached || null);
    setPhase(cached ? "ready" : "idle");
    let alive = true;
    fetchBeatsCost({ getHeaders: getAuthHeaders }).then((c) => { if (alive) setCost(c); });
    dialogRef.current?.focus();
    const onKey = (e) => { if (e.key === "Escape") onCloseRef.current?.(); };
    window.addEventListener("keydown", onKey);
    return () => { alive = false; gate.reset(); window.removeEventListener("keydown", onKey); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, gate]);

  // How long each video file is (so no clip is stretched past its source). Runs once the beats are known.
  const videoSig = clips.filter((c) => c.kind === "video").map((c) => `${c.id}|${c.src}`).join(",");
  const haveBeats = phase === "ready" || phase === "applied" || phase === "undone";
  useEffect(() => {
    if (!open || !haveBeats) return undefined;
    let alive = true;
    probeAll(clips.filter((c) => c.kind === "video").map((c) => ({ key: c.id, src: c.src }))).then((r) => { if (alive) setSourceLengths(r); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, haveBeats, videoSig]);

  const grid = useMemo(() => (data ? gridTimes({ beats: data.beats, music, everyN, phase: beatPhase, nudge: nudgeMs / 1000 }) : []), [data, music, everyN, beatPhase, nudgeMs]);
  const plan = useMemo(() => (sourceLengths && data ? planSnap({ clips, grid, sourceLengths, voiceMin, locked }) : null), [clips, grid, sourceLengths, voiceMin, locked, data]);

  if (!open) return null;

  async function analyse() {
    if (!music?.src) return;
    setPhase("analysing"); setError("");
    const token = gate.next();
    const r = await requestBeats(music.src, { getHeaders: getAuthHeaders });
    if (!gate.isCurrent(token)) return;
    if (!r.ok) { setError(r.error); setPhase("error"); return; }
    beatsCache.set(music.src, r.data);
    setData(r.data); setPhase("ready");
  }
  function apply() {
    if (!plan || !plan.changes.length) return;
    onApply(plan.changes);
    setApplied({ snapped: plan.summary.snapped, flagged: plan.summary.flagged });
    setPhase("applied");
  }
  function undo() { onUndo?.(); setPhase("undone"); }

  const total = clips.length ? Math.max(...clips.map((c) => c.startTime + (c.trimEnd - c.trimStart))) : 0;
  const numberOf = Object.fromEntries(clips.map((c) => [c.id, c.number]));
  const phaseShown = (((beatPhase % everyN) + everyN) % everyN) + 1;
  const loose = data && data.steadiness != null && data.steadiness < LOOSE_STEADINESS;
  const creditText = `${cost} credit${cost === 1 ? "" : "s"}`;
  const sheet = narrow
    ? { position: "fixed", left: 0, right: 0, bottom: 0, maxHeight: "92dvh", borderRadius: "18px 18px 0 0", paddingBottom: "max(16px, env(safe-area-inset-bottom))" }
    : { position: "fixed", top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: "min(640px, 94vw)", maxHeight: "88vh", borderRadius: 16, paddingBottom: 16 };

  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 1300 }}>
      <div onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.6)" }} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Snap cuts to beat" tabIndex={-1}
        style={{ ...sheet, overflowY: "auto", background: "var(--onyx-bg-2)", color: "var(--onyx-text)", border: "1px solid var(--onyx-hairline-strong)", padding: "18px 16px 0", boxSizing: "border-box", outline: "none", WebkitOverflowScrolling: "touch" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div style={{ fontSize: 17, fontWeight: 800 }}>🎵 Snap cuts to beat</div>
          <button type="button" onClick={onClose} aria-label="Close" style={{ ...btn, minWidth: 48, padding: 0, fontSize: 18 }}>✕</button>
        </div>
        <div style={{ fontSize: 13, color: "var(--onyx-text-dim)", margin: "4px 0 8px" }}>
          {music ? <>Music: <span style={{ color: "var(--onyx-text)" }}>{music.label}</span></> : "Add music to the reel first."}
        </div>

        <div aria-live="polite">
          {phase === "idle" && music && (
            <div>
              <p style={{ fontSize: 14, lineHeight: 1.55, color: "var(--onyx-text-dim)", margin: "0 0 14px" }}>
                Finds the beats in your music, then moves each cut between scenes onto the nearest beat. You see the result first, and nothing changes until you press Apply.
                Costs {creditText} for this track; snapping it again is free. If the analysis fails, your credit comes back.
              </p>
              <button type="button" onClick={analyse} style={{ ...primary, width: "100%" }}>Analyse the music · {creditText}</button>
            </div>
          )}
          {phase === "analysing" && <div style={{ padding: "26px 0", textAlign: "center", color: "var(--onyx-text-dim)", fontSize: 14 }}>Listening for the beat… this can take up to a minute for a long track.</div>}
          {phase === "error" && (
            <div>
              <div role="alert" style={{ fontSize: 14, lineHeight: 1.5, color: "#f87171", marginBottom: 12 }}>{error}</div>
              <button type="button" onClick={analyse} style={{ ...primary, width: "100%" }}>Try again</button>
            </div>
          )}
        </div>

        {data && haveBeats && (
          <div>
            <div style={{ fontSize: 14, margin: "2px 0 4px" }}>
              <strong>{Math.round(data.bpm)} BPM</strong> · {data.beats.length} beats found
              {data.analysed_seconds < data.duration - 1 ? <span style={{ color: "var(--onyx-text-faint)" }}> (first {Math.round(data.analysed_seconds / 60)} min)</span> : null}
            </div>
            {loose ? <div role="note" style={{ fontSize: 13, lineHeight: 1.5, color: "#fbbf24", margin: "4px 0" }}>This track's tempo is loose, so some beats may be off. Check the preview and use Shift if the first beat is wrong.</div> : null}

            <div style={label}>Cut every</div>
            <div role="radiogroup" aria-label="Cut every N beats" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
              {BEAT_STEPS.map((n) => (
                <button key={n} type="button" role="radio" aria-checked={everyN === n} onClick={() => setEveryN(n)}
                  style={{ ...btn, ...(everyN === n ? { background: "var(--btn-primary-grad)", color: "var(--btn-primary-text)", border: "none" } : {}) }}>
                  {n} {n === 1 ? "beat" : "beats"}
                </button>
              ))}
            </div>

            <div style={label}>Shift the beats</div>
            <div style={{ display: "grid", gridTemplateColumns: "48px 1fr 48px", gap: 8, alignItems: "center" }}>
              <button type="button" aria-label="Shift 10 milliseconds earlier" onClick={() => setNudgeMs((v) => Math.max(-250, v - 10))} style={{ ...btn, padding: 0 }}>−</button>
              <input type="range" min={-250} max={250} step={5} value={nudgeMs} onChange={(e) => setNudgeMs(Number(e.target.value))} aria-label="Shift in milliseconds" style={{ width: "100%", minHeight: 44 }} />
              <button type="button" aria-label="Shift 10 milliseconds later" onClick={() => setNudgeMs((v) => Math.min(250, v + 10))} style={{ ...btn, padding: 0 }}>+</button>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, color: "var(--onyx-text-dim)", marginTop: 2 }}>
              <span>{nudgeMs > 0 ? "+" : ""}{nudgeMs} ms</span>
              {nudgeMs !== 0 ? <button type="button" onClick={() => setNudgeMs(0)} style={{ ...btn, minHeight: 44, fontSize: 13 }}>Reset</button> : null}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "48px 1fr 48px", gap: 8, alignItems: "center", marginTop: 6 }}>
              <button type="button" aria-label="Start one beat earlier" onClick={() => setBeatPhase((v) => v - 1)} style={{ ...btn, padding: 0 }}>◀</button>
              <div style={{ textAlign: "center", fontSize: 13, color: "var(--onyx-text-dim)" }}>Counting from beat {phaseShown} of {everyN}</div>
              <button type="button" aria-label="Start one beat later" onClick={() => setBeatPhase((v) => v + 1)} style={{ ...btn, padding: 0 }}>▶</button>
            </div>

            <div style={label}>Preview</div>
            {!plan ? (
              <div style={{ fontSize: 13, color: "var(--onyx-text-dim)", padding: "10px 0" }}>Checking how long each clip is…</div>
            ) : (
              <div>
                <div role="img" aria-label={`${plan.summary.snapped} cuts will move, ${plan.summary.aligned} are already on the beat, ${plan.summary.flagged} cannot move`}
                  style={{ position: "relative", height: 84, background: "var(--onyx-surface)", border: "1px solid var(--onyx-hairline-strong)", borderRadius: 10, overflow: "hidden" }}>
                  {total > 0 && grid.filter((t) => t >= 0 && t <= total).map((t, i) => (
                    <div key={`g${i}`} style={{ position: "absolute", top: 0, bottom: 0, left: `${(t / total) * 100}%`, width: 1, background: "rgba(124,92,255,0.45)" }} />
                  ))}
                  {total > 0 && plan.cuts.map((c) => (
                    <React.Fragment key={c.index}>
                      <div title="Where the cut is now" style={{ position: "absolute", top: 8, left: `calc(${(c.fromTime / total) * 100}% - 5px)`, width: 10, height: 10, borderRadius: 5, border: `2px solid ${COLORS[c.status]}`, boxSizing: "border-box" }} />
                      {c.status === "snapped" ? <div title="Where it moves to" style={{ position: "absolute", bottom: 8, left: `calc(${(c.toTime / total) * 100}% - 5px)`, width: 10, height: 10, borderRadius: 5, background: COLORS.snapped }} /> : null}
                    </React.Fragment>
                  ))}
                </div>
                <div style={{ fontSize: 11, color: "var(--onyx-text-faint)", marginTop: 4 }}>Purple lines: the beats. Ring: the cut now. Dot: where it moves to. Red: cannot move.</div>
                <ul style={{ listStyle: "none", padding: 0, margin: "10px 0 0", display: "grid", gap: 6 }}>
                  {plan.cuts.map((c) => (
                    <li key={c.index} style={{ fontSize: 14, lineHeight: 1.45, padding: "8px 10px", borderRadius: 8, background: "var(--onyx-surface)", borderLeft: `4px solid ${COLORS[c.status]}` }}>
                      <strong>Scene {numberOf[c.leftId]} → {numberOf[c.rightId]}</strong>{" "}
                      {c.status === "snapped" ? `${fmt(c.fromTime)} → ${fmt(c.toTime)} (${signed(c.delta)})` : null}
                      {c.status === "aligned" ? `${fmt(c.fromTime)}: already on the beat` : null}
                      {c.status === "flagged" ? <span style={{ color: "#f87171" }}>stays at {fmt(c.fromTime)}: {c.reason}</span> : null}
                    </li>
                  ))}
                  {plan.cuts.length === 0 ? <li style={{ fontSize: 14, color: "var(--onyx-text-dim)" }}>This reel has one scene, so there are no cuts to move.</li> : null}
                </ul>
              </div>
            )}

            <div style={{ marginTop: 14, display: "grid", gap: 8 }}>
              {phase === "ready" && (
                <>
                  <button type="button" onClick={apply} disabled={!plan || plan.changes.length === 0} style={{ ...primary, width: "100%", opacity: !plan || plan.changes.length === 0 ? 0.5 : 1 }}>
                    {plan && plan.changes.length ? `Apply: move ${plan.summary.snapped} cut${plan.summary.snapped === 1 ? "" : "s"}` : "Nothing to move"}
                  </button>
                  <button type="button" onClick={onClose} style={btn}>Cancel</button>
                </>
              )}
              {phase === "applied" && (
                <>
                  <div role="status" style={{ fontSize: 14, color: "#34d399" }}>Moved {applied?.snapped} cut{applied?.snapped === 1 ? "" : "s"} to the beat.{applied?.flagged ? ` ${applied.flagged} could not move.` : ""}</div>
                  <button type="button" onClick={undo} style={{ ...primary, width: "100%" }}>Undo</button>
                  <button type="button" onClick={onClose} style={btn}>Done</button>
                </>
              )}
              {phase === "undone" && (
                <>
                  <div role="status" style={{ fontSize: 14, color: "var(--onyx-text-dim)" }}>Undone. Your cuts are back where they were.</div>
                  <button type="button" onClick={onClose} style={btn}>Close</button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
