import { Link } from "react-router-dom";
import LearnPageLayout from "../components/LearnPageLayout";
import PromptResultShowcase from "../components/PromptResultShowcase";
import { LearnImage } from "../components/LearnMedia";
import { learnPages } from "../data/learnPagesSeo";

const ASSETS = "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-assets/historical-cinematic";
const linkStyle = { color: "var(--onyx-cyan)" };

const h2Style = { fontSize: 20, fontWeight: 700, color: "var(--onyx-text)", marginTop: 36, marginBottom: 12 };
const pStyle = { color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 16 };

export default function LearnHistoricalCinematic() {
  return (
    <LearnPageLayout
      seo={learnPages.find(p => p.path === "/learn/historical-cinematic")}
    >
      <p style={{ color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 32 }}>
        How to create dramatic, film-quality historical and narrative content.
      </p>

      <h2 style={h2Style}>Built for narrative from the ground up</h2>
      <p style={pStyle}>
        Cinematic is Onyx Reelz's default creative mode, tuned for dramatic
        lighting, considered camera work, and a genuine film look rather than
        a flat, commercial aesthetic. For historical drama, period
        storytelling, or any narrative content where visual atmosphere
        carries real weight, this is the natural starting point.
      </p>

      <h2 style={h2Style}>Setting it up in Onyx</h2>
      <p style={pStyle}>
        On the Create page, set Generation mode to AI Video. Two settings then
        matter for story work. Visual theme is Cinematic by default, and
        Content mode offers Cinematic ("dramatic, story-driven visuals") or
        Marketing ("polished, commercial ad-style visuals"). The app
        describes Cinematic as a slower, story-paced scene count with dramatic
        camera direction, tuned for narrative content.
      </p>
      <LearnImage src={`${ASSETS}/create-cinematic-content-mode-v2.jpg`} width={1600} height={980} maxWidth={720}
        alt="The Create page in Onyx Reelz with Generation mode set to AI Video, Visual theme Cinematic and Content mode Cinematic, dramatic story-driven visuals"
        caption="Create, with Generation mode on AI Video: Visual theme and Content mode both on Cinematic." />
      <p style={pStyle}>
        For a story that follows the same person, open the Characters panel
        below it and turn on Character Lock. The app's own description of it:
        it extracts a reference frame from scene 1 and pins the character
        across all scenes. The character itself comes from your{" "}
        <Link to="/characters" style={linkStyle}>Character Library</Link>.
      </p>
      <LearnImage src={`${ASSETS}/create-character-lock.jpg`} width={1600} height={1100} maxWidth={720}
        alt="The Characters panel on the Create page in Onyx Reelz showing the Character Lock option and the Talking presenter option"
        caption="The Characters panel on Create, with Character Lock." />

      <h2 style={h2Style}>Use the full camera vocabulary deliberately</h2>
      <p style={pStyle}>
        Cinematic storytelling depends on camera choices that mean something,
        not just movement for its own sake. A low angle makes a figure feel
        powerful or imposing — useful for a commanding historical leader or a
        moment of triumph. A high angle does the opposite, making a subject
        feel small or overwhelmed — fitting for a moment of defeat or
        vulnerability. A slow tracking shot pulls a viewer into a scene's
        motion; a static wide establishing shot lets a moment breathe. See
        our full{" "}
        <Link to="/learn/camera-glossary" style={{ color: "var(--onyx-cyan)" }}>Camera Glossary</Link>{" "}
        for the complete toolkit and when each choice actually earns its
        place in a scene.
      </p>
      <svg viewBox="0 0 400 140" role="img" aria-labelledby="historical-angle-title" style={{ width: "100%", maxWidth: 400, margin: "24px auto", display: "block" }}>
        <title id="historical-angle-title">Low camera angle conveys power in historical storytelling, high camera angle conveys vulnerability</title>
        <g transform="translate(20,10)">
          <polygon points="60,10 45,40 75,40" fill="var(--onyx-cyan)" />
          <circle cx="60" cy="70" r="16" fill="var(--onyx-text-dim)" />
          <text x="60" y="115" textAnchor="middle" fill="var(--onyx-text)" fontSize="10">Low angle</text>
          <text x="60" y="130" textAnchor="middle" fill="var(--onyx-text-faint)" fontSize="9">powerful, heroic</text>
        </g>
        <g transform="translate(220,10)">
          <circle cx="60" cy="40" r="16" fill="var(--onyx-text-dim)" />
          <polygon points="60,100 45,70 75,70" fill="var(--onyx-cyan)" />
          <text x="60" y="115" textAnchor="middle" fill="var(--onyx-text)" fontSize="10">High angle</text>
          <text x="60" y="130" textAnchor="middle" fill="var(--onyx-text-faint)" fontSize="9">vulnerable, small</text>
        </g>
      </svg>

      <p style={pStyle}>
        A real example built on exactly that low-angle, dramatic-lighting
        combination:
      </p>
      <PromptResultShowcase
        label="Real Kling generation"
        posterUrl="https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-assets/historical-cinematic/low-angle-presenter-poster.jpg"
        videoUrl="https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/kling_0ea27dfe-1bdb-4d00-bd16-a077710cea9b.mp4"
        prompt="A confident on-screen presenter appears in one smooth continuous cinematic cut, consistent editorial styling and mood throughout, warm cinematic lighting, low angle, handheld follow, soft warm key light with gentle fill creating flattering shadows, shot on Sony A7, shallow depth of field, crisp commercial clarity, vertical portrait format, mobile-first framing, clean product-ad composition."
      />

      <h2 style={h2Style}>Reading that prompt, phrase by phrase</h2>
      <p style={pStyle}>
        The clip above came from this exact prompt on Kling 2.6 Pro, 9:16:
        "A confident on-screen presenter appears in one smooth continuous
        cinematic cut, consistent editorial styling and mood throughout, warm
        cinematic lighting, low angle, handheld follow, soft warm key light
        with gentle fill creating flattering shadows, shot on Sony A7, shallow
        depth of field, crisp commercial clarity, vertical portrait format,
        mobile-first framing, clean product-ad composition." Here is what each
        part asks the model for:
      </p>
      <ul style={{ ...pStyle, paddingLeft: 22 }}>
        <li><strong style={{ color: "var(--onyx-text)" }}>"One smooth continuous cinematic cut"</strong> — a single unbroken shot, not a montage.</li>
        <li><strong style={{ color: "var(--onyx-text)" }}>"Low angle"</strong> — where the camera sits: below the subject, looking up, which is the powerful angle from the diagram above.</li>
        <li><strong style={{ color: "var(--onyx-text)" }}>"Handheld follow"</strong> — how it moves: trailing the subject with a little human wobble.</li>
        <li><strong style={{ color: "var(--onyx-text)" }}>"Warm cinematic lighting, soft warm key light with gentle fill"</strong> — the light does the mood; naming a key and a fill is what keeps the shadows soft.</li>
        <li><strong style={{ color: "var(--onyx-text)" }}>"Shot on Sony A7, shallow depth of field"</strong> — a lens look: the background falls out of focus and the face stays sharp.</li>
      </ul>
      <p style={pStyle}>
        To be straight about it: this is a presenter clip, not a period piece,
        and we haven't generated a historical example for this guide. What
        carries over to historical work is the habit of naming the camera and
        the light, one decision at a time. A prompt to start from (we haven't
        run this one): "A weathered sea captain at the rail of a wooden
        sailing ship at dawn, 1805, low angle, slow tracking shot, warm low sun
        through sea mist, soft key light with gentle fill, shallow depth of
        field, period costume, no modern objects in frame." Change one thing
        at a time and compare, and see the{" "}
        <Link to="/learn/kling-prompting" style={linkStyle}>Kling Prompting Guide</Link>{" "}
        for the four-part structure behind it.
      </p>

      <h2 style={h2Style}>Keep a character consistent across a long story</h2>
      <p style={pStyle}>
        Historical and narrative content often follows the same character
        across many scenes — sometimes an entire arc. Use the Character
        Library and Character Lock to hold their appearance steady from the
        opening shot to the last, rather than relying on a text description
        that reinterprets them slightly differently each time. Our{" "}
        <Link to="/learn/character-consistency" style={{ color: "var(--onyx-cyan)" }}>Character Consistency Guide</Link>{" "}
        covers the full setup.
      </p>

      <h2 style={h2Style}>Chain scenes for real continuity</h2>
      <p style={pStyle}>
        A multi-scene pipeline with Character Lock enabled carries visual
        continuity forward automatically — lighting, setting, and character
        appearance flow from one scene into the next the way a real
        continuous story would, rather than resetting with each new
        generation. This matters especially for historical content, where
        maintaining a believable, consistent world across many scenes is
        often what separates something that feels like a real story from a
        series of disconnected clips.
      </p>
      <svg viewBox="0 0 500 100" role="img" aria-labelledby="historical-chain-title" style={{ width: "100%", maxWidth: 500, margin: "24px auto", display: "block" }}>
        <title id="historical-chain-title">Character Lock chains multiple scenes together for continuous historical narrative storytelling</title>
        {[0, 1, 2, 3].map(i => (
          <g key={i} transform={`translate(${i * 125 + 10}, 20)`}>
            <rect width="100" height="55" rx="6" fill="none" stroke="var(--onyx-cyan)" />
            <text x="50" y="32" textAnchor="middle" fill="var(--onyx-text)" fontSize="10">Scene {i + 1}</text>
            {i < 3 && <text x="108" y="35" fill="var(--onyx-text-faint)" fontSize="14">→</text>}
          </g>
        ))}
      </svg>

      <h2 style={h2Style}>Choosing the right model for dramatic weight</h2>
      <p style={pStyle}>
        Not every scene in a historical narrative needs the same visual
        fidelity. Draft your pacing and composition cheaply on Wan, build the
        character-driven dialogue scenes on Kling with Character Lock, and
        reserve Veo 3.1 for the single hero shot that needs to carry real
        dramatic weight — a defining moment, a striking landscape, a
        close-up meant to linger. Our full{" "}
        <Link to="/learn/choosing-a-model" style={{ color: "var(--onyx-cyan)" }}>model comparison</Link>{" "}
        walks through when each choice earns its cost.
        For writing the Kling scenes themselves, the <Link to="/learn/kling-prompting" style={{ color: "var(--onyx-cyan)" }}>Kling Prompting Guide</Link> covers the structure.
      </p>

      <h2 style={h2Style}>Getting started</h2>
      <p style={{ ...pStyle, marginBottom: 0 }}>
        Build your central character in the{" "}
        <Link to="/characters" style={{ color: "var(--onyx-cyan)" }}>Character Library</Link>,
        then start structuring your narrative scene by scene on{" "}
        <Link to="/create" style={{ color: "var(--onyx-cyan)" }}>Create</Link>{" "}
        — naming camera movement and composition deliberately where the
        story calls for it, and letting the system fill in fitting choices
        where it doesn't.
      </p>
    </LearnPageLayout>
  );
}
