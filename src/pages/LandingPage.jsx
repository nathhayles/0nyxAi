import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import SEO from "../components/SEO";
import { staticPages } from "../data/staticPagesSeo";
import { homeDefinition, homeFaq } from "../data/homeFaq";
import { homeGuides } from "../data/homeGuides";
import { LANDING_IDEA_KEY } from "../data/landingIdea";
import "../style.css";
import "../styles/landing.css";
import { useMediaUrl } from "../hooks/useMediaUrl";

const R2_POSTER_BASE = "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/content-pipeline/landing-showcase";

const showcaseClips = [
  {
    label: "1. Describe your idea",
    videoUrl: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/kling_b95ee040-92a9-4298-bf50-f42538e7fb09.mp4",
    posterUrl: `${R2_POSTER_BASE}/clip1-poster.jpg`,
    prompt: "Close-up of the laptop screen showing Onyx's interface, with ideas being typed and instantly transformed into visual elements.",
  },
  {
    label: "2. Generate the storyboard",
    videoUrl: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/kling_5c6a89a7-f60c-4272-98f1-2c57643b4e4a_1.mp4",
    posterUrl: `${R2_POSTER_BASE}/clip2-poster.jpg`,
    prompt: "Split screen showing a script being written on one side and the corresponding video visuals forming on the other.",
  },
  {
    label: "3. Add voice and music",
    videoUrl: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/kling_5c6a89a7-f60c-4272-98f1-2c57643b4e4a_2.mp4",
    posterUrl: `${R2_POSTER_BASE}/clip3-poster.jpg`,
    prompt: "A visual of a soundwave forming as a voiceover is generated, followed by a logo animation appearing on screen.",
  },
  {
    label: "4. Export and post",
    videoUrl: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/kling_5c6a89a7-f60c-4272-98f1-2c57643b4e4a_3.mp4",
    posterUrl: `${R2_POSTER_BASE}/clip4-poster.jpg`,
    prompt: "A smartphone screen showing the final video being uploaded to a social media platform with a single tap.",
  },
];

const features = [
  "AI-generated video scenes",
  "Talking AI avatar presenters",
  "Product and service showcases",
  "Before-and-after content",
  "Educational and explainer reels",
  "Promotional and offer announcements",
  "Brand awareness content",
  "Multi-platform campaign reels",
];

const problems = [
  "Hours lost fighting clunky editing software",
  "Stock footage that looks generic and lifeless",
  "Hiring a videographer for every single post",
  "AI tools that only do one thing, so you juggle five apps",
  "Voiceovers and avatars that cost a fortune elsewhere",
  "No way to keep your brand consistent across reels",
  "Posting inconsistently because content takes too long",
  "Watching competitors stay visible while you fall behind",
];

const industries = [
  "Small businesses", "Real estate agents", "Recruiters", "Marketing teams",
  "Influencers", "Content creators", "Filmmakers", "Affiliate marketers",
  "Coaches & consultants", "Agencies",
];

const benefits = [
  { title: "Look professional, instantly", desc: "AI-generated visuals, avatars, and voiceover give every reel a polished, on-brand finish — no filming required." },
  { title: "Save hours every week", desc: "What used to take a videographer or editor days now takes you minutes, inside one editor." },
  { title: "Stay consistent", desc: "Unlimited projects and saved brand presets mean every reel looks like it belongs to you." },
  { title: "Scale your content", desc: "Make as many reels as you like — perfect for agencies, creators, and growing brands managing multiple accounts." },
  { title: "No camera, no crew", desc: "AI avatars and voiceovers mean you never have to appear on screen if you don't want to." },
  { title: "Affordable for every stage", desc: "Free to use, with no card needed. You only pay for the AI you use, with credit packs from $5 that never expire." },
];

const steps = [
  { n: "1", title: "Describe your idea", desc: "Type a short brief, script, or story idea — Onyx Reelz turns it into a full scene-by-scene storyboard." },
  { n: "2", title: "Generate your scenes", desc: "Pick AI-generated video, stock footage, your own uploads, or an AI avatar presenter for each scene." },
  { n: "3", title: "Add voice, music, and captions", desc: "Layer in AI voiceover, music, and on-brand animated captions — all inside the same editor." },
  { n: "4", title: "Export and post", desc: "Download your finished reel in any format, or auto-publish straight to YouTube and LinkedIn (more platforms coming soon)." },
];

// The clips are matched to the four steps by position.
const stepClips = steps.map((step, i) => ({ ...step, ...showcaseClips[i] }));

