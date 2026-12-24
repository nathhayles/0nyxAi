import { Link } from "react-router-dom";
import LearnPageLayout from "../components/LearnPageLayout";
import { LearnImage, LearnVideo } from "../components/LearnMedia";
import { learnPages } from "../data/learnPagesSeo";

const ASSETS = "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-assets/editor-tools";
const CLIPS = `${ASSETS}/clips`;

const h2Style = { fontSize: 20, fontWeight: 700, color: "var(--onyx-text)", marginTop: 40, marginBottom: 8 };
const pStyle = { color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 16, lineHeight: 1.6 };
const liStyle = { color: "var(--onyx-text-dim)", fontSize: 15, lineHeight: 1.6, marginBottom: 14 };
const linkStyle = { color: "var(--onyx-cyan)" };
const strong = { color: "var(--onyx-text)" };

// Real screen recordings of each tool, captured during the tool tutorial campaign (docs/tool-tutorial-campaign.md in
// the backend repo) -- not staged, not stock footage. They were recorded on the editor's earlier layout (tools in a
// side rail), so each entry's text describes where the tool lives now; checked against the current editor 2026-12-24.
const TOOLS = [
  {
    id: "slow-motion",
    title: "Slow Motion",
    clip: "01-slow-motion",
    body: "Select any clip on the timeline and the speed buttons (0.25x, 0.5x, 1x, 1.5x, 2x) appear in the timeline toolbar. The clip visibly widens or narrows on the timeline as you change speed — that's the real effective duration updating, not just a label.",
  },
  {
    id: "split",
    title: "Split / Cut",
    clip: "02-split",
    body: "Select a clip, move the playhead to where you want the cut, then press Split (the scissors button beside the preview). The clip becomes two independent clips you can trim, delete, or re-speed separately.",
  },
  {
    id: "delete-scene",
    title: "Deleting Scenes",
    clip: "03-delete-scene",
    body: "Every scene in the Scenes panel has a small ✕ button. Deleting a scene removes it from both the storyboard and the timeline in one step — no orphaned clips left behind.",
  },
  {
    id: "trim",
    title: "Trimming Clips",
    clip: "04-trim",
    body: "Every clip on the timeline has a drag handle on each edge. Drag the right handle inward to shorten a clip from the end — the same handle works from the left edge to trim the start.",
  },
  {
    id: "text",
    title: "Text Overlays",
    clip: "05-text",
    body: "Open the Style tab, choose Text and press + Add Text. The layer lands on the FX track at the playhead; click it on the preview to change the wording, font, colour, size, position and background, and to pick an entrance animation. Changes show on the canvas immediately.",
  },
  {
    id: "emoji",
    title: "Emoji Layer",
    clip: "06-emoji",
    body: "Open Style → FX and choose the Emoji tab, then drop emoji onto the canvas and drag each one to its own spot — you can stack as many as you want, each independently positioned and timed.",
  },
  {
    id: "shapes",
    title: "Shapes",
    clip: "07-shape",
    body: "The Shapes tab next to Emoji in Style → FX gives you rectangles, circles, and more, with control over fill color, opacity, border, and corner radius — placed and resized the same way as any other overlay.",
  },
  {
    id: "broll",
    title: "B-Roll: Add, Resize & Animate",
    clip: "09-broll-add",
    clip2: "09b-broll-resize-animate",
    body: "Search real stock footage right inside the editor and drag a result onto the B-Roll track. Once it's placed, resize it on the canvas and add an enter/exit animation (Slide, Fade) from the B-Roll panel.",
  },
  {
    id: "transitions",
    title: "Transitions",
    clip: "10-transitions",
    body: "Open Style → Transitions, then click the small marker where two clips meet on the timeline (it reads Cut · 0.5s until you change it). Pick Fade, Dissolve, Slide, Wipe, Zoom, Blur or another style from the grid and the marker updates.",
  },
  {
    id: "voiceover",
    title: "Voiceover",
    clip: "11-voiceover-ux-walkthrough",
    body: "Open the Sound tab and choose Voice Over. Pick between Standard and Premium voice tiers, filter by gender/accent/language, preview any voice before committing, then apply it to one scene or the whole reel (Apply to scene / Apply to all).",
  },
];

