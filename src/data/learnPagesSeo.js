// Single source of truth for every Learn page's SEO metadata — imported by
// each page component (for the live SPA) AND by scripts/prerender-seo.js
// (for the build-time static <head> prerender). Keeping one copy avoids the
// exact metadata-drift problem that caused Facebook/Twitter/etc. crawlers to
// see stale, generic tags instead of each page's real title/image/alt-text:
// those crawlers don't execute JS, so they only ever see whatever is baked
// into the static HTML at build time, not what SEO.jsx sets at runtime.

export const learnHub = {
  title: "Learn",
  description: "Guides and tips for getting the most out of Onyx Reelz — prompting techniques, video generation models, and more.",
  path: "/learn",
  ogType: "website",
  schemaType: "CollectionPage",
};

// Drafts: routed, so they can be opened by their address, but kept out of the Learn hub, the sitemap and the prerender
// (none of those read this list) and marked noindex. To publish one, move it into learnPages below.
export const draftLearnPages = [
  {
    title: "Stick Man Reels: From a Topic to a Narrated Explainer",
    description: "How to make a narrated stick man explainer in Onyx Reelz: write or paste a script, check the facts, choose a voice and render.",
    path: "/learn/stick-man-reels",
    noindex: true,
  },
  {
    title: "Templates: Promos, Hook Cards and End Cards",
    description: "How to use Onyx Reelz Templates for a product promo, a 2.5 second hook card or end card, and stick man reels.",
    path: "/learn/templates",
    noindex: true,
  },
];

