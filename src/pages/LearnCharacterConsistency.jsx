import { Link } from "react-router-dom";
import LearnPageLayout from "../components/LearnPageLayout";
import { learnPages } from "../data/learnPagesSeo";

const h2Style = { fontSize: 20, fontWeight: 700, color: "var(--onyx-text)", marginTop: 36, marginBottom: 12 };
const pStyle = { color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 16 };
const listStyle = { color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 16, paddingLeft: 20, lineHeight: 1.6 };
const strong = { color: "var(--onyx-text)" };
const code = { color: "var(--onyx-cyan)" };

export default function LearnCharacterConsistency() {
  return (
    <LearnPageLayout
      seo={learnPages.find(p => p.path === "/learn/character-consistency")}
    >
      <p style={{ color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 32 }}>
        How to keep an AI-generated character looking the same across every scene, using Onyx Reelz's Character Library.
      </p>

      <h2 style={h2Style}>The problem with plain text descriptions</h2>
      <p style={pStyle}>
        Describing a character in words — "a woman with long dark hair,
        athletic build, mid-20s" — gives an AI video model a rough starting
        point, but it reinterprets that description completely fresh on every
        single generation. The result is a character who subtly shifts from
        scene to scene: different facial features, different build, sometimes
        different hair entirely, even though the text prompt never changed.
        For any content built around a recurring character, this
        inconsistency undermines the whole point.
      </p>
      <svg viewBox="0 0 500 160" style={{ width: "100%", maxWidth: 500, margin: "24px auto", display: "block" }}>
        <text x="120" y="20" textAnchor="middle" fill="var(--onyx-text-faint)" fontSize="11">Text description</text>
        {[0, 1, 2].map(i => (
          <circle key={i} cx={60 + i * 60} cy="80" r={16 + i * 3} fill="var(--onyx-text-faint)" opacity={0.5 + i * 0.15} />
        ))}
        <text x="120" y="140" textAnchor="middle" fill="var(--onyx-text-faint)" fontSize="10">drifts each generation</text>
        <line x1="250" y1="10" x2="250" y2="150" stroke="var(--onyx-hairline-strong)" />
        <text x="380" y="20" textAnchor="middle" fill="var(--onyx-cyan)" fontSize="11">Reference photo</text>
        {[0, 1, 2].map(i => (
          <circle key={i} cx={350 + i * 60} cy="80" r="17" fill="var(--onyx-cyan)" opacity="0.85" />
        ))}
        <text x="380" y="140" textAnchor="middle" fill="var(--onyx-text)" fontSize="10">stays consistent</text>
      </svg>

      <h2 style={h2Style}>The fix: real reference photos, not adjectives</h2>
      <p style={pStyle}>
        AI video models read actual reference images far more reliably than
        written descriptions. Upload two or more real photos to a Character in
        your Character Library, and every generation that references that
        Character draws from the same concrete visual source — the same face,
        the same features, held consistently rather than reimagined each time.
      </p>
      <svg viewBox="0 0 500 200" style={{ width: "100%", maxWidth: 500, margin: "24px auto", display: "block" }}>
        <rect x="10" y="70" width="80" height="60" rx="6" fill="var(--onyx-text-dim)" />
        <text x="50" y="145" textAnchor="middle" fill="var(--onyx-text-faint)" fontSize="10">Reference photo</text>
        {[0, 1, 2].map(i => (
          <g key={i}>
            <line x1="95" y1="100" x2="180" y2={40 + i * 60} stroke="var(--onyx-cyan)" strokeWidth="1.5" />
            <rect x="185" y={20 + i * 60} width="90" height="50" rx="6" fill="none" stroke="var(--onyx-hairline-strong)" />
            <circle cx="230" cy={45 + i * 60} r="12" fill="var(--onyx-text-dim)" />
            <text x="230" y={90 + i * 60} textAnchor="middle" fill="var(--onyx-text-faint)" fontSize="9">Scene {i + 1}</text>
          </g>
        ))}
        <text x="300" y="100" fill="var(--onyx-text)" fontSize="12">Same face, every scene</text>
      </svg>

      <h2 style={h2Style}>Tagging a character in your prompt</h2>
      <p style={pStyle}>
        Once a Character exists in your library, you can tag them directly
        inside a scene's prompt text by typing <strong style={{ color: "var(--onyx-text)" }}>@</strong> followed
        by the character's name — an autocomplete list of your saved
        Characters pops up as you type. Selecting one inserts a tag like{" "}
        <code style={{ color: "var(--onyx-cyan)" }}>@Riley</code> (multi-word
        names have their spaces stripped, so "Onyx Guide" becomes{" "}
        <code style={{ color: "var(--onyx-cyan)" }}>@OnyxGuide</code>). The tag
        binds to that Character's reference photos behind the scenes and is
        never rendered as visible text in the output. You don't need to
        re-describe the character's appearance in every scene; the tag does
        that work for you, consistently.
      </p>

      <h2 style={h2Style}>Character Lock for multi-scene reels</h2>
      <p style={pStyle}>
        For a reel built across several connected scenes, turn on Character
        Lock. Every scene in the pipeline automatically inherits the same
        character reference — including a real extracted frame from the
        previous scene's own output, not just the original upload photo. This
        means appearance, lighting, and setting carry forward naturally from
        shot to shot, the way a real continuous scene would, rather than
        resetting with each new generation.
        See how this plays out across a long narrative in <Link to="/learn/historical-cinematic" style={{ color: "var(--onyx-cyan)" }}>Historical and Cinematic Storytelling</Link>.
      </p>

      <h2 style={h2Style}>Reference mode: two settings, two real tradeoffs</h2>
      <p style={pStyle}>
        Every Character has a reference mode setting with two options, shown
        exactly as they appear in the Character Library:
      </p>
      <img
        src="https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/content-pipeline/learn-assets/character-reference-mode-ui.png"
        alt="Onyx Reelz Character Library reference mode setting, showing Scene accuracy and Character consistency options"
        style={{ width: "100%", maxWidth: 480, display: "block", margin: "16px auto", borderRadius: 10, border: "0.5px solid var(--onyx-hairline-strong)" }}
      />
      <p style={pStyle}>
        <strong style={{ color: "var(--onyx-text)" }}>Scene accuracy</strong> (the
        default) is a more surprising setting than its name suggests: with it
        selected, a Character's look comes entirely from the text description
        you filled in — build, hair, eye color, and so on — not from the
        reference photos at all. The photos still get uploaded and stored, but
        this mode prioritizes your scene's prompt over anchoring to any
        specific image.
      </p>
      <p style={pStyle}>
        <strong style={{ color: "var(--onyx-text)" }}>Character consistency</strong>{" "}
        flips that: scenes closely match the actual reference photo. The real
        tradeoff worth knowing before you pick it — a generation in this mode
        may start the video anchored to that reference photo itself rather
        than the scene you described, so the opening moment can read as more
        "photo coming to life" than "scene beginning." For a character who
        needs to look identical across many generations, that's usually a
        worthwhile trade. For a character who needs to convincingly inhabit a
        wide range of different scenes, Scene Accuracy is often the better
        starting point.
      </p>

      <h2 style={h2Style}>Giving your character a voice</h2>
      <p style={pStyle}>
        A character can also have its own voice, so every scene they appear
        in sounds like the same person.
      </p>
      <ul style={listStyle}>
        <li>
          <strong style={strong}>Link a voice:</strong> in the Character
          Library, click <strong style={strong}>Edit</strong> on the character
          and set <strong style={strong}>Linked voice</strong>. Pick one from
          the list, or paste an ElevenLabs voice ID from your ElevenLabs
          library.
        </li>
        <li>
          <strong style={strong}>One character in a scene:</strong> tag them
          (for example <code style={code}>@Opal</code>) in the Action box or
          the narration. Their voice is used automatically, and the Voice Over
          panel shows "Using Opal's voice".
        </li>
        <li>
          <strong style={strong}>Several characters in a scene:</strong> start
          each spoken line with <code style={code}>@Name:</code>, including the
          colon — for example <code style={code}>@Opal: Welcome to the show.</code>{" "}
          then <code style={code}>@Max: Thanks for having me.</code>
        </li>
        <li>
          Tags are never spoken or shown in captions.
        </li>
        <li>
          After editing the narration or changing a voice, click{" "}
          <strong style={strong}>Apply</strong> in the Voice Over panel to
          regenerate the voiceover.
        </li>
      </ul>

      <h2 style={h2Style}>Lip-syncing a character</h2>
      <p style={pStyle}>
        Lip-sync matches the character's mouth to their voiceover. It works
        for single-speaker scenes only. Apply the voiceover first, then use
        the scene's <strong style={strong}>Lip-sync</strong> button — about
        86 credits for a 5-second clip, 171 for 10 seconds. The narration must
        fit within the video's length. If you change the voiceover afterwards,
        run lip-sync again.
      </p>

      <h2 style={h2Style}>Talking presenter: a character speaking to camera</h2>
      <p style={pStyle}>
        For talking-to-camera shots, pick <strong style={strong}>Talking
        presenter</strong> in the Scenes panel's model dropdown. Tag one
        character in the scene; Onyx makes a still of them in the scene's
        setting and animates it speaking the voiceover — made first in their
        linked voice if the scene doesn't have one. It replaces both the
        video model and lip-sync for these shots, at a fraction of the cost:
        about 11 credits a second at 768p (7 at 480p), plus the start frame:
        6 credits, or 16 at High quality. The voiceover can be up to 15 seconds; split longer narration
        across two scenes. On the Create page it's on by default: after your
        script is analysed you'll see each scene's mode and exact cost, and
        can switch any presenter scene back to the video model before
        anything is charged.
      </p>

      <h2 style={h2Style}>What this doesn't do</h2>
      <p style={pStyle}>
        Character consistency through reference photos anchors appearance —
        face, build, general look. It doesn't control wardrobe, expression, or
        pose on its own; those still come from what you describe in each
        scene's prompt text. A character can look like the same person while
        wearing different outfits or expressing different emotions scene to
        scene, which is usually exactly what you want for real storytelling.
      </p>

      <h2 style={h2Style}>Getting started</h2>
      <p style={{ ...pStyle, marginBottom: 0 }}>
        Head to your{" "}
        <Link to="/characters" style={{ color: "var(--onyx-cyan)" }}>Character Library</Link>{" "}
        to create your first Character, upload at least two clear reference
        photos, and choose a reference mode. From there, tag them directly in
        your scene prompts on the{" "}
        <Link to="/create" style={{ color: "var(--onyx-cyan)" }}>Create</Link>{" "}
        page and — for multi-scene reels — enable Character Lock to carry that
        consistency all the way through.
      </p>
    </LearnPageLayout>
  );
}
