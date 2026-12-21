import { Link } from "react-router-dom";
import LearnPageLayout from "../components/LearnPageLayout";
import { learnPages } from "../data/learnPagesSeo";

const h2Style = { fontSize: 20, fontWeight: 700, color: "var(--onyx-text)", marginTop: 36, marginBottom: 12 };
const pStyle = { color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 16 };
const linkStyle = { color: "var(--onyx-cyan)" };

export default function LearnChooseVideoGenerator() {
  return (
    <LearnPageLayout seo={learnPages.find(p => p.path === "/learn/best-ai-video-generator-with-voiceover")}>
      <p style={{ color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 32 }}>
        How to pick an AI video generator when you also need voiceover, captions, editing and posting, and where
        Onyx Reelz fits. Last checked December 2026.
      </p>

      <h2 style={h2Style}>Three kinds of tool</h2>
      <p style={pStyle}>
        <strong style={{ color: "var(--onyx-text)" }}>Generation models and platforms</strong> such as Kling, Veo and
        Seedance turn prompts or images into clips. They are strong on visuals but usually leave voiceover,
        captions and assembly to you.
      </p>
      <p style={pStyle}>
        <strong style={{ color: "var(--onyx-text)" }}>All-in-one video suites</strong> such as CapCut and VEED combine
        script-to-video, AI voiceover, subtitles and an editor.
      </p>
      <p style={pStyle}>
        <strong style={{ color: "var(--onyx-text)" }}>Onyx Reelz</strong> sits between the two: it gives you the leading
        generation models (Kling, Seedance, Veo, Wan) inside a multi-track editor with voiceover, captions, music,
        avatar presenters and auto-posting.
      </p>

      <h2 style={h2Style}>What to check before you choose</h2>
      <p style={pStyle}>1. Does it add voiceover and captions, or only clips? Look for voices you can choose per scene and captions you can restyle.</p>
      <p style={pStyle}>2. Can you edit on a timeline, or will you export clips to another editor?</p>
      <p style={pStyle}>3. How is it priced? Monthly plans suit daily use. Pay-per-use credits suit occasional or variable use, and credits that never expire avoid waste.</p>
      <p style={pStyle}>4. Which platforms can it publish to today, and which are only planned? Confirm on the vendor's own page.</p>
      <p style={pStyle}>5. Can you keep a character looking the same across scenes?</p>

      <h2 style={h2Style}>How Onyx Reelz answers each one</h2>
      <p style={pStyle}>
        Voiceover, captions and music are built into the editor. A multi-track timeline lets you split, trim and reorder
        scenes. It is free to use, with credits from $5 that never expire for AI generation, premium voiceover, music and
        clean downloads. The Auto-posting add-on ($15 per month) publishes to YouTube and LinkedIn, and TikTok and
        Instagram are coming soon. A Character Library keeps characters consistent between scenes
        (<Link to="/learn/character-consistency" style={linkStyle}>how it works</Link>).
      </p>

      <h2 style={h2Style}>Keep going</h2>
      <p style={pStyle}>
        Compare <Link to="/learn/onyx-reelz-vs-higgsfield" style={linkStyle}>Onyx Reelz and Higgsfield</Link>,
        {" "}read <Link to="/learn/choosing-a-model" style={linkStyle}>how to choose a video model</Link>, or{" "}
        <Link to="/signup" style={linkStyle}>start free</Link>.
      </p>
    </LearnPageLayout>
  );
}
