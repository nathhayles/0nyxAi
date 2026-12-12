// Single source of truth for the homepage "What is Onyx Reelz?" answer block
// and FAQ. Imported by LandingPage.jsx (visible on the page) AND by
// scripts/prerender-seo.js (FAQPage JSON-LD), so the schema can never say
// something the page doesn't. Keep every line true to the live product; the
// same facts are in public/llms.txt and pricing. Update all together.

export const homeDefinition =
  "Onyx Reelz is an AI video editor and maker. Describe an idea or paste a script and it generates scenes, voiceover, captions and music inside a multi-track timeline editor you can edit, then exports a ready-to-post reel or publishes it to YouTube and LinkedIn.";

export const homeFaq = [
  {
    q: "What is Onyx Reelz?",
    a: homeDefinition,
  },
  {
    q: "How much does Onyx Reelz cost?",
    a: "Onyx Reelz is free to use with no card required. You pay only for what you use: credits start at $5, never expire, and cover AI video generation, premium voiceover, music and clean (watermark-free) downloads. Two optional add-ons, Unlimited Brands and Auto-posting, are $15 per month each. There is no required subscription.",
  },
  {
    q: "Which AI video models does Onyx Reelz use?",
    a: "Onyx Reelz offers Kling, Seedance, Veo and Wan for AI video generation, so you can pick a cheaper, faster model or a premium one per scene. The Learn section has a prompting guide for each and a guide to choosing between them.",
  },
  {
    q: "Does Onyx Reelz add voiceover and captions?",
    a: "Yes. You can add AI voiceover, branded captions and music to any reel, and use AI avatar presenters. Voiceover, captions and the editor are all in the same workspace, so you do not need a separate tool.",
  },
  {
    q: "Can Onyx Reelz post my videos automatically?",
    a: "Yes. The Auto-posting add-on publishes reels to YouTube and LinkedIn. TikTok and Instagram publishing are coming soon.",
  },
  {
    q: "Is Onyx Reelz an editor or only a generator?",
    a: "Both. Many AI video tools only generate clips. Onyx Reelz includes a multi-track timeline editor, so you can generate scenes, split, trim, reorder and layer them with voiceover and captions in one place.",
  },
  {
    q: "Who is Onyx Reelz for?",
    a: "Creators, marketers, agencies and small businesses who want to turn an idea into a finished short-form video without filming, hiring an editor or learning professional editing software.",
  },
];
