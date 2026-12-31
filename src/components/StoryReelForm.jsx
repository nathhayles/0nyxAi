// Stick man reel: a topic or a script becomes lines you edit, each with its facts to check beside it, then a render.
import React, { useEffect, useRef, useState } from "react";
import { priceText, confirmText, waitForRender } from "../utils/motionTemplates.js";
import HelpTooltip from "./HelpTooltip.jsx";
import { fromDraft, editLine, staleLines, withFacts, spokenSeconds, renderMinutes, loadSayings, saveSayings, draftReel, listFacts, sayWord, startStory } from "../utils/storyReel.js";

// --st-* exist in the editor; the other names are the app's own, for the Create page
const field = { width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--st-edge,var(--onyx-hairline-strong,#2b3442))", background: "var(--st-well,var(--input-bg,rgba(0,0,0,.25)))", color: "inherit", fontFamily: "inherit", fontSize: 13 };
const label = { display: "block", fontSize: 11.5, fontWeight: 600, margin: "10px 0 4px", opacity: 0.8 };
const LOOK_NAMES = { whiteboard: "Whiteboard", chalkboard: "Chalkboard" };
const DRAFT_KEY = "onyx-story-draft";   // so closing the box by accident does not lose an edited script
const saved = () => { try { return JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null"); } catch { return null; } };

export default function StoryReelForm({ config, options, brandId, ratio, newReel = false, onAdd, claim, onClose }) {
  const open = useRef(true);   // false once the box is closed; a render under way carries on
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);
  const [mode, setMode] = useState("topic");
  const [text, setText] = useState(saved()?.text || "");
  const [lines, setLines] = useState(saved()?.lines || []);
  const [instructions, setInstructions] = useState(saved()?.instructions || "");
  const [look, setLook] = useState("whiteboard");
  // the languages the server offers; an older server only lists English voices
  const languages = options.languages || [{ code: "en-US", label: "English", rate: 13, voices: options.voices }];
  const [code, setCode] = useState(saved()?.code || "en-US");
  const [draftCode, setDraftCode] = useState(saved()?.draftCode || "en-US");   // the language the lines are in
  const language = languages.find((l) => l.code === code) || languages[0];
  const english = language.code.startsWith("en");
  const [voice, setVoice] = useState(language.voices[0]?.id || "");
  const [sayings, setSayings] = useState(() => loadSayings());
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => { saveSayings(sayings); }, [sayings]);
  useEffect(() => { try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ text, lines, instructions, code, draftCode })); } catch { /* private window */ } }, [text, lines, instructions, code, draftCode]);
  const chooseLanguage = (next) => { setCode(next); setVoice(languages.find((l) => l.code === next)?.voices[0]?.id || ""); };
  const otherLanguage = lines.length > 0 && draftCode.slice(0, 2) !== code.slice(0, 2);

  const run = async (what, work) => {
    setBusy(what); setError("");
    try { await work(); } catch (err) { setError(err.message); }
    setBusy("");
  };
  const draft = () => run("Writing the script…", async () => {
    const { storyboard } = await draftReel(mode === "topic" ? { topic: text, instructions, language: code } : { script: text, language: code });
    setLines(fromDraft(storyboard));
    setDraftCode(code);
  });
  const relist = () => run("Listing the facts…", async () => { const found = await listFacts(lines, code); setLines(withFacts(lines, found.facts, found.english)); });
  const hear = (entry) => run("Fetching the sound…", async () => {
    const url = URL.createObjectURL(await sayWord({ ...entry, voice }));
    const audio = new Audio(url);
    audio.onended = () => URL.revokeObjectURL(url);
    await audio.play();
  });
  const render = () => run("Sending…", async () => {
    const deliver = claim?.();   // the reel these clips are for, noted before anything can change
    const { jobId } = await startStory({ lines, look, voice, sayings, brandId, newReel }, config.credits);
    const wait = `about ${renderMinutes(spokenSeconds(lines, language.rate))} minutes`;
    setBusy("Waiting to render…");
    const job = await waitForRender(jobId, { onStatus: (s) => setBusy(s === "queued" ? "Waiting for another reel to finish…" : `Recording and drawing (${wait})…`) });
    try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* private window */ }
    if (deliver) deliver(job, { boxClosed: !open.current }); else onAdd(job);
  });

  const stale = staleLines(lines);
  const seconds = spokenSeconds(lines, language.rate);
  const setSaying = (i, change) => setSayings(sayings.map((s, j) => (j === i ? { ...s, ...change } : s)));
  return (
    <div style={{ width: "100%" }}>
      <p style={{ fontSize: 12, opacity: 0.7, margin: "4px 0 0" }}>Up to 60 seconds, 9:16, drawn stick figures. No AI video is used.{!newReel && ratio !== "9:16" ? ` Your reel is ${ratio}, so the clip would be cropped.` : ""} <HelpTooltip topic="stickman" /></p>
      <label style={label} htmlFor="story-language">Language</label>
      <select id="story-language" style={{ ...field, width: "auto" }} value={code} onChange={(e) => chooseLanguage(e.target.value)}>{languages.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}</select>
      <div style={{ display: "flex", gap: 14, margin: "10px 0 4px", fontSize: 12.5 }}>
        {[["topic", "Type a topic"], ["script", "Paste a script"]].map(([id, name]) => (
          <label key={id} style={{ cursor: "pointer" }}><input type="radio" name="story-from" checked={mode === id} onChange={() => setMode(id)} /> {name}</label>
        ))}
      </div>
      <textarea aria-label={mode === "topic" ? "Topic" : "Script"} rows={mode === "topic" ? 2 : 5} maxLength={mode === "topic" ? 300 : language.wide ? 450 : 900} style={{ ...field, resize: "vertical" }}
        dir="auto" placeholder={mode === "topic" ? "What should the reel explain?" : "Paste your script, in the language chosen above. Its words are kept as they are."} value={text} onChange={(e) => setText(e.target.value)} />
      {mode === "topic" && (
        <>
          <label style={label} htmlFor="story-instructions">Instructions for the writer (optional)</label>
          <textarea id="story-instructions" rows={2} maxLength={500} style={{ ...field, resize: "vertical" }} placeholder="Tone, audience, angle, call to action" value={instructions} onChange={(e) => setInstructions(e.target.value)} />
        </>
      )}
      <button className="btn-secondary" style={{ marginTop: 6 }} disabled={!text.trim() || !!busy} onClick={draft}>{lines.length ? "Write it again" : "Write the script"}</button>

      {lines.length > 0 && (
        <>
          <div style={{ ...label, display: "flex", flexWrap: "wrap", gap: 12, marginTop: 16 }}>
            <span style={{ flex: "2 1 300px" }}>Script (edit anything)</span><span style={{ flex: "1 1 220px" }}>Facts to check before you render{english ? "" : " (in English)"}</span>
          </div>
          {lines.map((line, i) => (
            <div key={i} style={{ display: "flex", flexWrap: "wrap", gap: 12, padding: "8px 0", borderTop: "1px solid var(--st-edge,#2b3442)" }}>
              <div style={{ flex: "2 1 300px" }}>
                <input aria-label={`Title ${i + 1}`} style={{ ...field, fontWeight: 700, marginBottom: 4 }} dir="auto" maxLength={language.wide ? 15 : 30} value={line.title} onChange={(e) => setLines(editLine(lines, i, { title: e.target.value }))} />
                <textarea aria-label={`Line ${i + 1}`} rows={2} dir="auto" lang={code} maxLength={language.wide ? 80 : 160} style={{ ...field, resize: "vertical" }} value={line.say} onChange={(e) => setLines(editLine(lines, i, { say: e.target.value }))} />
                {!english && <p style={{ fontSize: 12, opacity: stale.includes(i) ? 0.45 : 0.75, margin: "2px 0 4px" }}>{line.english ? `In English: ${line.english}` : "No translation yet: list the facts again."}</p>}
                {lines.length > 2 && <button type="button" style={{ background: "none", border: "none", color: "inherit", opacity: 0.6, cursor: "pointer", fontSize: 11.5, padding: 0 }} onClick={() => setLines(lines.filter((_, j) => j !== i))}>Remove this line</button>}
              </div>
              <div style={{ flex: "1 1 220px", fontSize: 12 }}>
                {stale.includes(i) && <p style={{ margin: "0 0 4px", color: "var(--st-amb,#ffb547)" }}>You changed this line: these facts are for the old wording.</p>}
                {line.facts.length ? <ul style={{ margin: 0, paddingLeft: 16 }}>{line.facts.map((f, j) => <li key={j}>{f}</li>)}</ul> : <span style={{ opacity: 0.5 }}>No facts listed</span>}
              </div>
            </div>
          ))}
          {stale.length > 0 && <button className="btn-secondary" disabled={!!busy} onClick={relist}>List the facts again</button>}
          <p style={{ fontSize: 11.5, opacity: 0.6 }}>The list is made by AI and can miss things. About {Math.round(seconds)} seconds of speech{seconds > 60 ? ", which is too long: remove or shorten lines" : ""}.</p>

          {otherLanguage && <p role="alert" style={{ color: "var(--st-amb,#ffb547)", fontSize: 12 }}>This script was written in another language. Write it again before rendering.</p>}
          <label style={label}>Words to say differently</label>
          {sayings.map((s, i) => (
            <div key={i} style={{ display: "flex", gap: 6, marginBottom: 4 }}>
              <input aria-label={`Word ${i + 1}`} style={{ ...field, flex: 1 }} placeholder="Word" maxLength={30} value={s.word} onChange={(e) => setSaying(i, { word: e.target.value })} />
              <input aria-label={`Say it like ${i + 1}`} style={{ ...field, flex: 2 }} placeholder="How it sounds, e.g. keen-wah" maxLength={60} value={s.saidAs} onChange={(e) => setSaying(i, { saidAs: e.target.value })} />
              <button type="button" className="btn-secondary" disabled={!s.word.trim() || !!busy} onClick={() => hear(s)}>Hear it</button>
              <button type="button" className="btn-secondary" aria-label={`Remove word ${i + 1}`} onClick={() => setSayings(sayings.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          <button type="button" className="btn-secondary" style={{ fontSize: 12 }} onClick={() => setSayings([...sayings, { word: "", saidAs: "" }])}>Add a word</button>

          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <div><label style={label}>Look</label>
              <select aria-label="Look" style={field} value={look} onChange={(e) => setLook(e.target.value)}>{options.looks.map((l) => <option key={l} value={l}>{LOOK_NAMES[l] || l}</option>)}</select></div>
            <div><label style={label}>Voice</label>
              <select aria-label="Voice" style={field} value={voice} onChange={(e) => setVoice(e.target.value)}>{language.voices.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</select></div>
          </div>
          <p style={{ fontSize: 12.5, fontWeight: 600, margin: "14px 0 8px" }}>{priceText(config)}</p>
        </>
      )}
      {error && <p role="alert" style={{ color: "var(--st-danger,#ff8a8a)", fontSize: 12.5 }}>{error}</p>}
      {busy && <p style={{ fontSize: 12.5 }}>{busy}</p>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
        {lines.length > 0 && <button className="btn-primary" disabled={!!busy || seconds > 60 || otherLanguage || lines.some((l) => !l.say.trim())} onClick={render}>{confirmText(config)}</button>}
        {onClose && <button className="btn-secondary" onClick={onClose}>Close</button>}
      </div>
      {busy && <p style={{ fontSize: 11.5, opacity: 0.6 }}>{newReel ? "If you leave this page, a started render still finishes and the new reel appears in your reels." : "If you close this, a started render still finishes and appears in your Library."}</p>}
    </div>
  );
}
