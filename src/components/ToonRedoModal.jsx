// "Redo this cartoon scene": correct its lines, see the price, confirm. The scene, characters and voice stay as they were.
import React, { useEffect, useState } from "react";
import { toonRedo, tooLong } from "../utils/toonReel.js";
import { redoWarnings } from "../utils/redoScene.js";

const field = { width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--st-edge,#2b3442)", background: "var(--st-well,rgba(0,0,0,.25))", color: "inherit", fontFamily: "inherit", fontSize: 13, marginTop: 6 };

export default function ToonRedoModal({ scene, tracks, save, redo, onClose }) {
  const [info, setInfo] = useState(null);
  const [reelId, setReelId] = useState(null);
  const [lines, setLines] = useState([]);
  const [busy, setBusy] = useState("Saving your reel…");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {   // the server reads the saved reel, so it is saved first
    let gone = false;
    (async () => {
      try {
        const id = await save(scene.id);
        const got = await toonRedo({ reelId: id, sceneId: scene.id });
        if (!gone) { setReelId(id); setInfo(got); setLines(got.lines); setBusy(""); }
      } catch (err) { if (!gone) { setError(err.message); setBusy(""); } }
    })();
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.id]);

  const confirm = async () => {
    setError(""); setBusy("Saving your reel…");
    try {
      await save(scene.id);
      setBusy("Waiting to render…");
      await redo({ reelId, sceneId: scene.id, lines, confirmCredits: info.credits }, { onStatus: (s) => setBusy(s === "queued" ? "Waiting for another reel to finish…" : "Recording and drawing (about a minute)…") });
      setDone(true); setBusy("");
    } catch (err) { setError(err.message); setBusy(""); }
  };
  const credits = (n) => `${n} credit${n === 1 ? "" : "s"}`;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(0,0,0,.65)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div role="dialog" aria-label="Redo this cartoon scene" style={{ width: 440, maxWidth: "100%", maxHeight: "92vh", overflow: "auto", background: "var(--st-menu,#121822)", color: "var(--onyx-text,#e8edf5)", border: "1px solid var(--st-edge,#2b3442)", borderRadius: 14, padding: 18 }}>
        <h3 style={{ margin: 0 }}>Redo this cartoon scene</h3>
        {done ? (<>
          <p style={{ fontSize: 13 }}>Done. The new clip is in your reel. Undo brings the old one back.</p>
          <button className="btn-primary" onClick={onClose}>Close</button>
        </>) : (<>
          {info && (<>
            <p style={{ fontSize: 12, opacity: 0.7, margin: "8px 0 0" }}>Change the lines. The scene, characters and voice stay the same. Six words a line.</p>
            {lines.map((say, i) => <input key={i} style={{ ...field, ...(tooLong(say) ? { borderColor: "var(--st-danger,#ff8a8a)" } : {}) }} aria-label={`Line ${i + 1}`} maxLength={100} value={say} onChange={(e) => setLines(lines.map((v, k) => (k === i ? e.target.value : v)))} />)}
            {redoWarnings(scene, tracks).map((w) => <p key={w} style={{ color: "var(--st-amb,#ffb547)", fontSize: 12.5, margin: "10px 0 0" }}>{w}</p>)}
            <p style={{ fontSize: 12.5, fontWeight: 600, margin: "12px 0 0" }}>{info.free ? `Free for your account (others pay ${credits(info.standardCredits)}).` : `This costs ${credits(info.credits)}, taken when you confirm and refunded if it fails.`}</p>
          </>)}
          {error && <p role="alert" style={{ color: "var(--st-danger,#ff8a8a)", fontSize: 12.5 }}>{error}</p>}
          {busy && <p style={{ fontSize: 12.5 }}>{busy}</p>}
          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            {info && <button className="btn-primary" disabled={!!busy} onClick={confirm}>{info.free ? "Redo (free)" : `Redo for ${credits(info.credits)}`}</button>}
            <button className="btn-secondary" onClick={onClose}>{busy && info ? "Close" : "Cancel"}</button>
          </div>
        </>)}
      </div>
    </div>
  );
}
