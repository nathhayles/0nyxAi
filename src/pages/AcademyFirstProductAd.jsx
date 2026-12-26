import { Link } from "react-router-dom";
import LearnPageLayout from "../components/LearnPageLayout";
import AcademyStartLink from "../components/AcademyStartLink";
import { academyLessons } from "../data/academyPagesSeo";

const h2 = { fontSize: 20, fontWeight: 700, color: "var(--onyx-text)", marginTop: 36, marginBottom: 12 };
const p = { color: "var(--onyx-text-dim)", fontSize: 15, marginBottom: 16 };
const link = { color: "var(--onyx-cyan)" };
const box = { padding: 18, borderRadius: 12, border: "1px solid var(--onyx-hairline-strong)", background: "var(--onyx-surface)", fontSize: 14.5, color: "var(--onyx-text-dim)" };

export default function AcademyFirstProductAd() {
  const lesson = academyLessons[0];
  return (
    <LearnPageLayout seo={lesson} hubPath="/academy" hubLabel="Academy">
      <p style={{ ...p, color: "var(--onyx-cyan)", fontWeight: 600 }}>{lesson.difficulty} · {lesson.time} · No credits needed</p>
      <div style={box}>
        <strong style={{ color: "var(--onyx-text)" }}>What you will make:</strong> a short vertical ad for one product, with stock footage,
        your own product photo, an AI voiceover, captions and a link you can send to anyone. The link plays a watermarked preview.
      </div>

      <h2 style={h2}>Before you start</h2>
      <ul style={p}>
        <li>A <Link to="/signup" style={link}>free Onyx Reelz account</Link></li>
        <li>One clear photo of your product, as a JPG or PNG, that you have the right to use</li>
        <li>One true thing about the product that a buyer cares about</li>
      </ul>

      <h2 style={h2}>1. Write a four-part script</h2>
      <p style={p}>
        A short ad needs a hook, the product, one piece of proof and one action. Write each part as one sentence of 13–20 words so it becomes its own scene,
        and start it with something a camera can show, because the first words guide the stock footage search.
      </p>
      <div style={box}>
        <em>An invented example:</em>
        <p>Messy desk after a long day, and your head is still buzzing at bedtime, and you want it to stop.</p>
        <p>Harbour Candle is a small soy candle that gives your evening a clear, calm starting point.</p>
        <p>Hand poured in small batches, with a cotton wick and a scent of cedar and orange.</p>
        <p style={{ marginBottom: 0 }}>Order yours from our online shop today, then tap the link below and light one tonight.</p>
      </div>
      <p style={{ ...p, marginTop: 12 }}>
        <a href="/academy/first-product-ad-script.txt" download style={link}>Download the script template</a>
      </p>

      <h2 style={h2}>2. Turn the script into scenes</h2>
      <ol style={p}>
        <li>Open <Link to="/create" style={link}>Create Reel</Link> and paste your script.</li>
        <li>Choose <strong>Use my exact words</strong>.</li>
        <li>Leave the generation mode on <strong>Standard Storyboard</strong> and set the shape to 9:16.</li>
        <li>Press <strong>Generate Reel</strong>. Onyx adds stock footage to each scene and opens the editor.</li>
      </ol>

      <h2 style={h2}>3. Put your product in the ad</h2>
      <ol style={p}>
        <li>Press <strong>Upload</strong> at the top of the editor and choose your product photo.</li>
        <li>Select the second scene, where you name the product.</li>
        <li>Under <strong>Create</strong>, open <strong>Library</strong>, then <strong>Images</strong>, and click your photo.</li>
        <li>Do the same for the last scene, so the product is the final thing people see.</li>
      </ol>

      <h2 style={h2}>4. Add the voice</h2>
      <p style={p}>
        Under <strong>Sound</strong>, open <strong>Voice Over</strong>, pick a voice from the Standard list and press <strong>Apply to all</strong>.
        Standard voices use your included voiceover minutes, not credits. Premium voices cost credits, and the panel shows the price before you apply one.
      </p>

      <h2 style={h2}>5. Check it, then share it</h2>
      <ol style={p}>
        <li>Play it once with the sound off. The captions should make sense on their own.</li>
        <li>Play it again with sound. Fix any scene where the footage does not match the words.</li>
        <li>Press <strong>Save</strong>.</li>
        <li>Open <strong>Share</strong> and choose <strong>Copy share link</strong>. The preview can take a minute to prepare.</li>
      </ol>
      <p style={p}>
        Sharing is free. <strong>Export</strong>, which downloads a video without the watermark, costs 1 credit per started minute.
      </p>

      <h2 style={h2}>Your exercise</h2>
      <p style={p}>
        Make a second version that changes only the first sentence. Send both links to someone who might buy the product and ask which one
        they would keep watching.
      </p>

      <div style={{ ...box, marginTop: 32 }}>
        <strong style={{ color: "var(--onyx-text)", display: "block", marginBottom: 8 }}>Ready to make yours?</strong>
        <AcademyStartLink style={link}>Start creating with Onyx &rarr;</AcademyStartLink>
        <span style={{ display: "block", marginTop: 12 }}>
          Next, read <Link to="/learn/marketing-branding" style={link}>marketing and branding videos</Link> or the{" "}
          <Link to="/learn/editor-tools" style={link}>editor tools guide</Link>.
        </span>
      </div>
    </LearnPageLayout>
  );
}
