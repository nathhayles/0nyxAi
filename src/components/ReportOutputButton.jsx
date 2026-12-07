// Small "Report" control for AI-generated media (src/utils/reportOutput.js).
// Opens a short form (reason + optional details) and sends it to the
// existing feedback endpoint.
import { useState } from "react";
import { createPortal } from "react-dom";
import { getAuthHeaders } from "../utils/auth.js";
import { REPORT_REASONS, buildReportPayload } from "../utils/reportOutput.js";

// Inline so the control and its dialog look right outside the editor too
// (.smallBtn / .sceneSmallBtn live in styles/editor.css, which only the
// editor loads).
const baseBtn = { padding: "6px 12px", minHeight: 32, borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: "pointer", background: "var(--onyx-surface-2, #1f2937)", border: "1px solid var(--onyx-hairline-strong, rgba(255,255,255,0.14))", color: "var(--onyx-text-dim, #cbd5e1)" };
const primaryBtn = { ...baseBtn, background: "var(--onyx-cyan, #4dd0ff)", border: "1px solid var(--onyx-cyan, #4dd0ff)", color: "#06121b" };

export default function ReportOutputButton({ itemId, kind = "media", url, style, className = "sceneSmallBtn" }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const close = () => { setOpen(false); setReason(""); setDetails(""); setError(""); setSent(false); };

  async function submit() {
    const payload = buildReportPayload({ itemId, kind, url, reason, details });
    if (!payload) { setError("Please choose a reason."); return; }
    setSending(true);
    setError("");
    try {
      const headers = { "Content-Type": "application/json", ...(await getAuthHeaders()) };
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers,
        body: JSON.stringify({ ...payload, pageUrl: window.location.href }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't send the report. Please try again.");
      setSent(true);
    } catch (err) {
      setError(err.message);
    }
    setSending(false);
  }

  return (
    <>
      <button
        type="button"
        className={className}
        title="Report this output"
        aria-label="Report this AI-generated output"
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}
        style={className ? style : { ...baseBtn, ...style }}
      >
        ⚑ Report
      </button>
      {open && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report this output"
          onClick={(e) => { e.stopPropagation(); close(); }}
          style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ width: "100%", maxWidth: 380, background: "var(--onyx-surface, #0d1117)", border: "1px solid var(--onyx-hairline-strong, rgba(255,255,255,0.14))", borderRadius: 12, padding: 18, color: "var(--onyx-text)" }}
          >
            {sent ? (
              <>
                <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>Thanks — report sent</div>
                <div style={{ fontSize: 13, color: "var(--onyx-text-dim)", marginBottom: 14 }}>We'll review this output.</div>
                <button type="button" className="smallBtn primary" style={primaryBtn} onClick={close}>Close</button>
              </>
            ) : (
              <>
                <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Report this output</div>
                <div style={{ display: "grid", gap: 6, marginBottom: 10 }}>
                  {REPORT_REASONS.map((r) => (
                    <label key={r.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                      <input type="radio" name="report-reason" value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} />
                      {r.label}
                    </label>
                  ))}
                </div>
                <textarea
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Anything else we should know (optional)"
                  maxLength={1000}
                  rows={3}
                  style={{ width: "100%", boxSizing: "border-box", fontSize: 13, padding: 8, borderRadius: 8, border: "1px solid var(--onyx-hairline-strong, rgba(255,255,255,0.14))", background: "var(--onyx-bg)", color: "var(--onyx-text)", marginBottom: 10 }}
                />
                {error && <div style={{ fontSize: 12, color: "#f87171", marginBottom: 8 }}>{error}</div>}
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                  <button type="button" className="smallBtn" style={baseBtn} onClick={close} disabled={sending}>Cancel</button>
                  <button type="button" className="smallBtn primary" style={{ ...primaryBtn, opacity: sending || !reason ? 0.5 : 1, cursor: sending || !reason ? "not-allowed" : "pointer" }} onClick={submit} disabled={sending || !reason}>
                    {sending ? "Sending…" : "Send report"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
