// "Redo this scene": choose the drawing, correct the words drawn on screen, see the price, confirm.
import React, { useEffect, useState } from "react";
import { redoInfo, redoPriceText, redoWarnings } from "../utils/redoScene.js";
import { isPremiumStoryVoice } from "../utils/storyReel.js";

const LOOK_NAMES = { whiteboard: "Whiteboard", chalkboard: "Chalkboard" };
const field = { width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--st-edge,#2b3442)", background: "var(--st-well,rgba(0,0,0,.25))", color: "inherit", fontFamily: "inherit", fontSize: 13 };
const label = { display: "block", fontSize: 11.5, fontWeight: 600, margin: "10px 0 4px", opacity: 0.8 };

export default function RedoSceneModal({ scene, tracks, choices, save, redo, onClose }) {
  const [info, setInfo] = useState(null);
  const [reelId, setReelId] = useState(null);
  const [drawing, setDrawing] = useState("keep");
  const [title, setTitle] = useState("");
  const [labels, setLabels] = useState([]);
  const [look, setLook] = useState("whiteboard");
  const [code, setCode] = useState("en-US");
  const [voice, setVoice] = useState("");
  const [busy, setBusy] = useState("Saving your reel…");
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  const language = choices.languages.find((l) => l.code === code) || choices.languages[0];

  // The server reads the saved reel, so it is saved first.
  useEffect(() => {
    let gone = false;
    (async () => {
      try {
        const id = await save(scene.id);
        const got = await redoInfo({ reelId: id, sceneId: scene.id });
        if (gone) return;
        const lang = choices.languages.find((l) => l.code === got.language) || choices.languages.find((l) => l.code === "en-US") || choices.languages[0];
        setReelId(id); setInfo(got); setDrawing(got.keep ? "keep" : "new"); setTitle(got.title); setLabels(got.labels);
        setLook(got.look || choices.looks[0]); setCode(lang.code);
        setVoice(isPremiumStoryVoice(got.voice) || lang.voices.some((v) => v.id === got.voice) ? got.voice : lang.voices[0].id);
        setBusy("");
      } catch (err) { if (!gone) { setError(err.message); setBusy(""); } }
    })();
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.id]);

  const chooseLanguage = (next) => { setCode(next); setVoice(choices.languages.find((l) => l.code === next).voices[0].id); };
  const price = info && redoPriceText(info, drawing);
  const confirm = async () => {
    setError(""); setBusy("Saving your reel…");
    try {
      await save(scene.id);
      setBusy("Waiting to render…");
      const request = { reelId, sceneId: scene.id, say: scene.narration.trim(), drawing, look, voice, confirmCredits: price.credits, ...(drawing === "keep" ? { title, labels } : {}) };
      const result = await redo(request, { onStatus: (s) => setBusy(s === "queued" ? "Waiting for another reel to finish…" : "Recording and drawing (about half a minute)…") });
      setDone(result); setBusy("");
    } catch (err) { setError(err.message); setBusy(""); }
  };
  const warnings = redoWarnings(scene, tracks);

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(0,0,0,.65)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div role="dialog" aria-label="Redo this scene" style={{ width: 460, maxWidth: "100%", maxHeight: "92vh", overflow: "auto", background: "var(--st-menu,#121822)", color: "var(--onyx-text,#e8edf5)", border: "1px solid var(--st-edge,#2b3442)", borderRadius: 14, padding: 18 }}>
        <h3 style={{ margin: 0 }}>Redo this scene</h3>
        {done ? (
          <>
            <p style={{ fontSize: 13 }}>Done. The new clip is in your reel. Undo brings the old one back.</p>
            {done.facts?.length > 0 && (<><span style={label}>Facts to check in the new line</span><ul style={{ fontSize: 12.5, margin: 0, paddingLeft: 18 }}>{done.facts.map((f, i) => <li key={i}>{f}</li>)}</ul></>)}
            <div style={{ marginTop: 14 }}><button className="btn-primary" onClick={onClose}>Close</button></div>
          </>
        ) : (
          <>
            <span style={label}>New line (from the Narration box)</span>
            <p dir="auto" style={{ fontSize: 13, margin: 0 }}>{scene.narration}</p>
            {info && (
              <>
                <span style={label}>Drawing</span>
                <div style={{ display: "flex", gap: 14, fontSize: 13, flexWrap: "wrap" }}>
                  {info.keep && <label style={{ cursor: "pointer" }}><input type="radio" name="redo-drawing" checked={drawing === "keep"} onChange={() => setDrawing("keep")} /> Keep this drawing</label>}
                  <label style={{ cursor: "pointer" }}><input type="radio" name="redo-drawing" checked={drawing === "new"} onChange={() => setDrawing("new")} /> New drawing</label>
                </div>
                {!info.keep && <p style={{ fontSize: 11.5, opacity: 0.65, margin: "4px 0 0" }}>This clip's drawing was not saved, so it cannot be kept.</p>}
                {drawing === "keep" ? (
                  <>
                    <label style={label} htmlFor="redo-title">Title drawn on screen</label>
                    <input id="redo-title" style={field} dir="auto" maxLength={language.wide ? 15 : 30} value={title} onChange={(e) => setTitle(e.target.value)} />
                    {labels.map((text, i) => (
                      <React.Fragment key={i}>
                        <label style={label} htmlFor={`redo-label-${i}`}>Label {i + 1}</label>
                        <input id={`redo-label-${i}`} style={field} dir="auto" maxLength={language.wide ? 8 : 16} value={text} onChange={(e) => setLabels(labels.map((v, k) => (k === i ? e.target.value : v)))} />
                      </React.Fragment>
                    ))}
                  </>
                ) : <p style={{ fontSize: 11.5, opacity: 0.65, margin: "4px 0 0" }}>The writer picks a new picture, title and labels. Your words stay exactly as typed.</p>}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <div><label style={label} htmlFor="redo-look">Look</label><select id="redo-look" style={field} value={look} onChange={(e) => setLook(e.target.value)}>{choices.looks.map((l) => <option key={l} value={l}>{LOOK_NAMES[l] || l}</option>)}</select></div>
                  <div><label style={label} htmlFor="redo-language">Language</label><select id="redo-language" style={field} value={code} onChange={(e) => chooseLanguage(e.target.value)}>{choices.languages.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}</select></div>
                  <div><label style={label} htmlFor="redo-voice">Voice</label><select id="redo-voice" style={field} value={voice} onChange={(e) => setVoice(e.target.value)}>{isPremiumStoryVoice(info.voice) && code === info.language && <option value={info.voice}>The reel's ElevenLabs voice</option>}{language.voices.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</select></div>
                </div>
                {warnings.map((w) => <p key={w} style={{ color: "var(--st-amb,#ffb547)", fontSize: 12.5, margin: "10px 0 0" }}>{w}</p>)}
                <p style={{ fontSize: 12.5, fontWeight: 600, margin: "12px 0 0" }}>{info.free ? `Free for your account (others pay ${info.prices[drawing]} credit${info.prices[drawing] === 1 ? "" : "s"}).` : `This costs ${price.credits} credit${price.credits === 1 ? "" : "s"}, taken when you confirm and refunded if it fails.`}</p>
              </>
            )}
            {error && <p role="alert" style={{ color: "var(--st-danger,#ff8a8a)", fontSize: 12.5 }}>{error}</p>}
            {busy && <p style={{ fontSize: 12.5 }}>{busy}</p>}
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              {info && <button className="btn-primary" disabled={!!busy || !voice} onClick={confirm}>{price.button}</button>}
              <button className="btn-secondary" onClick={onClose}>{busy && info ? "Close" : "Cancel"}</button>
            </div>
            {busy && info && <p style={{ fontSize: 11.5, opacity: 0.6 }}>If you close this box, the redo carries on and the scene updates when it is ready. Keep this page open.</p>}
          </>
        )}
      </div>
    </div>
  );
}
