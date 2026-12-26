import { Link } from "react-router-dom";
import LearnPageLayout from "../components/LearnPageLayout";
import AcademyStartLink from "../components/AcademyStartLink";
import { academyHub, academyLessons } from "../data/academyPagesSeo";
import { learnPages } from "../data/learnPagesSeo";

const h2 = { fontSize: 20, fontWeight: 700, color: "var(--onyx-text)", marginTop: 40, marginBottom: 12, scrollMarginTop: 80 };
const card = { display: "block", padding: 18, borderRadius: 12, border: "1px solid var(--onyx-hairline-strong)", background: "var(--onyx-surface)", textDecoration: "none" };
const cardTitle = { display: "block", fontSize: 16, fontWeight: 600, color: "var(--onyx-text)", lineHeight: 1.4 };
const cardText = { display: "block", fontSize: 13.5, color: "var(--onyx-text-dim)", marginTop: 6, lineHeight: 1.6 };
const grid = { display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" };
const button = { display: "inline-block", padding: "10px 18px", borderRadius: 8, fontWeight: 700, fontSize: 14, textDecoration: "none" };

// Existing /learn guides, listed inside Academy categories at their current addresses.
const categories = [
  { id: "advertising", title: "Advertising and marketing", paths: ["/learn/marketing-branding", "/learn/influencer-content"] },
  { id: "filmmaking", title: "AI filmmaking", paths: ["/learn/camera-glossary", "/learn/character-consistency", "/learn/kling-prompting", "/learn/seedance-prompting", "/learn/veo-prompting", "/learn/music-video"] },
  { id: "editing", title: "Editing and tools", paths: ["/learn/editor-tools", "/learn/magic-resize", "/learn/choosing-a-model", "/learn/model-comparison"] },
];

function Card({ page, meta }) {
  return (
    <Link to={page.path} style={card}>
      <span style={cardTitle}>{page.title}</span>
      {meta && <span style={{ ...cardText, color: "var(--onyx-cyan)" }}>{meta}</span>}
      <span style={cardText}>{page.description}</span>
    </Link>
  );
}

export default function Academy() {
  return (
    <LearnPageLayout seo={{ ...academyHub, schemaType: "CollectionPage" }} hubPath="/academy" hubLabel="Academy">
      <p style={{ color: "var(--onyx-text-dim)", fontSize: 16 }}>
        Learn to create better videos. Learn the techniques, then use Onyx Reelz to produce them.
        The lessons are free. AI video generation and watermark-free downloads use credits.
      </p>
      <p style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <a href="#lessons" style={{ ...button, background: "#4dd0ff", color: "#06121b" }}>Explore Free Lessons</a>
        <AcademyStartLink style={{ ...button, border: "1px solid var(--onyx-hairline-strong)", color: "var(--onyx-text)" }}>Start Creating with Onyx</AcademyStartLink>
      </p>

      <h2 id="lessons" style={h2}>Start here</h2>
      <div style={grid}>
        {academyLessons.map((l) => <Card key={l.path} page={l} meta={`${l.difficulty} · ${l.time} · Free`} />)}
      </div>

      {categories.map((c) => (
        <section key={c.id}>
          <h2 id={c.id} style={h2}>{c.title}</h2>
          <div style={grid}>
            {c.paths.map((path) => learnPages.find((p) => p.path === path)).filter(Boolean).map((p) => <Card key={p.path} page={p} />)}
          </div>
        </section>
      ))}
    </LearnPageLayout>
  );
}
