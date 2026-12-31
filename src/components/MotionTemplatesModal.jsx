// Product promo template: fill in the fields, preview one frame free, then render and add it to the reel.
import React, { useEffect, useState } from "react";
import FileManagerModal from "./FileManagerModal.jsx";
import StoryReelForm from "./StoryReelForm.jsx";
import EndCardForm from "./EndCardForm.jsx";
import HookCardForm from "./HookCardForm.jsx";
import ToonReelForm from "./ToonReelForm.jsx";
import { toonOptions } from "../utils/toonReel.js";
import HelpTooltip from "./HelpTooltip.jsx";
import { storyOptions } from "../utils/storyReel.js";
import { priceText, confirmText, draftText, previewImage, startRender, waitForRender, fileFromLibrary } from "../utils/motionTemplates.js";

const field = { width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--st-edge,#2b3442)", background: "var(--st-well,rgba(0,0,0,.25))", color: "inherit", fontFamily: "inherit", fontSize: 13 };
const label = { display: "block", fontSize: 11.5, fontWeight: 600, margin: "10px 0 4px", opacity: 0.8 };

export default function MotionTemplatesModal({ config, brand, brandId, ratio, onAdd, claim, onClose }) {
  const [kind, setKind] = useState("promo");         // which template is open
  const [story, setStory] = useState(null);           // voices and looks, when the server offers stick man reels
  useEffect(() => { storyOptions().then(setStory); }, []);
  const [toon, setToon] = useState(null);             // voices and prices, when the server offers cartoon reels
  useEffect(() => { toonOptions().then(setToon); }, []);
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
  const [background, setBackground] = useState([]);   // the hook card's picture
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [picking, setPicking] = useState(null);       // which field the library is open for
  const [fromLibrary, setFromLibrary] = useState({}); // field -> names of what was picked there

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const fields = { headline, price, url, brandColor, images, logo, audio, video, videoStart, brandId };
  const ready = headline.trim() && images.length > 0 && !busy;

  const run = async (what, work) => {
    setBusy(what); setError("");
    try { await work(); } catch (err) { setError(err.message); }
    setBusy("");
  };
  // One row per file field: the usual upload, or the same thing chosen from the library. Either one replaces the other.
  const FIELDS = {
    images: { kind: "image", max: 3, title: "Choose images (up to 3)", accept: "image/png,image/jpeg,image/webp", set: setImages },
    background: { kind: "image", max: 1, title: "Choose a background picture", accept: "image/png,image/jpeg,image/webp", set: (files) => setBackground(files.slice(0, 1)) },
    video: { kind: "video", max: 1, title: "Choose a video", accept: "video/mp4,video/quicktime,video/webm", set: (files) => setVideo(files[0] || null) },
    logo: { kind: "logo", max: 1, title: "Choose a logo", accept: "image/png,image/jpeg,image/webp", set: (files) => setLogo(files[0] || null) },
    audio: { kind: "music", max: 1, title: "Choose from My Music", accept: "audio/*", set: (files) => setAudio(files[0] || null) },
  };
  const useLibrary = (name, items) => {
    setPicking(null);
    run("Getting the file from your library…", async () => {
      const spec = FIELDS[name];
      const files = await Promise.all(items.map((item) => fileFromLibrary(item, spec.kind)));
      spec.set(files);
      setFromLibrary((prev) => ({ ...prev, [name]: files.map((f) => f.name) }));
    });
  };
  const fileField = (name) => {
    const spec = FIELDS[name], picked = fromLibrary[name];
    return (
      <>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {/* re-made after a library pick, so it does not go on naming a file that is no longer used */}
          <input key={picked ? "library" : "upload"} type="file" aria-label={name} accept={spec.accept} multiple={spec.max > 1}
            onChange={(e) => { spec.set([...e.target.files].slice(0, spec.max)); setFromLibrary((prev) => ({ ...prev, [name]: null })); }} />
          <button type="button" className="btn-secondary" style={{ fontSize: 12 }} disabled={!!busy} onClick={() => setPicking(name)}>Choose from library</button>
        </div>
        {picked && <p style={{ fontSize: 12, margin: "4px 0 0" }}>From library: {picked.join(", ")}</p>}
      </>
    );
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
    onAdd({ ...job, headline });
  });

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(0,0,0,.65)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div role="dialog" aria-label="Templates" style={{ width: 720, maxWidth: "100%", maxHeight: "92vh", overflow: "auto", background: "var(--st-menu,#121822)", color: "var(--onyx-text,#e8edf5)", border: "1px solid var(--st-edge,#2b3442)", borderRadius: 14, padding: 18, display: "flex", gap: 18, flexWrap: "wrap" }}>
        {(story || toon || config.endCard || config.hookCard) && <div style={{ display: "flex", gap: 8, width: "100%", flexWrap: "wrap" }}>
          {[["promo", "Product promo"], config.hookCard && ["hook", "Hook card"], config.endCard && ["endcard", "End card"], story && ["story", "Stick man reel"], toon && ["toon", "Cartoon reel"]].filter(Boolean).map(([id, name]) => (
            <button key={id} type="button" className={kind === id ? "btn-primary" : "btn-secondary"} aria-pressed={kind === id} onClick={() => setKind(id)}>{name}</button>
          ))}
          <span style={{ alignSelf: "center" }}><HelpTooltip topic="templates" /></span>
        </div>}
        {kind === "toon" && toon ? (
          <ToonReelForm options={toon} ratio={ratio} field={field} label={label} onAdd={onAdd} claim={claim} onClose={onClose} />
        ) : kind === "story" && story ? (
          <StoryReelForm config={config} options={story} brandId={brandId} ratio={ratio} onAdd={onAdd} claim={claim} onClose={onClose} />
        ) : kind === "hook" && config.hookCard ? (
          <HookCardForm price={{ ...config.hookCard, free: config.free }} brand={brand} brandId={brandId} ratio={ratio} field={field} label={label}
            fileField={fileField} images={background} locked={!!busy} onAdd={onAdd} onClose={onClose} />
        ) : kind === "endcard" && config.endCard ? (
          <EndCardForm price={{ ...config.endCard, free: config.free }} brand={brand} brandId={brandId} ratio={ratio} field={field} label={label}
            fileField={fileField} logo={logo} locked={!!busy} onAdd={onAdd} onClose={onClose} />
        ) : (<>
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
          {fileField("images")}
          <label style={label}>Video (optional, plays full screen after the images; MP4, MOV or WebM up to 100 MB)</label>
          {fileField("video")}
          {video && (
            <>
              <label style={label}>Start the video at (seconds, optional)</label>
              <input style={{ ...field, width: 110 }} type="number" min="0" max="600" step="0.1" value={videoStart} onChange={(e) => setVideoStart(e.target.value)} />
              <p style={{ fontSize: 11.5, opacity: 0.6, margin: "4px 0 0" }}>Three seconds of it are used, without its own sound.</p>
            </>
          )}
          <label style={label}>Logo (optional{brandId ? ", your brand logo is used if empty" : ""})</label>
          {fileField("logo")}
          <label style={label}>Music (optional, only audio you have the rights to; sound effects are built in)</label>
          {fileField("audio")}
          <label style={label}>Background colour</label>
          <input type="color" value={brandColor} onChange={(e) => setColor(e.target.value)} />

          <p style={{ fontSize: 12.5, fontWeight: 600, margin: "14px 0 8px" }}>{priceText(config)}</p>
          {error && <p role="alert" style={{ color: "var(--st-danger,#ff8a8a)", fontSize: 12.5 }}>{error}</p>}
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
        </>)}
      </div>
      {picking && <FileManagerModal onClose={() => setPicking(null)} pick={{ kind: FIELDS[picking].kind, max: FIELDS[picking].max, title: FIELDS[picking].title, onPick: (items) => useLibrary(picking, items) }} />}
    </div>
  );
}
