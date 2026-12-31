// Hook title card: one big line over a colour or a picture, previewed free, then put on the start of the reel.
import React, { useEffect, useState } from "react";
import { priceText, confirmText, previewImage, startRender, waitForRender } from "../utils/motionTemplates.js";

export default function HookCardForm({ price, brand, brandId, ratio, field, label, fileField, images, locked, onAdd, onClose }) {
  const [headline, setHeadline] = useState("");
  const [small, setSmall] = useState("");
  const [brandColor, setColor] = useState(/^#[0-9a-f]{6}$/i.test(brand?.primary_color || "") ? brand.primary_color : "#3b6eff");
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const fields = { template: "hook", headline, label: small, brandColor, images, brandId };
  const ready = headline.trim() && !busy && !locked;
  const run = async (what, work) => {
    setBusy(what); setError("");
    try { await work(); } catch (err) { setError(err.message); }
    setBusy("");
  };
  const showPreview = () => run("Making a preview…", async () => setPreview(await previewImage(fields)));
  const render = () => run("Sending…", async () => {
    const { jobId } = await startRender(fields, price.credits);
    setBusy("Waiting to render…");
    const job = await waitForRender(jobId, { onStatus: (s) => setBusy(s === "queued" ? "Waiting for other renders to finish…" : "Rendering (under a minute)…") });
    onAdd({ ...job, headline: "", hookCard: true }); // an opening line is not a name for the reel
  });

  return (<>
    <div style={{ flex: "1 1 340px" }}>
      <h3 style={{ margin: 0 }}>Hook card</h3>
      <p style={{ fontSize: 12, opacity: 0.7, margin: "4px 0 0" }}>2.5 seconds, 9:16, added as the first scene. Everything else moves 2.5 seconds later; music starts under the card. No AI video is used.{ratio !== "9:16" ? ` Your reel is ${ratio}, so the card would be cropped.` : ""}</p>
      <label style={label}>Hook line</label>
      <input style={field} maxLength={60} value={headline} onChange={(e) => setHeadline(e.target.value)} />
      <label style={label}>Small label above it (optional)</label>
      <input style={field} maxLength={24} value={small} onChange={(e) => setSmall(e.target.value)} />
      <label style={label}>Background picture (optional)</label>
      {fileField("background")}
      <label style={label}>Background colour (used when there is no picture)</label>
      <input type="color" value={brandColor} onChange={(e) => setColor(e.target.value)} />

      <p style={{ fontSize: 12.5, fontWeight: 600, margin: "14px 0 8px" }}>{priceText(price)}</p>
      {error && <p role="alert" style={{ color: "var(--st-danger,#ff8a8a)", fontSize: 12.5 }}>{error}</p>}
      {busy && <p style={{ fontSize: 12.5 }}>{busy}</p>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="btn-secondary" disabled={!ready} onClick={showPreview}>Free preview</button>
        <button className="btn-primary" disabled={!ready} onClick={render}>{confirmText(price)}</button>
        <button className="btn-secondary" onClick={onClose}>Close</button>
      </div>
      {busy && <p style={{ fontSize: 11.5, opacity: 0.6 }}>If you close this, a started render still finishes and appears in your Library.</p>}
    </div>
    <div style={{ flex: "0 0 270px", margin: "0 auto" }}>
      {preview
        ? <img src={preview} alt="Preview of the hook card" style={{ width: 270, borderRadius: 10 }} />
        : <div style={{ width: 270, height: 480, borderRadius: 10, border: "1px dashed var(--onyx-border,#2b3442)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, opacity: 0.6, textAlign: "center", padding: 12, boxSizing: "border-box" }}>Preview shows the finished card</div>}
    </div>
  </>);
}
