import React, { useEffect, useState } from "react";
import { getAuthHeaders } from "../utils/auth.js";
import { requestCopy, captionBody, fetchCopyCost, hashtagsToText, hashtagsFromText, createRequestGate, isCopyPlatform } from "../utils/copyWriter.js";

// Publish: writes a caption and up to 5 hashtags for the chosen platform. The suggestion is shown in
// its own editable box; the caption and hashtag fields only change when "Use this" is pressed.
// Charged per request (1 credit); the server refunds it if it cannot write one.
//   onUse  called with (caption, hashtagsText)
const MAX_TAGS = 5;
const field = { width: "100%", boxSizing: "border-box", background: "var(--onyx-bg-2)", border: "1px solid var(--onyx-hairline-strong)", color: "var(--onyx-text)", borderRadius: 8, padding: "12px 14px", fontSize: 16, outline: "none" };
const btn = { minHeight: 48, borderRadius: 10, fontSize: 15, fontWeight: 700, cursor: "pointer", padding: "0 16px", border: "1px solid var(--onyx-hairline-strong)", background: "var(--onyx-surface)", color: "var(--onyx-text)" };
const primary = { ...btn, border: "none", background: "var(--btn-primary-grad)", color: "var(--btn-primary-text)" };

export default function CaptionSuggest({ platform, platformLabel, project, onUse }) {
  const [phase, setPhase] = useState("idle"); // idle | loading | done | error
  const [caption, setCaption] = useState("");
  const [tags, setTags] = useState("");
  const [removed, setRemoved] = useState(0);
  const [error, setError] = useState("");
  const [cost, setCost] = useState(1);

  const [gate] = useState(createRequestGate);

  // A suggestion belongs to one reel and one platform. When either changes, drop what is showing (edits
  // included) and make any request still in flight stale, so its reply cannot land on the new reel.
  useEffect(() => {
    gate.reset();
    setPhase("idle"); setCaption(""); setTags(""); setRemoved(0); setError("");
  }, [project?.id, platform, gate]);

  const ready = isCopyPlatform(platform) && !!project;
  async function write() {
    setPhase("loading"); setError("");
    const token = gate.next();
    fetchCopyCost({ getHeaders: getAuthHeaders }).then((c) => { if (gate.isCurrent(token)) setCost(c.caption); });
    const r = await requestCopy("caption", captionBody({ platform, project }), { getHeaders: getAuthHeaders });
    if (!gate.isCurrent(token)) return; // the reel or platform changed while this was running
    if (!r.ok) { setError(r.error); setPhase("error"); return; }
    setCaption(r.data.caption || "");
    setTags(hashtagsToText(r.data.hashtags));
    setRemoved((r.data.removed || []).length);
    setPhase("done");
  }

  const tagCount = hashtagsFromText(tags).length;
  const creditText = `${cost} credit${cost === 1 ? "" : "s"}`;
  return (
    <div style={{ marginBottom: 14 }}>
      {phase === "idle" || phase === "error" || phase === "loading" ? (
        <div>
          <button type="button" onClick={write} disabled={!ready || phase === "loading"}
            style={{ ...primary, width: "100%", opacity: !ready || phase === "loading" ? 0.6 : 1, cursor: !ready ? "not-allowed" : "pointer" }}>
            {phase === "loading" ? "Writing…" : `✨ Write caption & hashtags for ${platformLabel || "this platform"} · ${creditText}`}
          </button>
          {!isCopyPlatform(platform) ? <div style={{ fontSize: 12, color: "var(--onyx-text-faint)", marginTop: 6 }}>Pick Instagram, TikTok, LinkedIn or YouTube first. The caption is written for it.</div> : null}
          {phase === "error" ? <div role="alert" style={{ fontSize: 13, color: "#f87171", marginTop: 8, lineHeight: 1.5 }}>{error}</div> : null}
        </div>
      ) : (
        <div style={{ border: "1px solid var(--onyx-hairline-strong)", borderRadius: 12, padding: 12, background: "var(--onyx-surface)" }}>
          <div style={{ fontSize: 12, color: "var(--onyx-text-dim)", marginBottom: 8 }}>
            Suggestion for {platformLabel}. Edit it, then press Use. Your caption box isn't changed until you do.
          </div>
          <label style={{ fontSize: 12, color: "var(--onyx-text-dim)" }} htmlFor="suggested-caption">Caption</label>
          <textarea id="suggested-caption" value={caption} onChange={(e) => setCaption(e.target.value)} rows={5} style={{ ...field, resize: "vertical", marginTop: 4, marginBottom: 10 }} />
          <label style={{ fontSize: 12, color: "var(--onyx-text-dim)" }} htmlFor="suggested-tags">Hashtags</label>
          <input id="suggested-tags" value={tags} onChange={(e) => setTags(e.target.value)} style={{ ...field, marginTop: 4 }} autoCapitalize="none" autoCorrect="off" />
          <div style={{ fontSize: 12, marginTop: 4, color: tagCount > MAX_TAGS ? "#fbbf24" : "var(--onyx-text-faint)" }}>
            {tagCount}/{MAX_TAGS} hashtags{tagCount > MAX_TAGS ? ". More than 5 usually hurts, and Instagram only allows 5." : ""}
          </div>
          {removed > 0 ? <div style={{ fontSize: 12, marginTop: 6, color: "var(--onyx-text-faint)" }}>Left out {removed} “comment/tag/follow” style line{removed === 1 ? "" : "s"}, because platforms mark those as engagement bait.</div> : null}
          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 8, marginTop: 12 }}>
            <button type="button" onClick={() => { onUse(caption, tags); setPhase("idle"); }} disabled={!caption.trim()} style={{ ...primary, opacity: caption.trim() ? 1 : 0.6 }}>Use this</button>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <button type="button" onClick={() => setPhase("idle")} style={btn}>Dismiss</button>
              <button type="button" onClick={write} style={btn}>Retry · {creditText}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
