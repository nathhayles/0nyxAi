// The Learn guides the homepage's "Guides" section links to, in display order.
// Title and one-line description come from learnPagesSeo.js (the single source of truth for each guide), so the homepage
// can never describe a guide differently from the guide itself. `tag` is the small label above the title.
import { learnPages } from "./learnPagesSeo.js";

const PICKS = [
  ["/learn/editor-tools", "Editor"],
  ["/learn/choosing-a-model", "Models"],
  ["/learn/kling-prompting", "Prompting"],
  ["/learn/camera-glossary", "Camera"],
  ["/learn/character-consistency", "Characters"],
  ["/learn/historical-cinematic", "Storytelling"],
  ["/learn/music-promotion", "Music"],
];

export const homeGuides = PICKS.map(([path, tag]) => {
  const page = learnPages.find((p) => p.path === path);
  if (!page) throw new Error(`homeGuides: no Learn page at ${path}`);
  return { path, tag, title: page.title, description: page.description };
});
