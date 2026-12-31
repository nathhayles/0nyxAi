import { Link } from "react-router-dom";
import LearnPageLayout from "../components/LearnPageLayout";
import TutorialVideo from "../components/TutorialVideo";
import { draftLearnPages } from "../data/learnPagesSeo";
import { HELP_VIDEOS } from "../utils/helpVideos";

const h2 = { fontSize: 20, fontWeight: 700, color: "var(--onyx-text)", marginTop: 36, marginBottom: 12 };
const p = { color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 16 };
const strong = { color: "var(--onyx-text)" };
const link = { color: "var(--onyx-cyan)" };

export default function LearnStickManReels() {
  return (
    <LearnPageLayout seo={draftLearnPages.find((x) => x.path === "/learn/stick-man-reels")}>
      <p style={{ ...p, marginBottom: 32 }}>A stick man reel is a short narrated explainer drawn by our code: a topic or a script becomes spoken lines, each with its own drawing and captions.</p>
      {HELP_VIDEOS.stickman.map((v) => <TutorialVideo key={v.src} video={v} />)}

      <h2 style={h2}>Start from a topic or a script</h2>
      <p style={p}>In the editor, press <strong style={strong}>Templates</strong> and choose <strong style={strong}>Stick man reel</strong>. Give it a topic and it writes the lines, or paste your own script. Pick the language and a voice, and a whiteboard or chalkboard look.</p>

      <h2 style={h2}>Check the lines before you pay</h2>
      <p style={p}>You can edit every line. The facts each line relies on are listed beside it so you can check them: a script writer can be wrong, and you are the one publishing it. If the voice says a name badly, you can tell it how to say it and listen first.</p>

      <h2 style={h2}>Render and reuse</h2>
      <p style={p}>A reel is up to 60 seconds, 9:16, and costs 15 credits. It takes a few minutes, and a failed render is refunded. Each line arrives as its own scene, so you can reorder, trim or add music in the editor.</p>
      <p style={p}>To change one line, edit that scene's narration and press <strong style={strong}>Redo this scene</strong>. A redo keeps the reel's voice and look, and costs 1 credit, or 2 for a new drawing.</p>

      <p style={{ ...p, marginBottom: 0 }}>Want an opening or closing card as well? See the <Link to="/learn/templates" style={link}>Templates guide</Link>.</p>
    </LearnPageLayout>
  );
}
