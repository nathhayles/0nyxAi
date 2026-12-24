import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { getAuthHeaders } from "../utils/auth.js";
import { fitImage } from "../utils/frameImages.js";

// "Add your logo": fits a logo onto a canvas in the reel's shape. The preview
// is made by the server, so it is exactly what gets saved.
export default function AddLogoModal({ ratio, brandId, canUseStart, canUseEnd, onUse, onClose }) {
  const [file, setFile] = useState(null);
  const [choice, setChoice] = useState("auto");
  const [custom, setCustom] = useState("#101828");
  const [brandColor, setBrandColor] = useState(null);
  const [padding, setPadding] = useState(12);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!brandId) return;
    (async () => {
      try {
        const res = await fetch(`/api/brands/${brandId}`, { headers: await getAuthHeaders() });
        const data = await res.json();
        setBrandColor((data.brand || data).primary_color || null);
      } catch { /* no brand colour to offer */ }
    })();
  }, [brandId]);

  const background = { auto: "auto", white: "#ffffff", black: "#000000", brand: brandColor || "auto", custom }[choice];

  useEffect(() => {
    if (!file) return undefined;
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const data = await fitImage({ headers: await getAuthHeaders(), file, ratio, background, padding, preview: true });
        if (!stale) { setPreview(data); setError(""); }
      } catch (e) {
        if (!stale) { setPreview(null); setError(e.message); }
      }
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [file, ratio, background, padding]);

  const use = async (field) => {
    setSaving(true);
    try {
      const data = await fitImage({ headers: await getAuthHeaders(), file, ratio, background, padding });
      onUse(field, data.url);
      onClose();
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };

  const swatch = (id, label) => (
    <button key={id} type="button" className="sceneSmallBtn" onClick={() => setChoice(id)}
      aria-pressed={choice === id}
      style={{ borderColor: choice === id ? "var(--onyx-cyan)" : undefined, color: choice === id ? "var(--onyx-cyan)" : undefined }}>
      {label}
    </button>
  );

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Add your logo" onClick={(e) => { e.stopPropagation(); onClose(); }}
      style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()}
        style={{ width: 380, maxWidth: "100%", maxHeight: "100%", overflowY: "auto", background: "var(--onyx-surface)", color: "var(--onyx-text)", border: "1px solid var(--onyx-hairline-strong)", borderRadius: 12, padding: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <strong>Add your logo</strong>
          <button type="button" className="sceneSmallBtn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <label style={{ display: "inline-block", marginBottom: 10 }}>
          <input type="file" accept="image/png,image/jpeg,image/webp" style={{ display: "none" }}
            onChange={(e) => { setPreview(null); setError(""); setFile(e.target.files?.[0] || null); }} />
          <span className="sceneSmallBtn" style={{ cursor: "pointer", display: "inline-block" }}>{file ? "Choose another" : "Choose logo"}</span>
        </label>
        <div style={{ minHeight: 160, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--onyx-inset)", borderRadius: 8, padding: 8, marginBottom: 10 }}>
          {preview
            ? <img src={preview.preview} alt="Preview of your logo on the canvas" style={{ maxWidth: "100%", maxHeight: 260, border: "1px solid var(--onyx-hairline-strong)" }} />
            : <span style={{ fontSize: 12, opacity: 0.6 }}>{file ? "Preparing preview…" : `PNG, JPEG or WebP. Canvas: ${ratio}`}</span>}
        </div>
        {preview?.enlarged > 2 && <div style={{ fontSize: 12, color: "#f5a524", marginBottom: 8 }}>This logo is small and may look soft. A larger file will look sharper.</div>}
        {error && <div style={{ fontSize: 12, color: "#ff6b6b", marginBottom: 8 }}>{error}</div>}
        <div style={{ fontSize: 11, opacity: 0.6, marginBottom: 4 }}>Background</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
          {swatch("auto", "Auto")}{swatch("white", "White")}{swatch("black", "Black")}
          {brandColor && swatch("brand", "Brand")}
          {swatch("custom", "Custom")}
          {choice === "custom" && <input type="color" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Background colour" />}
        </div>
        <label style={{ display: "block", fontSize: 11, marginBottom: 12 }}>
          Padding {padding}%
          <input type="range" min="0" max="40" value={padding} onChange={(e) => setPadding(Number(e.target.value))} style={{ width: "100%" }} />
        </label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {canUseEnd && <button type="button" className="sceneSmallBtn" disabled={!preview || saving} onClick={() => use("endImageUrl")}>{saving ? "Saving…" : "Use as end frame"}</button>}
          {canUseStart && <button type="button" className="sceneSmallBtn" disabled={!preview || saving} onClick={() => use("sourceImageUrl")}>Use as start image</button>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