// Opal, the Onyx mascot. Keep every picture of her on this page pointing here.
const OPAL_HERO = "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/uploads/d7c733c8-31dd-49b2-bffa-655b7d13ce11/image/8cecdad2dd84ff84e817e8eaf49b3d28__opal-hero.jpg";
const OPAL_PRESENTER = "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/uploads/d7c733c8-31dd-49b2-bffa-655b7d13ce11/image/18cc37a26e1c0cb4178806f4c428ba9b__opal-presenter.jpg";
const OPAL_PORTRAIT = "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/uploads/d7c733c8-31dd-49b2-bffa-655b7d13ce11/image/0334f99b3be2df2aca1dfcbbf9c083eb__opal-portrait.jpg";

const takeFurther = [
  { title: "Voiceover", line: "Give every scene a voice.", img: "walk.jpg", pos: "50% 25%" },
  { title: "Captions", line: "Words that land on the beat of the voice.", img: "designer.jpg", pos: "50% 45%" },
  { title: "B-roll", line: "Cut away and keep them watching.", img: "city.jpg", pos: "50% 45%" },
  { title: "Music", line: "Score it from a sentence.", img: OPAL_PORTRAIT, pos: "50% 20%" },
  { title: "Brand", line: "Your logo and colours, every time.", img: OPAL_PRESENTER, pos: "50% 20%" },
  { title: "Publish", line: "Out to your socials from one place.", img: "puppy.jpg", pos: "50% 30%" },
];

const filters = [
  ["all", "All"], ["story", "Faceless story"], ["url", "URL to Video"], ["audio", "Audio to Video"], ["presenter", "Presenter"],
];

const makes = [
  { cat: "presenter", tag: "Presenter", title: "Put a presenter on screen", img: OPAL_PRESENTER, pos: "50% 20%" },
  { cat: "story", tag: "Faceless story", title: "Tell a story in scenes", img: "puppy.jpg", pos: "50% 30%" },
  { cat: "url", tag: "URL to Video", title: "Turn a web page into a reel", img: "city.jpg", pos: "50% 40%" },
  { cat: "audio", tag: "Audio to Video", title: "Build a video around your audio", img: "walk.jpg", pos: "50% 25%" },
  { cat: "url", tag: "URL to Video", title: "Turn an article into a short", img: "designer.jpg", pos: "50% 45%" },
  { cat: "presenter", tag: "Presenter", title: "Speak straight to camera", img: OPAL_PORTRAIT, pos: "50% 15%" },
];

const marquee = ["Text to video", "Voiceover", "Captions", "Music", "B-roll", "Brand", "Publish"];

// Archived plan tiers (Student/Starter/Creator/Pro/Agency subscriptions)
// were retired in Stripe when pricing moved to a single free tier +
// one-time credit packs + add-ons -- see PricingPage.jsx, the real,
// currently-maintained source of pricing content. This landing-page
// section had its own separate hardcoded copy of the old tiers that was
// never updated in that move (the "keep in sync" comment that used to be
// here was never enough on its own); it's collapsed to a plain summary
// that just routes to PricingPage.jsx instead of duplicating its content.

