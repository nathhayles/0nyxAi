import { Link } from "react-router-dom";
import LearnPageLayout from "../components/LearnPageLayout";
import { learnPages } from "../data/learnPagesSeo";

const h2Style = { fontSize: 20, fontWeight: 700, color: "var(--onyx-text)", marginTop: 36, marginBottom: 12 };
const pStyle = { color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 16 };
const cell = { padding: "10px 12px", borderBottom: "0.5px solid var(--onyx-hairline-strong)", textAlign: "left", verticalAlign: "top", fontSize: 14, color: "var(--onyx-text-dim)" };

export default function LearnVsHiggsfield() {
  return (
    <LearnPageLayout seo={learnPages.find(p => p.path === "/learn/onyx-reelz-vs-higgsfield")}>
      <p style={{ color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 32 }}>
        A short, factual comparison of Onyx Reelz and Higgsfield for people choosing an AI video tool. Last checked December 2026.
      </p>

      <h2 style={h2Style}>The short answer</h2>
      <p style={pStyle}>
        Both give you access to leading AI video models such as Kling and Seedance. Higgsfield is built around
        generating clips and charges through monthly subscription plans. Onyx Reelz is built around finishing a
        whole reel: it includes a multi-track timeline editor, voiceover, captions and publishing, and you pay
        per use with credits instead of a subscription. If you mostly want to generate clips and finish them in
        other software, Higgsfield is worth a look. If you want to generate, edit and post from one place, Onyx Reelz is
        the closer fit.
      </p>

      <h2 style={h2Style}>Side by side</h2>
      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 16 }}>
        <thead>
          <tr>
            <th style={cell}>&nbsp;</th>
            <th style={{ ...cell, color: "var(--onyx-text)" }}>Onyx Reelz</th>
            <th style={{ ...cell, color: "var(--onyx-text)" }}>Higgsfield</th>
          </tr>
        </thead>
        <tbody>
          <tr><td style={cell}>Main focus</td><td style={cell}>Make and finish a complete reel: generate, edit, voice, caption, publish</td><td style={cell}>Generating AI video and images with camera controls and character tools</td></tr>
          <tr><td style={cell}>Timeline editor</td><td style={cell}>Yes, a multi-track editor built in</td><td style={cell}>Independent reviews describe it as generation-first with no built-in timeline editor; clips are finished in other software</td></tr>
          <tr><td style={cell}>Pricing model</td><td style={cell}>Free to use. Pay-per-use credits from $5 that never expire. No required subscription</td><td style={cell}>Monthly subscription plans with a monthly credit allowance. See higgsfield.ai/pricing for current plans</td></tr>
          <tr><td style={cell}>Video models</td><td style={cell}>Kling, Seedance, Veo, Wan</td><td style={cell}>A broad set of third-party and in-house models</td></tr>
          <tr><td style={cell}>Voiceover, captions, music</td><td style={cell}>Built in to the same editor</td><td style={cell}>Check their current feature list</td></tr>
          <tr><td style={cell}>Publishing</td><td style={cell}>Auto-posting add-on for YouTube and LinkedIn; TikTok and Instagram coming soon</td><td style={cell}>Check their current feature list</td></tr>
        </tbody>
      </table>
      <p style={pStyle}>
        Competitor details change often. We only state what we can verify, and we point you to their own pages for
        current plans and features.
      </p>

      <h2 style={h2Style}>Choose Onyx Reelz if</h2>
      <p style={pStyle}>
        You want one place to go from an idea to a posted reel, you prefer paying only when you generate something
        rather than holding a monthly plan, or you want to cut, reorder and layer AI scenes with voiceover and captions
        on a timeline.
      </p>

      <h2 style={h2Style}>Choose Higgsfield if</h2>
      <p style={pStyle}>
        You already edit in a separate tool such as DaVinci Resolve or Premiere and mainly need a place to generate
        clips, or you rely on a feature that only Higgsfield offers.
      </p>

      <h2 style={h2Style}>Keep going</h2>
      <p style={pStyle}>
        See <Link to="/learn/choosing-a-model" style={{ color: "var(--onyx-cyan)" }}>how to choose between Kling, Veo, Seedance and Wan</Link>,
        {" "}<Link to="/learn/ai-video-pricing" style={{ color: "var(--onyx-cyan)" }}>what AI video really costs per clip</Link>,
        or <Link to="/pricing" style={{ color: "var(--onyx-cyan)" }}>Onyx Reelz pricing</Link>.
      </p>
    </LearnPageLayout>
  );
}
