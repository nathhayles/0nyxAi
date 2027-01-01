import { Link } from "react-router-dom";
import LearnPageLayout from "../components/LearnPageLayout";
import TutorialVideo from "../components/TutorialVideo";
import { learnPages } from "../data/learnPagesSeo";
import { HELP_VIDEOS } from "../utils/helpVideos";

const h2 = { fontSize: 20, fontWeight: 700, color: "var(--onyx-text)", marginTop: 36, marginBottom: 12 };
const p = { color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 16 };
const strong = { color: "var(--onyx-text)" };
const link = { color: "var(--onyx-cyan)" };
const [generalVideo, hookVideo] = HELP_VIDEOS.templates;

export default function LearnTemplates() {
  return (
    <LearnPageLayout seo={learnPages.find((x) => x.path === "/learn/templates")}>
      <p style={{ ...p, marginBottom: 32 }}>Templates make finished clips from your own words and pictures. They are drawn by our code, so no AI video is generated and you can check a free preview before you pay.</p>
      <TutorialVideo video={generalVideo} />

      <h2 style={h2}>Where to find them</h2>
      <p style={p}>Open a reel in the editor and press <strong style={strong}>Templates</strong> in the top bar. Choose a template, fill in the fields and press <strong style={strong}>Free preview</strong>. You only pay when you render.</p>

      <h2 style={h2}>Product promo</h2>
      <p style={p}>A headline, an optional price or offer line and web address, one to three pictures, and optionally a video, a logo and music you have the rights to. The result is a 9:16 clip of about 5 to 13 seconds. It costs 15 credits.</p>

      <h2 style={h2}>Hook card</h2>
      <p style={p}>A 2.5 second opening card: one large line, with an optional small label and background picture. It is added as your first scene. Voiceover, sound effects, captions and B-roll move 2.5 seconds later with your scenes, and music starts under the card. Deleting the card moves everything back. It costs 1 credit.</p>
      <TutorialVideo video={hookVideo} />

      <h2 style={h2}>End card</h2>
      <p style={p}>A 2.5 second closing card: a big line, an optional button and web address, and your logo. It is added as your last scene, and music that ran to the end of the reel carries on under it. It costs 1 credit.</p>

      <h2 style={h2}>Stick man reel</h2>
      <p style={p}>A narrated, drawn explainer from a topic or your own script. See the <Link to="/learn/stick-man-reels" style={link}>stick man reels guide</Link>.</p>

      <h2 style={h2}>Cartoon reel</h2>
      <p style={p}>Our own cartoon characters act out your topic in about 30 seconds, in English, 9:16. You see a free preview first. It costs 10 credits with free voices or 15 with premium voices, and redoing one scene costs 1 or 3 credits. You can draft up to ten scripts a day.</p>

      <p style={{ ...p, marginBottom: 0 }}>A failed render is refunded. Every finished clip is also saved in your Library.</p>
    </LearnPageLayout>
  );
}