function LogoMark({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 1l11 11-11 11L1 12zM12 7l-5 5 5 5 5-5z" fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}

export default function LandingPage({ session }) {
  const navigate = useNavigate();
  const media = useMediaUrl(); // r2.dev is blocked on some networks: the same files from our own domain when that works here
  const authed = !!session;
  const rootRef = useRef(null);
  const [theme, setTheme] = useState(() => (typeof document !== "undefined" && document.documentElement.getAttribute("data-theme")) || "onyx");
  const [idea, setIdea] = useState("");
  const [filter, setFilter] = useState("all");
  const [step, setStep] = useState(0);
  const [stageInView, setStageInView] = useState(false);
  const [paused, setPaused] = useState(() => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const videoRefs = useRef([]);

  function toggleTheme() {
    const next = theme === "opal" ? "onyx" : "opal";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("onyx-theme", next);
    setTheme(next);
  }

  function makeReel(e) {
    e.preventDefault();
    const text = idea.trim();
    if (text) sessionStorage.setItem(LANDING_IDEA_KEY, text);
    navigate(authed ? "/create" : "/signup");
  }

  // Reveal the feature rows, follow the active step, and note when the
  // video stage is on screen so clips only play while they can be seen.
  useEffect(() => {
    const root = rootRef.current;
    root.classList.add("lp-js");
    const reveal = new IntersectionObserver(
      es => es.forEach(e => e.target.classList.toggle("on", e.isIntersecting)), { threshold: 0.2 });
    root.querySelectorAll("[data-reveal]").forEach(el => reveal.observe(el));
    const follow = new IntersectionObserver(
      es => es.forEach(e => { if (e.isIntersecting) setStep(Number(e.target.dataset.step)); }),
      { rootMargin: "-55% 0px -35% 0px" });
    root.querySelectorAll("[data-step]").forEach(el => follow.observe(el));
    const stage = new IntersectionObserver(es => es.forEach(e => setStageInView(e.isIntersecting)), { threshold: 0.3 });
    stage.observe(root.querySelector(".lp-stage"));
    return () => { reveal.disconnect(); follow.disconnect(); stage.disconnect(); };
  }, []);

  useEffect(() => {
    videoRefs.current.forEach((v, i) => {
      if (!v) return;
      if (i === step && stageInView && !paused) v.play()?.catch(() => {});
      else v.pause();
    });
  }, [step, stageInView, paused]);

  return (
    <div ref={rootRef} className={paused ? "lp lp-paused" : "lp"}>
      <SEO {...staticPages.find(p => p.path === "/")} />

      <header className="lp-header">
        <span className="lp-logo"><LogoMark />ONYX</span>
        <nav className="lp-nav">
          <a href="#features">Features</a>
          <a href="/pricing">Pricing</a>
          <a href="/learn">Learn</a>
        </nav>
        <div className="lp-header-actions">
          <button type="button" className="lp-btn lp-btn-quiet" onClick={toggleTheme}
            aria-label={theme === "opal" ? "Switch to dark theme" : "Switch to light theme"}>
            {theme === "opal" ? "Onyx" : "Opal"}
          </button>
          {authed ? (
            <button type="button" className="lp-btn lp-btn-quiet" onClick={() => navigate("/dashboard")}>Go to Dashboard</button>
          ) : (
            <>
              <a className="lp-login" href="/login">Login</a>
              <button type="button" className="lp-btn lp-btn-quiet" onClick={() => navigate("/signup")}>Get started</button>
            </>
          )}
        </div>
      </header>

      <section className="lp-hero">
        <img className="lp-hero-img" src={media(OPAL_HERO)} alt="Opal, the Onyx presenter, surrounded by ribbons of pastel light" fetchPriority="high" />
        <div className="lp-hero-scrim" />
        <div className="lp-aura" aria-hidden="true"><i /><i /></div>
        <div className="lp-hero-text">
          <div className="lp-pill">Thousands of voices in many languages and accents</div>
          <h1>
            <span className="lp-rise">Stop the</span>
            <span className="lp-rise lp-rise-late lp-accent">scroll.</span>
            <span className="lp-sr-only"> Onyx Reelz, the AI video editor that turns any idea into a reel.</span>
          </h1>
          <p>Start with one sentence. Scenes, voiceover, captions and music, made and edited in one studio.</p>
          <form className="lp-idea" onSubmit={makeReel}>
            <input aria-label="Describe your reel" placeholder="A sunrise ad for my coffee shop..." value={idea} maxLength={2000}
              onChange={e => setIdea(e.target.value)} />
            <button type="submit" className="lp-btn lp-btn-main">Make my reel</button>
          </form>
          <p className="lp-trust">No card. No trial. No plan to pick.</p>
          <a className="lp-more" href="#examples">or see what you can make →</a>
        </div>
      </section>

      <div className="lp-marquee" aria-hidden="true">
        <div className="lp-run">
          {[0, 1, 2, 3].map(n => marquee.map(word => (
            <span key={`${n}-${word}`}>{word}<b>◆</b></span>
          )))}
        </div>
      </div>

      <section id="examples" className="lp-section">
        <h2 className="lp-title">What you can make</h2>
        <div className="lp-chips" role="group" aria-label="Filter by type">
          {filters.map(([key, name]) => (
            <button key={key} type="button" className="lp-chip" aria-pressed={filter === key} onClick={() => setFilter(key)}>{name}</button>
          ))}
        </div>
        <div className="lp-gallery">
          {makes.filter(m => filter === "all" || m.cat === filter).map(m => (
            <article key={m.title} className="lp-card-media">
              <img src={m.img.startsWith("https://") ? media(m.img) : `/landing/${m.img}`} style={{ objectPosition: m.pos }} alt="" loading="lazy" />
              <div>
                <h3>{m.title}</h3>
                <span>{m.tag}</span>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="lp-section">
        <h2 className="lp-title">Your first reel,<br />start to finish</h2>
        <p className="lp-lede">Real reels generated inside Onyx Reelz, with the exact prompt behind each clip.</p>
        <div className="lp-story">
          <div className="lp-stage">
            {stepClips.map((c, i) => (
              <video key={c.n} ref={el => { videoRefs.current[i] = el; }} src={media(c.videoUrl)} poster={media(c.posterUrl)}
                className={i === step ? "now" : ""} muted loop playsInline preload="metadata" controls={paused && i === step} />
            ))}
          </div>
          <ol className="lp-steps">
            {stepClips.map((c, i) => (
              <li key={c.n} data-step={i} className={i === step ? "now" : ""}>
                <span className="lp-num">0{c.n}</span>
                <h3>{c.title}</h3>
                <p>{c.desc}</p>
                <p className="lp-prompt"><b>Actual prompt used</b>"{c.prompt}"</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="features" className="lp-section lp-band">
        <h2 className="lp-title">Then take it further</h2>
        {takeFurther.map(f => (
          <article key={f.title} className="lp-row" data-reveal>
            <div className="lp-row-media"><img src={f.img.startsWith("https://") ? media(f.img) : `/landing/${f.img}`} style={{ objectPosition: f.pos }} alt="" loading="lazy" /></div>
            <div className="lp-row-text">
              <h3 className="lp-title">{f.title}</h3>
              <p>{f.line}</p>
            </div>
          </article>
        ))}
      </section>

      {/* PROBLEM */}
      <section id="guides" className="lp-section" aria-labelledby="lp-guides-title">
        <h2 className="lp-title" id="lp-guides-title">Guides</h2>
        <p className="lp-lede">Short, practical guides to making reels in Onyx Reelz.</p>
        <div className="lp-guides">
          {homeGuides.map(g => (
            <article key={g.path} className="lp-guide">
              <span className="lp-guide-tag">{g.tag}</span>
              <h3><Link to={g.path}>{g.title}</Link></h3>
              <p>{g.description}</p>
            </article>
          ))}
        </div>
        <p className="lp-guides-all"><Link to="/learn">Browse every guide</Link></p>
      </section>

      <section className="landing-section landing-problem">
        <div className="landing-container landing-split">
          <div className="landing-split-text">
            <h2>You know you need video content. The tools just aren't built for you.</h2>
            <p className="landing-section-sub">You already know you should be posting more video content. But between running your business, serving customers, managing staff, and keeping everything moving, content creation becomes another job you don't have time for.</p>
            <ul className="landing-problem-list">
              {problems.map(p => <li key={p}><span className="landing-check landing-check-x">✕</span>{p}</li>)}
            </ul>
            <p className="landing-section-callout">That is where Onyx Reelz comes in.</p>
          </div>
          <img
            className="landing-split-img"
            src={media("https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/landing/problem-section-illustration.png")}
            alt="A creator overwhelmed juggling multiple disconnected apps and browser tabs to make one video"
            loading="lazy"
          />
        </div>
      </section>

      {/* SOLUTION */}
      <section className="landing-section landing-solution">
        <div className="landing-container landing-split landing-split-reverse">
          <img
            className="landing-split-img"
            src={media("https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/landing/solution-section-illustration.png")}
            alt="A creator confidently using one unified Onyx Reelz editor with timeline and AI scenes"
            loading="lazy"
          />
          <div className="landing-split-text">
            <h2>One editor. Every AI tool you need. Built for speed.</h2>
            <p className="landing-section-sub">Onyx Reelz combines AI video generation, lifelike avatars, professional voiceover, music, and branded captions into a single self-serve editor — so you create the reel yourself, in minutes, exactly the way you want it.</p>
            <div className="landing-solution-points">
              {["Generate AI video scenes from a text prompt", "Add a talking AI avatar presenter — no camera needed", "Choose from premium AI voiceovers or clone your own voice", "Drop in AI-generated music scored to your reel", "Auto-caption with branded styles, fonts, and colours", "Export in any aspect ratio — 9:16, 1:1, 16:9", "Stay on-brand with saved brand presets across every reel"].map(p => (
                <div key={p} className="landing-solution-point"><span className="landing-check">✓</span><span>{p}</span></div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* BENEFITS */}
      <section className="landing-section landing-dark-section">
        <div className="landing-container">
          <h2>Why creators and businesses use Onyx Reelz</h2>
          <div className="landing-grid-3">
            {benefits.map(b => (
              <div key={b.title} className="landing-card">
                <h3>{b.title}</h3>
                <p>{b.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* TRUTH SECTION */}
      <section className="landing-section landing-truth">
        <div className="landing-container landing-container-narrow">
          <h2>An inactive social page costs you more than you think.</h2>
          <p>When a potential customer checks your Instagram, Facebook, or TikTok and sees old posts, weak visuals, or no video content, it creates doubt. They may not say it out loud, but they are asking:</p>
          <div className="landing-doubts">
            {["Are they still active?", "Is this a serious brand?", "Should I look elsewhere?"].map(q => (
              <div key={q} className="landing-doubt">"{q}"</div>
            ))}
          </div>
          <p className="landing-truth-close">Consistent, professional-looking video content builds trust before anyone even talks to you. <strong>Onyx Reelz makes that achievable without a production team.</strong></p>
        </div>
      </section>

      {/* PRICING */}
      <section className="landing-section" id="pricing">
        <div className="landing-container">
          <h2>Onyx is free</h2>
          <p className="landing-section-sub">No card. No trial. No plan to pick. Free stock content always included — credits are only spent on AI generation and clean (watermark-free) downloads.</p>
          <button className="landing-btn-primary landing-btn-lg" onClick={() => navigate("/pricing")}>See Full Pricing & Features →</button>
        </div>
      </section>

      {/* INDUSTRIES */}
      <section className="landing-section landing-dark-section">
        <div className="landing-container">
          <h2>Built for the people creating content every day</h2>
          <p className="landing-section-sub">Onyx Reelz is ideal for:</p>
          <div className="landing-industries">
            {industries.map(i => <span key={i} className="landing-industry-tag">{i}</span>)}
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section className="landing-section">
        <div className="landing-container">
          <h2>What your reels can include</h2>
          <div className="landing-features-grid">
            {features.map(f => <div key={f} className="landing-feature-item"><span className="landing-check">✓</span>{f}</div>)}
          </div>
        </div>
      </section>

      {/* OBJECTION */}
      <section className="landing-section landing-objection">
        <div className="landing-container landing-container-narrow">
          <h2>"I don't have any footage or a script."</h2>
          <p>That's fine — describe your idea in a sentence and Onyx Reelz generates the full storyboard, scenes, voiceover, and captions for you to edit and refine.</p>
          <div className="landing-solution-points">
            {["No camera needed", "No editing experience needed", "No production team needed", "Just an idea and a few minutes"].map(p => (
              <div key={p} className="landing-solution-point"><span className="landing-check">✓</span><span>{p}</span></div>
            ))}
          </div>
        </div>
      </section>

      {/* WHAT IS / FAQ -- plain-text answers, same data as the FAQPage JSON-LD */}
      <section className="landing-section" id="faq">
        <div className="landing-container landing-container-narrow">
          <h2>What is Onyx Reelz?</h2>
          <p className="landing-section-sub">{homeDefinition}</p>
          <h2>Frequently asked questions</h2>
          {homeFaq.slice(1).map(item => (
            <div key={item.q}>
              <h3>{item.q}</h3>
              <p>{item.a}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="lp-final">
        <div className="lp-final-img"><img src={media(OPAL_PORTRAIT)} alt="" loading="lazy" /></div>
        <div className="lp-final-text">
          <h2 className="lp-title">Your turn<br />to direct.</h2>
          <p>The studio is free to open.</p>
          <button type="button" className="lp-btn lp-btn-main" onClick={() => navigate(authed ? "/create" : "/signup")}>Get started free</button>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="landing-footer">
        <div className="landing-footer-top">
          <div className="landing-footer-brand">
            <span className="landing-logo">
              <svg width={20} height={20} viewBox="0 0 24 24" className="landing-logo-mark">
                <defs>
                  <linearGradient id="lpFooterMark" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#9eecff" />
                    <stop offset="55%" stopColor="#4dd0ff" />
                    <stop offset="100%" stopColor="#1d7da8" />
                  </linearGradient>
                </defs>
                <path d="M12 2L22 12L12 22L2 12Z" fill="url(#lpFooterMark)" />
                <path d="M12 2L22 12L12 22L2 12Z" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.5" />
                <path d="M12 7L17 12L12 17L7 12Z" fill="rgba(8,12,20,0.5)" />
              </svg>
              ONYX
            </span>
            <p className="landing-footer-tagline">The AI content studio for creators, filmmakers, and brands.</p>
          </div>

          <div className="landing-footer-social">
            <a href="https://www.tiktok.com/@onyxreelz" target="_blank" rel="noopener noreferrer" aria-label="Onyx Reelz on TikTok" className="landing-social-icon">
              <svg width={20} height={20} viewBox="0 0 24 24" fill="currentColor"><path d="M12.53.02C13.84 0 15.14.01 16.44 0c.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>
            </a>
            <a href="https://www.youtube.com/@OnyxReelz" target="_blank" rel="noopener noreferrer" aria-label="Onyx Reelz on YouTube" className="landing-social-icon">
              <svg width={20} height={20} viewBox="0 0 24 24" fill="currentColor"><path d="M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.51 3.5 12 3.5 12 3.5s-7.51 0-9.38.55A3.02 3.02 0 0 0 .5 6.19 31.6 31.6 0 0 0 0 12a31.6 31.6 0 0 0 .5 5.81 3.02 3.02 0 0 0 2.12 2.14C4.49 20.5 12 20.5 12 20.5s7.51 0 9.38-.55a3.02 3.02 0 0 0 2.12-2.14A31.6 31.6 0 0 0 24 12a31.6 31.6 0 0 0-.5-5.81ZM9.6 15.6V8.4l6.27 3.6-6.27 3.6Z"/></svg>
            </a>
            <a href="https://www.instagram.com/onyxreelz/" target="_blank" rel="noopener noreferrer" aria-label="Onyx Reelz on Instagram" className="landing-social-icon">
              <svg width={20} height={20} viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.16c3.2 0 3.58.01 4.85.07 3.25.15 4.77 1.69 4.92 4.92.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.15 3.23-1.66 4.77-4.92 4.92-1.27.06-1.64.07-4.85.07s-3.58-.01-4.85-.07c-3.26-.15-4.77-1.7-4.92-4.92-.06-1.27-.07-1.65-.07-4.85s.01-3.58.07-4.85C2.38 3.92 3.9 2.38 7.15 2.23 8.42 2.17 8.8 2.16 12 2.16Zm0 2c-3.15 0-3.5.01-4.73.07-2.16.1-3.35 1.28-3.45 3.45C3.76 8.7 3.76 9.05 3.76 12s0 3.3.06 4.32c.1 2.17 1.29 3.35 3.45 3.45 1.23.06 1.58.07 4.73.07s3.5-.01 4.73-.07c2.16-.1 3.35-1.28 3.45-3.45.06-1.02.06-1.37.06-4.32s0-3.3-.06-4.32c-.1-2.17-1.29-3.35-3.45-3.45C15.5 4.17 15.15 4.16 12 4.16Zm0 3.4a4.44 4.44 0 1 1 0 8.88 4.44 4.44 0 0 1 0-8.88Zm0 2a2.44 2.44 0 1 0 0 4.88 2.44 2.44 0 0 0 0-4.88Zm4.65-2.65a1.04 1.04 0 1 1 0 2.08 1.04 1.04 0 0 1 0-2.08Z"/></svg>
            </a>
            <a href="https://www.facebook.com/profile.php?id=61590002537395" target="_blank" rel="noopener noreferrer" aria-label="Onyx Reelz on Facebook" className="landing-social-icon">
              <svg width={20} height={20} viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 21.5v-8.05h2.7l.4-3.14h-3.1V8.3c0-.91.25-1.53 1.56-1.53h1.66V3.96C15.94 3.9 15.02 3.83 13.94 3.83c-2.24 0-3.78 1.37-3.78 3.87v2.6H7.45v3.15h2.71v8.05h3.34Z"/></svg>
            </a>
          </div>
        </div>

        <div className="landing-footer-bottom">
          <div className="landing-footer-legal-links">
            <a href="/privacy">Privacy Policy</a>
            <a href="/terms">Terms of Service</a>
          </div>
          <span>© {new Date().getFullYear()} Onyx Reelz. All rights reserved.</span>
          <span className="landing-footer-legal-text">ONYX REELZ LTD is a company registered in England & Wales. Company number: 17288776. Registered office: 128 City Road, London, EC1V 2NX, United Kingdom.</span>
        </div>
      </footer>

      <button type="button" className="lp-btn lp-pause" onClick={() => setPaused(p => !p)}>{paused ? "Play motion" : "Pause motion"}</button>
    </div>
  );
}
