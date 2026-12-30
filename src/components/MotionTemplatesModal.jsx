// Product promo template: fill in the fields, preview one frame free, then render and add it to the reel.
import React, { useEffect, useState } from "react";
import { priceText, confirmText, draftText, previewImage, startRender, waitForRender } from "../utils/motionTemplates.js";

const field = { width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--onyx-border,#2b3442)", background: "rgba(0,0,0,.25)", color: "inherit", fontFamily: "inherit", fontSize: 13 };
const label = { display: "block", fontSize: 11.5, fontWeight: 600, margin: "10px 0 4px", opacity: 0.8 };

export default function MotionTemplatesModal({ config, brand, brandId, ratio, onAdd, onClose }) {
  const [about, setAbout] = useState("");
  const [headline, setHeadline] = useState("");
  const [price, setPrice] = useState("");
  const [url, setUrl] = useState("");
  const [video, setVideo] = useState(null);
  const [videoStart, setVideoStart] = useState("");
  const [brandColor, setColor] = useState(/^#[0-9a-f]{6}$/i.test(brand?.primary_color || "") ? brand.primary_color : "#3b6eff");
  const [images, setImages] = useState([]);
  const [logo, setLogo] = useState(null);
  const [audio, setAudio] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const fields = { headline, price, url, brandColor, images, logo, audio, video, videoStart, brandId };
  const ready = headline.trim() && images.length > 0 && !busy;

  const run = async (what, work) => {
    setBusy(what); setError("");
    try { await work(); } catch (err) { setError(err.message); }
    setBusy("");
  };
  const draft = () => run("Drafting…", async () => {
    const d = await draftText(about);
    setHeadline(d.headline);
    if (d.price) setPrice(d.price);
  });
  const showPreview = () => run("Making a preview…", async () => setPreview(await previewImage(fields)));
  const render = () => run("Sending…", async () => {
    const { jobId } = await startRender(fields, config.credits);
    setBusy("Waiting to render…");
    const job = await waitForRender(jobId, { onStatus: (s) => setBusy(s === "queued" ? "Waiting for other renders to finish…" : "Rendering (a minute or two)…") });
    onAdd(job);
  });

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(0,0,0,.65)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div role="dialog" aria-label="Templates" style={{ width: 720, maxWidth: "100%", maxHeight: "92vh", overflow: "auto", background: "var(--onyx-surface,#121822)", color: "var(--onyx-text,#e8edf5)", border: "1px solid var(--onyx-border,#2b3442)", borderRadius: 14, padding: 18, display: "flex", gap: 18, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 340px" }}>
          <h3 style={{ margin: 0 }}>Product promo template</h3>
          <p style={{ fontSize: 12, opacity: 0.7, margin: "4px 0 0" }}>About 5 to 13 seconds, 9:16. No AI video is used.{ratio !== "9:16" ? ` Your reel is ${ratio}, so the clip would be cropped.` : ""}</p>

          <label style={label}>Describe it, and we draft the text (optional)</label>
          <div style={{ display: "flex", gap: 6 }}>
            <input style={field} maxLength={300} value={about} onChange={(e) => setAbout(e.target.value)} />
            <button className="btn-secondary" disabled={!about.trim() || !!busy} onClick={draft}>Draft it for me</button>
          </div>
          <label style={label}>Headline</label>
          <input style={field} maxLength={60} value={headline} onChange={(e) => setHeadline(e.target.value)} />
          <label style={label}>Price or offer line (optional)</label>
          <input style={field} maxLength={24} value={price} onChange={(e) => setPrice(e.target.value)} />
          <label style={label}>Web address (optional, shown on the end card)</label>
          <input style={field} maxLength={40} value={url} onChange={(e) => setUrl(e.target.value)} />
          <label style={label}>Images (1 to 3, shown in the order picked)</label>
          <input type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={(e) => setImages([...e.target.files].slice(0, 3))} />
          <label style={label}>Video (optional, plays full screen after the images; MP4, MOV or WebM up to 100 MB)</label>
          <input type="file" accept="video/mp4,video/quicktime,video/webm" onChange={(e) => setVideo(e.target.files[0] || null)} />
          {video && (
            <>
              <label style={label}>Start the video at (seconds, optional)</label>
              <input style={{ ...field, width: 110 }} type="number" min="0" max="600" step="0.1" value={videoStart} onChange={(e) => setVideoStart(e.target.value)} />
              <p style={{ fontSize: 11.5, opacity: 0.6, margin: "4px 0 0" }}>Three seconds of it are used, without its own sound.</p>
            </>
          )}
          <label style={label}>Logo (optional{brandId ? ", your brand logo is used if empty" : ""})</label>
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setLogo(e.target.files[0] || null)} />
          <label style={label}>Music (optional, only audio you have the rights to; sound effects are built in)</label>
          <input type="file" accept="audio/*" onChange={(e) => setAudio(e.target.files[0] || null)} />
          <label style={label}>Background colour</label>
          <input type="color" value={brandColor} onChange={(e) => setColor(e.target.value)} />

          <p style={{ fontSize: 12.5, fontWeight: 600, margin: "14px 0 8px" }}>{priceText(config)}</p>
          {error && <p role="alert" style={{ color: "#ff8a8a", fontSize: 12.5 }}>{error}</p>}
          {busy && <p style={{ fontSize: 12.5 }}>{busy}</p>}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn-secondary" disabled={!ready} onClick={showPreview}>Free preview</button>
            <button className="btn-primary" disabled={!ready} onClick={render}>{confirmText(config)}</button>
            <button className="btn-secondary" onClick={onClose}>Close</button>
          </div>
          {busy && <p style={{ fontSize: 11.5, opacity: 0.6 }}>If you close this, a started render still finishes and appears in your Library.</p>}
        </div>
        <div style={{ flex: "0 0 270px", margin: "0 auto" }}>
          {preview
            ? <img src={preview} alt="Preview of an early frame" style={{ width: 270, borderRadius: 10 }} />
            : <div style={{ width: 270, height: 480, borderRadius: 10, border: "1px dashed var(--onyx-border,#2b3442)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, opacity: 0.6, textAlign: "center", padding: 12, boxSizing: "border-box" }}>Preview shows one frame from the start of the clip</div>}
        </div>
      </div>
    </div>
  );
}
