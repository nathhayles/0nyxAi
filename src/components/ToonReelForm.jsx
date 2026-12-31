// Cartoon reel: a topic becomes a script over ready-made scenes; the lines can be edited; the user picks a voice (and
// hears it), sees free stills and the price, then renders. The clips are added to the reel, one per scene.
import React, { useEffect, useRef, useState } from "react";
import { priceText, confirmText } from "../utils/motionTemplates.js";
import { toonVoices, toonDraft, toonPreview, toonQuote, toonRender, waitForToon, voiceChoice, editLine, tooLong, SCENE_NAMES } from "../utils/toonReel.js";

export default function ToonReelForm({ options, ratio, field, label, onAdd, claim, onClose }) {
  const [topic, setTopic] = useState("");
  const [language, setLanguage] = useState("en-US");
  const [plan, setPlan] = useState(null);
  const [left, setLeft] = useState(options.draftsLeft);   // null: no daily limit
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
  const open = useRef(true);   // false once the box is closed; a render under way carries on
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);

  useEffect(() => () => player.current?.pause(), []);
  useEffect(() => {   // the voices of the chosen accent; a short pause so typing a search does not send every letter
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
  useEffect(() => {   // the price of this script read by this voice, from the server, which also checks the lines
    let off = false;
    setQuote(null); setPreview(null); setError("");
    const t = setTimeout(() => { if (plan && voice) toonQuote(plan, voiceChoice(voice)).then((q) => { if (!off) setQuote(q); }).catch((e) => { if (!off) setError(e.message); }); }, 500);
    return () => { off = true; clearTimeout(t); };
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
  const write = () => run("Writing the script…", async () => {
    setLeft((n) => (n === null ? n : Math.max(0, n - 1)));
    setPlan((await toonDraft(topic)).plan);
  });
  const look = () => run("Drawing the preview…", async () => setPreview(await toonPreview(plan, voiceChoice(voice))));
  const render = () => run("Sending…", async () => {
    const deliver = claim?.();   // the reel these clips are for, noted before anything can change
    const { jobId } = await toonRender(plan, voiceChoice(voice), quote.credits);
    setBusy("Waiting to render…");
    const job = await waitForToon(jobId, { onStatus: (s) => setBusy(s === "queued" ? "Waiting for another reel to finish…" : "Recording and drawing (two to three minutes)…") });
    if (deliver) deliver(job, { boxClosed: !open.current }); else onAdd(job);
    if (open.current) onClose();   // a box opened since then stays open
  });
  const list = voices[tier] || [];

  return (<>
    <div style={{ flex: "1 1 340px" }}>
      <h3 style={{ margin: 0 }}>Cartoon reel</h3>
      <p style={{ fontSize: 12, opacity: 0.7, margin: "4px 0 0" }}>Our own cartoon characters act out your topic in about 30 seconds. English, 9:16. No AI video is used.{ratio !== "9:16" ? ` Your reel is ${ratio}, so the clips would be cropped.` : ""}</p>
      <label style={label} htmlFor="toon-topic">What is it about?</label>
      <input id="toon-topic" style={field} maxLength={300} value={topic} onChange={(e) => setTopic(e.target.value)} />
      <div style={{ marginTop: 10, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <button className="btn-secondary" disabled={topic.trim().length < 3 || !!busy || left === 0} onClick={write}>{plan ? "Write it again" : "Write the script"}</button>
        {left !== null && left !== undefined && <span style={{ fontSize: 12, opacity: 0.7 }}>{left} of {options.draftsPerDay} scripts left today</span>}
      </div>
      {plan && plan.beats.map((beat, i) => (
        <fieldset key={beat.scene} style={{ border: "1px solid var(--st-edge,#2b3442)", borderRadius: 8, margin: "10px 0 0", padding: "6px 10px 10px" }}>
          <legend style={{ fontSize: 11.5, fontWeight: 600, padding: "0 4px" }}>{i + 1}. {SCENE_NAMES[beat.scene] || beat.scene}</legend>
          {beat.lines.map((l, j) => (
            <input key={l.action} style={{ ...field, marginTop: 4, ...(tooLong(l.say) ? { borderColor: "var(--st-danger,#ff8a8a)" } : {}) }} aria-label={`Scene ${i + 1}, line ${j + 1}`} maxLength={100} value={l.say} onChange={(e) => setPlan(editLine(plan, i, j, e.target.value))} />
          ))}
        </fieldset>
      ))}
      {plan && <p style={{ fontSize: 11.5, opacity: 0.65, margin: "4px 0 0" }}>Each line is spoken as its action happens: keep it to six words.</p>}

      <label style={label} htmlFor="toon-accent">Voice</label>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <select id="toon-accent" style={{ ...field, width: "auto" }} value={language} onChange={(e) => { setLanguage(e.target.value); setVoice(null); }}>
          {options.languages.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
        {[["free", `Free voices · ${options.prices.free} credits`], ["premium", `Premium voices · ${options.prices.premium} credits`]].map(([id, name]) => (
          <button key={id} type="button" className={tier === id ? "btn-primary" : "btn-secondary"} aria-pressed={tier === id} onClick={() => setTier(id)}>{name}</button>
        ))}
      </div>
      {tier === "premium" && <input style={{ ...field, marginTop: 6 }} placeholder="Search premium voices" value={search} onChange={(e) => setSearch(e.target.value)} />}
      <div style={{ maxHeight: 160, overflow: "auto", marginTop: 6, border: "1px solid var(--st-edge,#2b3442)", borderRadius: 8 }}>
        {list.map((v) => (
          <div key={v.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 8px" }}>
            <label style={{ flex: 1, fontSize: 12.5, cursor: "pointer" }}>
              <input type="radio" name="toon-voice" checked={voice?.id === v.id} onChange={() => setVoice(v)} /> {v.label}
            </label>
            <button type="button" className="btn-secondary" style={{ fontSize: 11 }} aria-label={`Hear ${v.label}`} onClick={() => hear(v)}>Hear it</button>
          </div>
        ))}
        {!list.length && <p style={{ fontSize: 12, opacity: 0.6, padding: 8, margin: 0 }}>{tier !== "premium" ? "No voices found." : voices.indexing ? "Premium voices are still loading…" : "No premium voices for this accent."}</p>}
      </div>
      {voice && <p style={{ fontSize: 12, margin: "4px 0 0" }}>Chosen: {voice.label} ({voice.tier})</p>}

      {quote && <p style={{ fontSize: 12.5, fontWeight: 600, margin: "14px 0 8px" }}>{priceText(quote)}</p>}
      {error && <p role="alert" style={{ color: "var(--st-danger,#ff8a8a)", fontSize: 12.5 }}>{error}</p>}
      {busy && <p style={{ fontSize: 12.5 }}>{busy}</p>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
        <button className="btn-secondary" disabled={!plan || !voice || !!busy} onClick={look}>Free preview</button>
        <button className="btn-primary" disabled={!quote || !!busy} onClick={render}>{quote ? confirmText(quote) : "Render"}</button>
        <button className="btn-secondary" onClick={onClose}>Close</button>
      </div>
    </div>
    <div style={{ flex: "0 0 270px", margin: "0 auto", position: "sticky", top: 0, alignSelf: "flex-start" }}>
      {preview
        ? <><img src={preview.image} alt="One picture for each line" style={{ width: 270, borderRadius: 10 }} /><p style={{ fontSize: 11.5, opacity: 0.65, textAlign: "center" }}>One picture for each line. About {Math.round(preview.seconds)} seconds with this voice.</p></>
        : <div style={{ width: 270, height: 480, borderRadius: 10, border: "1px dashed var(--onyx-border,#2b3442)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, opacity: 0.6, textAlign: "center", padding: 12, boxSizing: "border-box" }}>The free preview shows one picture for each line</div>}
    </div>
  </>);
}
