// Cartoon reel: a topic becomes lines and shots, the user picks a voice (and hears it), sees a free preview and the price.
import React, { useEffect, useRef, useState } from "react";
import { priceText, confirmText } from "../utils/motionTemplates.js";
import { toonVoices, toonDraft, toonPreview, toonQuote, toonRender, waitForToon, voiceChoice } from "../utils/toonReel.js";

export default function ToonReelForm({ options, ratio, field, label, newReel = false, onAdd, onClose }) {
  const [topic, setTopic] = useState("");
  const [language, setLanguage] = useState("en-US");
  const [seconds, setSeconds] = useState(30);
  const [plan, setPlan] = useState(null);
  const [voices, setVoices] = useState({ free: [], premium: [] });
  const [tier, setTier] = useState("free");
  const [search, setSearch] = useState("");
  const [voice, setVoice] = useState(null);
  const [quote, setQuote] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [again, setAgain] = useState(0);   // asks again while the premium library is still loading
  const player = useRef(null);

  useEffect(() => () => player.current?.pause(), []);
  useEffect(() => {   // the voices of the chosen language; a short pause so typing a search does not send every letter
    let off = false;
    const t = setTimeout(async () => {
      try {
        const list = await toonVoices(language, search);
        if (off) return;
        setVoices(list);
        if (list.indexing) setTimeout(() => { if (!off) setAgain((n) => n + 1); }, 5000);
        setVoice((v) => (v && v.language === language ? v : list.free[0] || list.premium[0] || null));
      } catch (e) { if (!off) setError(e.message); }
    }, 250);
    return () => { off = true; clearTimeout(t); };
  }, [language, search, again]);
  useEffect(() => {   // the price of this script read by this voice, from the server
    let off = false;
    setQuote(null); setPreview(null);
    if (plan && voice) toonQuote(plan, voiceChoice(voice)).then((q) => { if (!off) setQuote(q); }).catch((e) => { if (!off) setError(e.message); });
    return () => { off = true; };
  }, [plan, voice]);

  const run = async (what, work) => {
    setBusy(what); setError("");
    try { await work(); } catch (err) { setError(err.message); }
    setBusy("");
  };
  const hear = (v) => {
    player.current?.pause();
    player.current = new Audio(v.sample);
    player.current.play().catch(() => setError("That sample could not be played."));
  };
  const write = () => run("Writing and directing…", async () => setPlan((await toonDraft(topic, language, seconds)).plan));
  const look = () => run("Drawing the preview…", async () => setPreview(await toonPreview(plan, voiceChoice(voice))));
  const render = () => run("Sending…", async () => {
    const { jobId } = await toonRender(plan, voiceChoice(voice), quote.credits, newReel);
    setBusy("Waiting to render…");
    onAdd(await waitForToon(jobId, { onStatus: (s) => setBusy(s === "queued" ? "Waiting for another reel to finish…" : "Recording and drawing (a few minutes)…") }));
  });
  const list = voices[tier] || [];

  return (<>
    <div style={{ flex: "1 1 340px" }}>
      <h3 style={{ margin: 0 }}>Cartoon reel</h3>
      <p style={{ fontSize: 12, opacity: 0.7, margin: "4px 0 0" }}>Our own cartoon characters act out your topic. 9:16. No AI video is used.{ratio !== "9:16" ? ` Your reel is ${ratio}, so the clips would be cropped.` : ""}</p>
      <label style={label}>What is it about?</label>
      <input style={field} maxLength={300} value={topic} onChange={(e) => setTopic(e.target.value)} />
      <div style={{ display: "flex", gap: 8 }}>
        <div style={{ flex: 1 }}>
          <label style={label}>Language</label>
          <select style={field} value={language} onChange={(e) => { setLanguage(e.target.value); setPlan(null); setVoice(null); }}>
            {options.languages.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </div>
        <div style={{ width: 120 }}>
          <label style={label}>Length</label>
          <select style={field} value={seconds} onChange={(e) => setSeconds(Number(e.target.value))}>
            {[20, 30, 45, 60].map((s) => <option key={s} value={s}>about {s} s</option>)}
          </select>
        </div>
      </div>
      <div style={{ marginTop: 10 }}>
        <button className="btn-secondary" disabled={topic.trim().length < 3 || !!busy} onClick={write}>{plan ? "Write it again" : "Write the script"}</button>
      </div>
      {plan && <ol style={{ fontSize: 13, paddingLeft: 20, margin: "10px 0" }}>{plan.lines.map((l, i) => <li key={i}>{l.say}</li>)}</ol>}

      <label style={label}>Voice</label>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {[["free", "Free voices"], ["premium", "Premium voices"]].map(([id, name]) => (
          <button key={id} type="button" className={tier === id ? "btn-primary" : "btn-secondary"} aria-pressed={tier === id} onClick={() => setTier(id)}>{name}</button>
        ))}
      </div>
      {tier === "premium" && <input style={{ ...field, marginTop: 6 }} placeholder="Search premium voices" value={search} onChange={(e) => setSearch(e.target.value)} />}
      <div style={{ maxHeight: 180, overflow: "auto", marginTop: 6, border: "1px solid var(--st-edge,#2b3442)", borderRadius: 8 }}>
        {list.map((v) => (
          <div key={v.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 8px" }}>
            <label style={{ flex: 1, fontSize: 12.5, cursor: "pointer" }}>
              <input type="radio" name="toon-voice" checked={voice?.id === v.id} onChange={() => setVoice(v)} /> {v.label}
            </label>
            <button type="button" className="btn-secondary" style={{ fontSize: 11 }} aria-label={`Hear ${v.label}`} onClick={() => hear(v)}>Hear it</button>
          </div>
        ))}
        {!list.length && <p style={{ fontSize: 12, opacity: 0.6, padding: 8, margin: 0 }}>{tier !== "premium" ? "No voices found." : voices.indexing ? "Premium voices are still loading…" : "No premium voices for this language."}</p>}
      </div>
      {voice && <p style={{ fontSize: 12, margin: "4px 0 0" }}>Chosen: {voice.label} ({voice.tier})</p>}

      {quote && <p style={{ fontSize: 12.5, fontWeight: 600, margin: "14px 0 8px" }}>{priceText(quote)}{quote.voiceCredits ? ` That includes ${quote.voiceCredits} for the premium voice.` : ""}</p>}
      {preview?.wanted?.length > 0 && <p style={{ fontSize: 12, margin: "0 0 6px" }}>We do not have these yet, so something simpler is shown: {preview.wanted.join(", ")}.</p>}
      {error && <p role="alert" style={{ color: "var(--st-danger,#ff8a8a)", fontSize: 12.5 }}>{error}</p>}
      {busy && <p style={{ fontSize: 12.5 }}>{busy}</p>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
        <button className="btn-secondary" disabled={!plan || !voice || !!busy} onClick={look}>Free preview</button>
        <button className="btn-primary" disabled={!quote || !!busy} onClick={render}>{quote ? confirmText(quote) : "Render"}</button>
        <button className="btn-secondary" onClick={onClose}>Close</button>
      </div>
    </div>
    <div style={{ flex: "0 0 270px", margin: "0 auto" }}>
      {preview
        ? <img src={preview.image} alt="One picture from each shot" style={{ width: 270, borderRadius: 10 }} />
        : <div style={{ width: 270, height: 480, borderRadius: 10, border: "1px dashed var(--onyx-border,#2b3442)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, opacity: 0.6, textAlign: "center", padding: 12, boxSizing: "border-box" }}>The preview shows one picture from each shot</div>}
    </div>
  </>);
}