export const learnPages = [
  {
    title: "Kling Prompting Guide",
    description: "How to write prompts that get the most out of Kling video generation on Onyx Reelz.",
    path: "/learn/kling-prompting",
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-hero-images/kling-ai-video-prompting-guide-illustration.png",
    imageAlt: "Kling AI video prompting guide illustration — cyan film camera with a glowing cyan light beam and amber sparkle accents, Onyx Reelz",
  },
  {
    title: "Camera Movement & Shot Composition Glossary",
    description: "A plain-English glossary of camera movements and shot compositions you can use in your Onyx Reelz video prompts.",
    path: "/learn/camera-glossary",
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-hero-images/camera-movement-shot-composition-glossary-illustration.png",
    imageAlt: "Camera movement and shot composition glossary illustration — camera with amber motion arrows on a violet dolly track, Onyx Reelz",
  },
  {
    title: "Character Consistency Guide",
    description: "How to keep an AI-generated character looking the same across every scene, using Onyx Reelz's Character Library.",
    path: "/learn/character-consistency",
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-hero-images/character-consistency-ai-video-guide-illustration.png",
    imageAlt: "Character consistency guide illustration — three identical cyan character faces in violet film frames linked by an amber chain and checkmark, Onyx Reelz",
  },
  {
    title: "Creating Kids & Animated Content",
    description: "How to create bright, family-friendly animated video content with Onyx Reelz.",
    path: "/learn/childrens-content",
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-hero-images/kids-animated-content-ai-video-illustration.png",
    imageAlt: "Kids and animated content guide illustration — smiling cyan star character next to amber and violet building blocks with a cyan play button, Onyx Reelz",
  },
  {
    title: "Onyx Editor Tools: A Complete Tour",
    description: "A tool-by-tool guide to the Onyx Reelz editor — Split, Trim, Text, B-Roll, Transitions, Voiceover, and more, with real screen recordings of each one.",
    path: "/learn/editor-tools",
    lastmod: "2026-12-24", // worked examples and real screenshots added; shown as <lastmod> in the sitemap
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-hero-images/onyx-editor-tools-complete-tour-illustration.png",
    imageAlt: "Onyx Editor Tools guide illustration — circular toolbar with Split, Trim, Text, and Voiceover icons around a colorful video timeline",
  },
  {
    title: "Choosing the Right AI Video Model",
    description: "A guide to Onyx Reelz's AI video models — Wan, Kling, Veo, and Seedance — and when to use each one.",
    path: "/learn/choosing-a-model",
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-hero-images/choosing-ai-video-model-guide-illustration.png",
    imageAlt: "Choosing an AI video model guide illustration — cyan signpost splitting into an amber path and a violet path, Onyx Reelz",
  },
  {
    title: "Historical & Cinematic Storytelling",
    description: "How to create dramatic, film-quality historical and narrative content with Onyx Reelz.",
    path: "/learn/historical-cinematic",
    lastmod: "2026-12-24", // worked examples and real screenshots added; shown as <lastmod> in the sitemap
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-hero-images/historical-cinematic-storytelling-illustration.png",
    imageAlt: "Historical and cinematic storytelling illustration — large cyan film camera center stage with violet curtains and a narrow amber spotlight beam, Onyx Reelz",
  },
  {
    title: "AI Video for Influencers & Content Creators",
    description: "How creators use Onyx Reelz to build a consistent on-screen presence and publish faster.",
    path: "/learn/influencer-content",
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-hero-images/ai-video-influencers-content-creators-illustration.png",
    imageAlt: "AI video for influencers and content creators illustration — cyan smartphone on a violet tripod with an amber ring light and like icon, Onyx Reelz",
  },
  {
    title: "AI Video for Marketing & Brand Content",
    description: "How to create branded, on-message video content for your business with Onyx Reelz.",
    path: "/learn/marketing-branding",
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-hero-images/ai-video-marketing-branding-illustration.png",
    imageAlt: "AI video for marketing and brand content illustration — cyan megaphone with amber sound waves, a price tag, and a shopping bag, Onyx Reelz",
  },
  {
    title: "AI Video for Musicians & Music Promotion",
    description: "How musicians use Onyx Reelz to create music videos, lyric videos, and promotional content.",
    path: "/learn/music-promotion",
    lastmod: "2026-12-24", // worked examples and real screenshots added; shown as <lastmod> in the sitemap
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-hero-images/ai-video-musicians-music-promotion-illustration.png",
    imageAlt: "AI video for musicians and music promotion illustration — cyan camera merged with an amber musical note beside a dark violet vinyl record, Onyx Reelz",
  },
  {
    title: "Turn a Song Into a Music Video",
    description: "How to generate a song and automatically turn it into a complete music video with Onyx Reelz's Turn into Music Video feature.",
    path: "/learn/music-video",
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-hero-images/music-video-ai-generated-illustration.png",
    imageAlt: "Turn a song into a music video illustration — a home studio desk at night with a laptop showing a video editing timeline, a microphone, headphones, and a lyrics notebook lit by warm amber and cyan light, Onyx Reelz",
  },
  {
    title: "Seedance 2.0 Prompting Guide",
    description: "How to get the best results from Seedance 2.0, our premium AI video model with native audio generation, on Onyx Reelz.",
    path: "/learn/seedance-prompting",
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-hero-images/seedance-2-ai-video-prompting-guide-illustration.png",
    imageAlt: "Seedance 2.0 prompting guide illustration — violet film camera with a cyan light beam and amber audio waveform bars, Onyx Reelz",
  },
  {
    title: "Seedance 2.5 Prompting Guide",
    description: "How to get the best results from Seedance 2.5, our token-priced flagship AI video model for physically complex motion, on Onyx Reelz.",
    path: "/learn/seedance-2-5-prompting",
    // Hero is a real still from this page's own featured generation
    // (breakdancer headspin, letterboxed to 21:9) -- deliberately NOT a
    // commissioned icon-style illustration like the other pages' bespoke
    // PNGs. Nathan's explicit call (2026-09-07): keep the real footage,
    // don't replace it with an illustration.
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/uploads/d7c733c8-31dd-49b2-bffa-655b7d13ce11/image/ef66854ca95609c0b4376f11938372c1__seedance_hero.jpg",
    imageAlt: "Real Seedance 2.5 generation still — a breakdancer mid-spin, backlit by golden hour sunlight on an outdoor court, Onyx Reelz",
  },
  {
    title: "Reshoot: Editing an Existing Clip",
    description: "How Reshoot's Kling O1/O3 Pro video-to-video editing works, and when to use it instead of generating a new clip, on Onyx Reelz.",
    path: "/learn/reshoot-editing",
    // Hero is a real before/after still from this page's own featured
    // Reshoot edit -- same deliberate choice as the Seedance 2.5 entry
    // above, not a commissioned illustration. Nathan's explicit call
    // (2026-09-07): keep the real footage.
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/uploads/d7c733c8-31dd-49b2-bffa-655b7d13ce11/image/d631e0976a78ee5784ed2ea69f9aa377__reshoot_hero2.jpg",
    imageAlt: "Real Reshoot before/after — the same golden retriever puppy in a sunny meadow, then edited into a snowy dusk field, Onyx Reelz",
  },
  {
    title: "Veo 3.1 Prompting Guide",
    description: "How to get the best results from Google's Veo 3.1, our highest-fidelity AI video model on Onyx Reelz.",
    path: "/learn/veo-prompting",
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-hero-images/veo-3-1-ai-video-prompting-guide-illustration.png",
    imageAlt: "Veo 3.1 prompting guide illustration — cyan camera lens ring with a faceted amber diamond and sparkle accents at its center, Onyx Reelz",
  },
  {
    title: "Wan Prompting Guide",
    description: "How to write prompts for Wan, our fast and affordable AI video model on Onyx Reelz.",
    path: "/learn/wan-prompting",
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-hero-images/wan-ai-video-prompting-guide-illustration.png",
    imageAlt: "Wan prompting guide illustration — cyan camera with an amber lightning bolt and speed-lines symbolizing fast generation, Onyx Reelz",
  },
  {
    title: "How Much Does AI Video Generation Cost? (2026)",
    description: "A real breakdown of what AI video generation actually costs — what drives the price up or down, and what to watch out for.",
    path: "/learn/ai-video-pricing",
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-hero-images/ai-video-pricing-breakdown-illustration.png",
    imageAlt: "AI video pricing breakdown illustration — cyan price tag with a glowing amber dollar sign beside a stack of violet coins, Onyx Reelz",
  },
  {
    title: "AI Video Model Comparison: Duration & Resolution",
    description: "A real breakdown of what today's leading AI video models actually support — duration limits, resolution, and aspect ratio.",
    path: "/learn/model-comparison",
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-hero-images/ai-video-model-comparison-illustration.png",
    imageAlt: "AI video model comparison illustration — three cyan film reels of different sizes with an amber arrow and checkmark, violet accents, Onyx Reelz",
  },
  {
    title: "Do You Need an AI Disclosure Label? EU AI Act Explained",
    description: "What the EU AI Act's Article 50 actually requires for AI-generated video, who it applies to, and how Onyx Reelz helps you stay compliant.",
    path: "/learn/eu-ai-act-disclosure",
    ogImage: "https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/learn-hero-images/eu-ai-act-disclosure-illustration.png",
    imageAlt: "EU AI Act disclosure guide illustration — cyan shield with a glowing amber checkmark inside a violet ring of stars, Onyx Reelz",
  },
  {
    title: "Magic Resize: Export a Reel in Every Format",
    description: "How to re-export a finished reel at other aspect ratios with Magic Resize, including the Auto-crop with AI (beta) focal-point feature.",
    path: "/learn/magic-resize",
  },
  {
    title: "Audio to Video: Turn a Recording Into a Reel",
    description: "How to turn a voice recording, podcast clip, or any audio file into a video reel with Onyx Reelz's Audio to Video tool.",
    path: "/learn/audio-to-video",
  },
  {
    title: "Onyx Reelz vs Higgsfield: Which AI Video Tool Fits?",
    description: "A factual comparison of Onyx Reelz and Higgsfield: timeline editing, pay-per-use credits vs subscriptions, models and publishing. Checked December 2026.",
    path: "/learn/onyx-reelz-vs-higgsfield",
  },
  {
    title: "How to Choose an AI Video Generator With Voiceover",
    description: "What to check when choosing an AI video generator that also does voiceover, captions, timeline editing and posting, and where Onyx Reelz fits.",
    path: "/learn/best-ai-video-generator-with-voiceover",
  },
];
