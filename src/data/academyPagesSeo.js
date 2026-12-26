// SEO data for Onyx Academy. Read by the pages themselves, scripts/prerender-seo.js
// and scripts/generate-sitemap.js, the same way learnPagesSeo.js is.
import { learnPages } from "./learnPagesSeo.js";

const art = learnPages.find((p) => p.path === "/learn/marketing-branding") || {};

export const academyHub = {
  title: "Learn to Create Professional Videos with AI",
  description: "Onyx Academy: free lessons on product ads, AI filmmaking and editing. Learn the technique, then make the video in Onyx Reelz.",
  path: "/academy",
  ogType: "website",
  schemaType: "CollectionPage",
  ogImage: art.ogImage,
  imageAlt: art.imageAlt,
};

export const academyLessons = [
  {
    title: "Make Your First Product Ad for Free",
    description: "Turn one product photo and a short script into a vertical ad with an AI voiceover, captions and a shareable preview link. No credits needed.",
    path: "/academy/lessons/first-ai-product-ad",
    ogType: "article",
    schemaType: "Article",
    ogImage: art.ogImage,
    imageAlt: art.imageAlt,
    difficulty: "Beginner",
    time: "About 20 minutes",
  },
];
