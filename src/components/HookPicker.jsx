import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getAuthHeaders } from "../utils/auth.js";
import { requestCopy, hooksBody, fetchCopyCost, createRequestGate } from "../utils/copyWriter.js";

// "3 hooks": writes three options for a script's opening and lets the person pick one.
// Nothing about the script changes until a hook's "Use this hook" button is pressed; closing, pressing
// Escape or tapping outside leaves it exactly as it was. Charged per request (1 credit), refunded by the
// server if it cannot write them.
//
// Phone: a bottom sheet (full width, thumb-reachable, 48px buttons, keeps clear of the home bar).
// Desktop: a centred dialog.
//   script    the text the hooks are written for        mode     "scene" (rewrites the scene's narration)
//   context   the rest of the reel/script, for context          or "opening" (replaces the first line only)
//   replacing what the pick will replace, shown to the person
//   onPick    called with the chosen text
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

const btn = { minHeight: 48, borderRadius: 10, fontSize: 15, fontWeight: 700, cursor: "pointer", padding: "0 16px", border: "1px solid var(--onyx-hairline-strong)", background: "var(--onyx-surface)", color: "var(--onyx-text)" };
const primary = { ...btn, border: "none", background: "var(--btn-primary-grad)", color: "var(--btn-primary-text)" };

export default function HookPicker({ open, onClose, script, context = "", mode = "scene", platform = "general", replacing = "", onPick }) {
  const narrow = useNarrow();
  const [phase, setPhase] = useState("idle"); // idle | loading | done | error
  const [hooks, setHooks] = useState([]);
  const [error, setError] = useState("");
  const [cost, setCost] = useState(1);
  const dialogRef = useRef(null);
  // Parents pass a new inline onClose on every render. Keeping it in a ref means the effect below depends on
  // `open` alone: it runs when the picker opens (and cleans up when it closes), never because the parent
  // re-rendered, so a re-render cannot wipe the options or a request in flight.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [gate] = useState(createRequestGate);

  useEffect(() => {
    if (!open) return undefined;
    gate.reset();
    setPhase("idle"); setHooks([]); setError("");
    let alive = true;
    fetchCopyCost({ getHeaders: getAuthHeaders }).then((c) => { if (alive) setCost(c.hooks); });
    dialogRef.current?.focus();
    const onKey = (e) => { if (e.key === "Escape") onCloseRef.current?.(); };
    window.addEventListener("keydown", onKey);
    return () => { alive = false; gate.reset(); window.removeEventListener("keydown", onKey); };
  }, [open, gate]);

  if (!open) return null;

  async function write() {
    setPhase("loading"); setError("");
    const token = gate.next();
    const r = await requestCopy("hooks", hooksBody({ script, mode, platform, context }), { getHeaders: getAuthHeaders });
    if (!gate.isCurrent(token)) return; // the picker was closed or re-opened meanwhile
    if (!r.ok) { setError(r.error); setPhase("error"); return; }
    setHooks(r.data.hooks || []);
    setPhase("done");
  }

  const creditText = `${cost} credit${cost === 1 ? "" : "s"}`;
  const sheet = narrow
    ? { position: "fixed", left: 0, right: 0, bottom: 0, maxHeight: "88dvh", borderRadius: "18px 18px 0 0", paddingBottom: "max(16px, env(safe-area-inset-bottom))" }
    : { position: "fixed", top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: "min(560px, 92vw)", maxHeight: "86vh", borderRadius: 16, paddingBottom: 16 };

  // In a portal: the scene cards are draggable and may sit inside transformed parents, which would
  // break position: fixed.
  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 1200 }}>
      <div onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.6)" }} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Choose an opening hook"
        tabIndex={-1}
        style={{ ...sheet, overflowY: "auto", background: "var(--onyx-bg-2)", color: "var(--onyx-text)", border: "1px solid var(--onyx-hairline-strong)", padding: "18px 16px 0", boxSizing: "border-box", outline: "none", WebkitOverflowScrolling: "touch" }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 6 }}>
          <div style={{ fontSize: 17, fontWeight: 800 }}>3 hooks</div>
          <button type="button" onClick={onClose} aria-label="Close" style={{ ...btn, minWidth: 48, padding: 0, fontSize: 18 }}>✕</button>
        </div>

        {replacing ? (
          <div style={{ fontSize: 13, color: "var(--onyx-text-dim)", marginBottom: 12, lineHeight: 1.5 }}>
            {mode === "opening" ? "Replaces the opening line:" : "Replaces this scene's narration:"}{" "}
            <span style={{ color: "var(--onyx-text)" }}>“{replacing.length > 140 ? `${replacing.slice(0, 140)}…` : replacing}”</span>
          </div>
        ) : null}

        <div aria-live="polite">
          {phase === "idle" && (
            <div>
              <p style={{ fontSize: 14, lineHeight: 1.55, color: "var(--onyx-text-dim)", margin: "0 0 14px" }}>
                Writes three different openings from your script. Nothing changes until you pick one. If it can't write them, your credit comes back.
              </p>
              <button type="button" onClick={write} style={{ ...primary, width: "100%" }}>Write 3 hooks · {creditText}</button>
            </div>
          )}

          {phase === "loading" && (
            <div style={{ padding: "26px 0", textAlign: "center", color: "var(--onyx-text-dim)", fontSize: 14 }}>Writing three options…</div>
          )}

          {phase === "error" && (
            <div>
              <div role="alert" style={{ fontSize: 14, lineHeight: 1.5, color: "#f87171", marginBottom: 12 }}>{error}</div>
              <button type="button" onClick={write} style={{ ...primary, width: "100%" }}>Try again · {creditText}</button>
            </div>
          )}

          {phase === "done" && (
            <div style={{ display: "grid", gap: 10 }}>
              {hooks.map((h, i) => (
                <div key={`${i}-${h.text}`} style={{ border: "1px solid var(--onyx-hairline-strong)", borderRadius: 12, padding: 12, background: "var(--onyx-surface)" }}>
                  {h.archetype ? <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: 0.6, color: "var(--onyx-text-faint)", marginBottom: 6 }}>{h.archetype}</div> : null}
                  <div style={{ fontSize: 15, lineHeight: 1.55, marginBottom: 10, overflowWrap: "anywhere" }}>{h.text}</div>
                  <button type="button" onClick={() => { onPick(h.text); onClose?.(); }} style={{ ...primary, width: "100%" }}>Use this hook</button>
                </div>
              ))}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <button type="button" onClick={onClose} style={btn}>Keep mine</button>
                <button type="button" onClick={write} style={btn}>3 more · {creditText}</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
