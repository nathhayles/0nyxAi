import { Link } from "react-router-dom";
import LearnPageLayout from "../components/LearnPageLayout";
import { LearnImage, LearnVideo } from "../components/LearnMedia";
import { learnPages } from "../data/learnPagesSeo";

const ASSETS = "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-assets/music-promotion";

const h2Style = { fontSize: 20, fontWeight: 700, color: "var(--onyx-text)", marginTop: 36, marginBottom: 12 };
const pStyle = { color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 16 };

export default function LearnMusicPromotion() {
  return (
    <LearnPageLayout
      seo={learnPages.find(p => p.path === "/learn/music-promotion")}
    >
      <p style={{ color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 32 }}>
        How musicians use Onyx Reelz to create music videos, lyric videos, and promotional content.
      </p>

      <h2 style={h2Style}>Original content, start to finish</h2>
      <p style={pStyle}>
        Onyx Reelz's AI Rapper writes lyrics from a topic and a mood, then
        generates the vocals and the instrumental together in one pass — a
        complete original track built from a single prompt, without needing a
        producer, a studio session, or a separate vocalist. Once you have a
        track with real lyrics, Turn into Music Video builds a complete,
        synced video from it automatically — see our{" "}
        <Link to="/learn/music-video" style={{ color: "var(--onyx-cyan)" }}>
          Turn a Song Into a Music Video guide
        </Link>{" "}
        for the full walkthrough.
      </p>

      <h2 style={h2Style}>AI Rapper, step by step</h2>
      <p style={pStyle}>
        Open the AI Rapper tab in{" "}
        <Link to="/music" style={{ color: "var(--onyx-cyan)" }}>Music Studio</Link>.
        You give it a topic (what the song is about), an optional mood, and a
        length: Short (about 30–45 seconds), Standard (60–90 seconds) or Full
        song (2.5–3 minutes). Then press Write Lyrics. The lyrics step is
        free, so you can rewrite until you like them; only the track itself,
        generated once you're happy, uses credits.
      </p>
      <LearnImage src={`${ASSETS}/ai-rapper-tab-v2.jpg`} width={1440} height={650} maxWidth={640}
        alt="The AI Rapper tab in Onyx Reelz Music Studio, with Topic, Mood and Length fields and a Write Lyrics button"
        caption="The AI Rapper tab: topic, optional mood, length, then Write Lyrics." />

      <h2 style={h2Style}>Turn an existing song into a promo video</h2>
      <p style={pStyle}>
        Beyond original tracks, Onyx Reelz's Fadr stem-separation integration
        lets you isolate the vocal or instrumental stem from an existing
        song. Use an isolated instrumental as the backing track for new
        visual content, or build a lyric video around isolated vocals —
        genuinely useful for promoting a release without needing separate
        audio production tools.
      </p>
      <p style={pStyle}>
        The Tools tab in Music Studio is where this happens. Upload an MP3,
        WAV, M4A or OGG file (or paste a link to one) and choose Analyse for
        the track's BPM, key and mode, Remove Vocals for an instrumental, or
        Separate Stems for vocals, drums, bass and melody. The tab shows what
        each one costs before you run it.
      </p>
      <LearnImage src={`${ASSETS}/audio-tools-fadr-v2.jpg`} width={1440} height={710} maxWidth={640}
        alt="The Tools tab in Onyx Reelz Music Studio with an upload area and three buttons: Analyse, Remove Vocals and Separate Stems"
        caption="The Tools tab, powered by Fadr: Analyse, Remove Vocals, Separate Stems." />
      <svg viewBox="0 0 400 120" role="img" aria-labelledby="music-stems-title" style={{ width: "100%", maxWidth: 400, margin: "24px auto", display: "block" }}>
        <title id="music-stems-title">Fadr stem separation splits a song into isolated vocal and instrumental tracks</title>
        <rect x="10" y="40" width="80" height="30" rx="6" fill="var(--onyx-text-dim)" />
        <text x="50" y="90" textAnchor="middle" fill="var(--onyx-text-faint)" fontSize="9">Original track</text>
        <line x1="95" y1="55" x2="160" y2="30" stroke="var(--onyx-cyan)" strokeWidth="1.5" />
        <line x1="95" y1="55" x2="160" y2="80" stroke="var(--onyx-cyan)" strokeWidth="1.5" />
        <rect x="165" y="15" width="90" height="30" rx="6" fill="none" stroke="var(--onyx-cyan)" />
        <text x="210" y="34" textAnchor="middle" fill="var(--onyx-text)" fontSize="9">Vocals</text>
        <rect x="165" y="65" width="90" height="30" rx="6" fill="none" stroke="var(--onyx-cyan)" />
        <text x="210" y="84" textAnchor="middle" fill="var(--onyx-text)" fontSize="9">Instrumental</text>
      </svg>

      <h2 style={h2Style}>Sync visuals to your music's energy</h2>
      <p style={pStyle}>
        Camera movement and pacing should match a track's actual energy.
        Quicker cuts and more dynamic camera work — crash zooms, whip pans,
        tracking shots — suit high-energy sections; slower, steadier shots
        suit a ballad or a quieter bridge. Naming the right movement
        deliberately, rather than leaving it to chance, is what makes a music
        video actually feel synced to its soundtrack rather than just cut to
        length. Our{" "}
        <Link to="/learn/camera-glossary" style={{ color: "var(--onyx-cyan)" }}>Camera Glossary</Link>{" "}
        covers the full vocabulary.
      </p>
      <svg viewBox="0 0 400 100" role="img" aria-labelledby="music-tempo-title" style={{ width: "100%", maxWidth: 400, margin: "24px auto", display: "block" }}>
        <title id="music-tempo-title">Matching camera cut pace and movement to a music track's tempo and energy</title>
        <text x="10" y="20" fill="var(--onyx-text-faint)" fontSize="9">Slow section</text>
        <rect x="10" y="30" width="170" height="20" rx="4" fill="var(--onyx-text-dim)" />
        <text x="220" y="20" fill="var(--onyx-cyan)" fontSize="9">High-energy section</text>
        {[0, 1, 2, 3, 4].map(i => (
          <rect key={i} x={220 + i * 33} y="30" width="28" height="20" rx="3" fill="var(--onyx-cyan)" />
        ))}
      </svg>

      <h2 style={h2Style} id="worked-example">A worked example: a library track under a promo clip</h2>
      <p style={pStyle}>
        You don't need a finished song to try this part. Onyx's Music Library
        has ready-made tracks you can preview and put under any reel with one
        button, and applying one costs no credits. We used a 15-second
        three-clip reel and a track from the Upbeat genre. (AI Rapper and the
        Fadr tools do use credits, so we didn't run them for this guide.)
      </p>
      <ol style={{ paddingLeft: 22, margin: "16px 0" }}>
        <li style={{ ...pStyle, marginBottom: 14 }}>
          <strong style={{ color: "var(--onyx-text)" }}>Open the Music Library tab</strong>{" "}
          in <Link to="/music" style={{ color: "var(--onyx-cyan)" }}>Music Studio</Link> and
          narrow it with the Mood and Genre chips. Genre → upbeat leaves three
          tracks. Press play on a card to hear it.
          <LearnImage src={`${ASSETS}/music-library-upbeat-filter-v2.jpg`} width={1600} height={740}
            alt="The Music Library tab in Onyx Reelz with the upbeat genre selected, showing three tracks: Upbeat Pop, Dance Floor and Sprint Mode"
            caption="Step 1. Genre set to upbeat: Upbeat Pop, Dance Floor and Sprint Mode." />
        </li>
        <li style={{ ...pStyle, marginBottom: 14 }}>
          <strong style={{ color: "var(--onyx-text)" }}>Press Apply</strong> on the one you want.
          A dialog lists your reels. Pick one (or Create New Project, or Save
          to My Music instead).
          <LearnImage src={`${ASSETS}/music-library-apply-to-reel.jpg`} width={1600} height={1000}
            alt="The Apply to Reel dialog in Onyx Reelz listing a reel, with Create New Project and Save to My Music instead options"
            caption="Step 2. The Apply to Reel dialog." />
        </li>
        <li style={{ ...pStyle, marginBottom: 14 }}>
          <strong style={{ color: "var(--onyx-text)" }}>Open the reel in the editor.</strong>{" "}
          The track now runs along the Music track for the full length of the
          reel — 15.1 seconds here — at 60% volume, with its waveform drawn
          on the timeline. The{" "}
          <Link to="/learn/editor-tools" style={{ color: "var(--onyx-cyan)" }}>editor tools tour</Link>{" "}
          covers trimming and polishing the cut underneath it.
          <LearnImage src={`${ASSETS}/music-track-on-timeline.jpg`} width={1600} height={1000}
            alt="The Onyx Reelz editor timeline with the Upbeat Pop track and its waveform on the Music track under three video clips"
            caption="Step 3. Upbeat Pop on the Music track, spanning the 15.1-second reel." />
        </li>
      </ol>
      <LearnVideo src={`${ASSETS}/music-library-to-reel.mp4`} poster={`${ASSETS}/music-library-to-reel-poster.jpg`}
        width={1120} height={700} maxWidth={760}
        label="Screen recording: choose a track in the Music Library, apply it to a reel, see it on the editor's Music track"
        caption="The whole flow, 27 seconds, muted: filter the library, apply, open the reel." />

      <h2 style={h2Style}>Consistent artist presence</h2>
      <p style={pStyle}>
        If you're featuring yourself or a consistent artist persona across
        your content, use the{" "}
        <Link to="/characters" style={{ color: "var(--onyx-cyan)" }}>Character Library</Link>{" "}
        to keep their appearance steady across every video — the same face,
        the same presence, whether it's a lyric video, a promotional clip, or
        behind-the-scenes content. See our{" "}
        <Link to="/learn/character-consistency" style={{ color: "var(--onyx-cyan)" }}>Character Consistency Guide</Link>{" "}
        for the full walkthrough.
      </p>

      <h2 style={h2Style}>Choosing a model for music content</h2>
      <p style={pStyle}>
        Seedance 2.0's native audio generation is worth knowing about here
        specifically — it's the one Onyx Reelz model that generates audio and
        video together, which can be useful for atmosphere or ambient sound
        layered around your actual track, though your primary music should
        still come from AI Rapper or your own source audio. For visual-only
        content synced to existing music, Kling's balance of quality and
        Character Library support usually fits best.
      </p>

      <h2 style={h2Style}>Getting started</h2>
      <p style={{ ...pStyle, marginBottom: 0 }}>
        Try AI Rapper for an original track, or bring your own song through
        Fadr's stem separation, then build your visuals on{" "}
        <Link to="/create" style={{ color: "var(--onyx-cyan)" }}>Create</Link>{" "}
        — matching camera energy to the music as you go.
      </p>
    </LearnPageLayout>
  );
}
