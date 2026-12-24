import { Link } from "react-router-dom";
import LearnPageLayout from "../components/LearnPageLayout";
import PromptResultShowcase from "../components/PromptResultShowcase";
import { learnPages } from "../data/learnPagesSeo";

const h2Style = { fontSize: 20, fontWeight: 700, color: "var(--onyx-text)", marginTop: 36, marginBottom: 12 };
const pStyle = { color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 16 };

export default function LearnSeedancePrompting() {
  return (
    <LearnPageLayout
      seo={learnPages.find(p => p.path === "/learn/seedance-prompting")}
    >
      <p style={{ color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 32 }}>
        How to get the best results from Seedance 2.0, our premium AI video model with native audio generation.
      </p>

      <h2 style={h2Style}>Onyx Reelz's premium model</h2>
      <p style={pStyle}>
        Seedance 2.0 is our highest-quality video model — the only one on Onyx
        Reelz that generates video and audio together, in a single pass, rather
        than requiring a separate lip-sync or sound step afterward. It costs
        more per generation than our other engines, and the difference shows up
        most clearly in scenes with complex motion: physical action, dance,
        sports, and anything where realistic movement is the whole point of the
        shot.
      </p>

      <h2 style={h2Style}>The same core structure, with real specificity rewarded</h2>
      <p style={pStyle}>
        Like every model on Onyx Reelz, Seedance responds best to a clear
        structure: subject and action first, then environment, camera, and
        lighting — see our{" "}
        <Link to="/learn/camera-glossary" style={{ color: "var(--onyx-cyan)" }}>Camera Glossary</Link>{" "}
        for the full vocabulary. Seedance in particular rewards genuine detail —
        aim for 60 to 100 words of real, concrete description rather than a much
        longer prompt padded with vague mood language. "A woman sprints across
        wet pavement, rain streaking past the frame, streetlights blurring
        behind her" gives Seedance far more to work with than "a dramatic
        action scene."
      </p>

      <h2 style={h2Style}>A real prompt at the right length</h2>
      <p style={pStyle}>
        A genuine Seedance prompt from Onyx Reelz, right in that 60-100 word
        range, next to what it actually produced:
      </p>
      <PromptResultShowcase
        label="Real Seedance generation"
        videoUrl="https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/kling_2836bb93-2501-4926-95e8-a3cbe1fe1341.mp4"
        prompt="A golden retriever puppy running joyfully across a sunlit meadow, slow motion. The puppy bounds through tall grass with ears fluttering, tail wagging with pure delight. Warm sunlight bathes the scene, creating a dreamy, ethereal atmosphere. The meadow stretches endlessly behind, dotted with wildflowers swaying gently. The puppy's fur catches the light, glowing golden. Soft, natural golden hour rim lighting. Shot on Sony A7, shallow depth of field, film grain, vertical portrait format. Dutch angle. Slow tilt up."
      />
      <p style={pStyle}>
        Note how much of this is specific, checkable detail — "ears
        fluttering," "tail wagging," "fur catches the light" — the kind of
        concrete physical description that rewards Seedance's strength in
        motion-heavy scenes, rather than a shorter prompt that just names the
        subject and hopes the model fills in the rest.
      </p>

      <h2 style={h2Style}>One action per scene, still</h2>
      <p style={pStyle}>
        The same discipline that makes any AI video prompt work applies here
        too. Stack two or three actions into one clip and you'll usually get a
        muddier, less predictable result than committing to one well-described
        beat.
      </p>

      <h2 style={h2Style}>Native audio, genuinely included</h2>
      <svg viewBox="0 0 500 140" role="img" aria-labelledby="seedance-audio-title" style={{ width: "100%", maxWidth: 500, margin: "24px auto", display: "block" }}>
        <title id="seedance-audio-title">Seedance 2.0 generates video and audio together in one pass, unlike other AI video models that need a separate lip-sync step</title>
        <text x="10" y="20" fill="var(--onyx-text-faint)" fontSize="11">Other models</text>
        <rect x="10" y="35" width="120" height="40" rx="6" fill="none" stroke="var(--onyx-hairline-strong)" />
        <text x="70" y="59" textAnchor="middle" fill="var(--onyx-text)" fontSize="10">Video</text>
        <text x="155" y="59" fill="var(--onyx-text-faint)" fontSize="14">→</text>
        <rect x="180" y="35" width="120" height="40" rx="6" fill="none" stroke="var(--onyx-hairline-strong)" />
        <text x="240" y="59" textAnchor="middle" fill="var(--onyx-text)" fontSize="10">Separate audio/lip-sync</text>
        <text x="10" y="105" fill="var(--onyx-cyan)" fontSize="11">Seedance 2.0</text>
        <rect x="10" y="115" width="290" height="20" rx="6" fill="none" stroke="var(--onyx-cyan)" />
        <text x="155" y="129" textAnchor="middle" fill="var(--onyx-text)" fontSize="10">Video + audio, one pass</text>
      </svg>
      <p style={pStyle}>
        This is Seedance 2.0's real differentiator. Dialogue, ambient sound, and
        music are generated as part of the same pass as the video — matched to
        what's happening on screen automatically, at no extra cost regardless of
        whether you request it. For a scene that just needs atmosphere — wind,
        footsteps, distant traffic — you don't need a separate voiceover or
        sound-design step the way you would with our other models.
      </p>
      <p style={pStyle}>
        If your scene involves a character speaking specific dialogue, describe
        both what they're doing and roughly what kind of vocal delivery you
        want — "she speaks urgently, low and controlled" — since Seedance is
        interpreting tone from your description, not from a separate script
        field.
      </p>

      <h2 style={h2Style}>Where Seedance fits relative to our other models</h2>
      <p style={pStyle}>
        Seedance 2.0 sits above Kling in both cost and typical output quality,
        particularly for motion-heavy content. It doesn't currently support the
        character-reference @Name tagging system Kling uses, so it's not
        the right choice for a scene that depends on a specific recurring
        character's appearance — use Kling with Character Lock for that, and
        reach for Seedance when the scene's own motion or audio is what matters
        most.
        Our <Link to="/learn/kling-prompting" style={{ color: "var(--onyx-cyan)" }}>Kling Prompting Guide</Link> covers that character workflow, and <Link to="/learn/choosing-a-model" style={{ color: "var(--onyx-cyan)" }}>Choosing the Right AI Video Model</Link> compares all four models side by side.
      </p>

      <h2 style={h2Style}>When to reach for Seedance 2.0</h2>
      <svg viewBox="0 0 400 100" role="img" aria-labelledby="seedance-usecase-title" style={{ width: "100%", maxWidth: 400, margin: "24px auto", display: "block" }}>
        <title id="seedance-usecase-title">Seedance 2.0 is best suited for scenes with complex physical motion like dance, sports, and action</title>
        <line x1="20" y1="60" x2="380" y2="60" stroke="var(--onyx-hairline-strong)" />
        <text x="20" y="80" fill="var(--onyx-text-faint)" fontSize="9">Simple dialogue</text>
        <text x="340" y="80" fill="var(--onyx-cyan)" fontSize="9">Action / dance / sports</text>
        <circle cx="340" cy="60" r="8" fill="var(--onyx-cyan)" />
        <text x="200" y="40" textAnchor="middle" fill="var(--onyx-text)" fontSize="11">Motion complexity →</text>
      </svg>
      <p style={pStyle}>
        Choose it for scenes with genuine physical complexity — a dance
        sequence, an action beat, sports footage, anything where realistic
        movement is the star of the shot — or any time you want audio baked
        directly into the clip rather than layered on afterward. For
        straightforward dialogue scenes or character-driven storytelling where
        consistency matters more than raw motion fidelity, Kling with Character
        Lock is usually the better fit.
      </p>

      <p style={{ ...pStyle, marginBottom: 0 }}>
        Ready to try it? <Link to="/create" style={{ color: "var(--onyx-cyan)" }}>Start creating</Link> with Seedance 2.0 on Onyx Reelz.
      </p>
    </LearnPageLayout>
  );
}