export default function LearnEditorTools() {
  return (
    <LearnPageLayout seo={learnPages.find(p => p.path === "/learn/editor-tools")}>
      <p style={{ color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 32 }}>
        A tool-by-tool tour of the Onyx Reelz editor — a worked example first,
        then a short screen recording of every core feature, so you know
        exactly where to click before you open your own project.
      </p>

      <h2 style={h2Style} id="worked-example">A worked example: tighten a rough cut</h2>
      <p style={pStyle}>
        This is the edit most first drafts need: one clip outstays its welcome,
        there's no title, and one hard cut feels abrupt. We start with a
        15-second rough cut of three five-second clips and fix all three with
        the tools below. Every step here was done in the editor exactly as
        written, and the video at the end is that session, uncut.
      </p>

      <ol style={{ paddingLeft: 22, margin: "16px 0" }}>
        <li style={liStyle}>
          <strong style={strong}>Open the reel.</strong> The timeline shows three
          clips, S1 to S3, and the counter beside the play button reads 0:15.1.
          <LearnImage src={`${ASSETS}/rough-cut-before.jpg`} width={1600} height={1000}
            alt="Onyx Reelz editor showing a rough cut of three five-second clips, S1 to S3, on the timeline with the counter at 0:15.1"
            caption="Step 1. Three five-second clips, 15.1 seconds in total." />
        </li>
        <li style={liStyle}>
          <strong style={strong}>Trim the last clip.</strong> Click S3, then drag
          the handle on its right edge in until the clip is about two seconds
          long. The counter drops to 0:12.1.
          <LearnImage src={`${ASSETS}/rough-cut-trim-last-clip.jpg`} width={1600} height={1000}
            alt="Dragging the right-edge trim handle of the last clip in the Onyx Reelz timeline to shorten it to about two seconds"
            caption="Step 2. Drag the trim handle on the clip's right edge. The reel is now 12.1 seconds." />
          Trimming the end of the final clip is the safest first trim, because
          nothing sits after it that needs to move.
        </li>
        <li style={liStyle}>
          <strong style={strong}>Add a title.</strong> Open the Style tab and
          press + Add Text. A text layer appears on the FX track at the
          playhead, three seconds long by default. Click the text on the
          preview and type your line — here, "Tap. Create. Share."
          <LearnImage src={`${ASSETS}/rough-cut-text-overlay.jpg`} width={1600} height={1000}
            alt="The Text panel in Onyx Reelz with the title Tap. Create. Share. typed in and shown over the preview, with the text layer on the FX track"
            caption="Step 3. The text layer sits on the FX track; the Text panel holds font, colour, size and position." />
        </li>
        <li style={liStyle}>
          <strong style={strong}>Soften one cut.</strong> Still on the Style tab,
          open Transitions and click the small marker on the timeline where S1
          meets S2. It reads Cut · 0.5s. Pick Fade.
          <LearnImage src={`${ASSETS}/rough-cut-fade-transition.jpg`} width={1600} height={1000}
            alt="The Transitions panel in Onyx Reelz with Fade selected for the cut between the first and second clips"
            caption="Step 4. Click the marker between two clips, then choose a transition from the grid." />
        </li>
        <li style={liStyle}>
          <strong style={strong}>Save and reload.</strong> After a reload the reel
          is still 12.1 seconds, with the Fade between S1 and S2 and the title
          on the FX track.
        </li>
      </ol>

      <p style={pStyle}>
        The result: 15.1 seconds down to 12.1, one title, one softened cut.
        Here is the whole session as it happened:
      </p>
      <LearnVideo src={`${ASSETS}/tighten-a-rough-cut.mp4`} poster={`${ASSETS}/tighten-a-rough-cut-poster.jpg`}
        width={1120} height={700} maxWidth={760}
        label="Screen recording of the rough-cut edit: trim, add text, apply a Fade transition"
        caption="The whole edit, 28 seconds, muted. Trim the last clip, add the title, set the Fade." />
      <p style={pStyle}>
        Once the cut is tight, add sound from the Sound tab — our{" "}
        <Link to="/learn/music-promotion" style={linkStyle}>guide for musicians</Link>{" "}
        walks through putting a library track under a reel — or scale the cut
        for other platforms with{" "}
        <Link to="/learn/magic-resize" style={linkStyle}>Magic Resize</Link>.
      </p>

      <h2 style={h2Style} id="tool-by-tool">Tool by tool</h2>
      <p style={pStyle}>
        The short recordings below show each tool on its own. They were
        captured on an earlier layout of the editor, with the tools in a side
        rail; the tools are the same, and now sit under the Create, Sound and
        Style tabs along the top, as the screenshots above show. The text
        under each heading describes where to find it today.
      </p>

      {TOOLS.map(tool => (
        <div key={tool.id} id={tool.id}>
          <h2 style={h2Style}>{tool.title}</h2>
          <p style={pStyle}>{tool.body}</p>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 320px", maxWidth: 480 }}>
              <LearnVideo src={`${CLIPS}/${tool.clip}.mp4`} poster={`${CLIPS}/${tool.clip}-p.jpg`} width={960} height={600} maxWidth={480}
                label={`${tool.title}: screen recording`} caption={tool.clip2 ? "Adding B-roll" : undefined} />
            </div>
            {tool.clip2 && (
              <div style={{ flex: "1 1 320px", maxWidth: 480 }}>
                <LearnVideo src={`${CLIPS}/${tool.clip2}.mp4`} poster={`${CLIPS}/${tool.clip2}-p.jpg`} width={960} height={600} maxWidth={480}
                  label={`${tool.title}: resizing and animating`} caption="Resizing and animating it" />
              </div>
            )}
          </div>
        </div>
      ))}
    </LearnPageLayout>
  );
}
