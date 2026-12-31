// Stick man clips are drawn and voiced to order, so anything that would replace one asks first. Cancel does nothing.
import { clipSpeaks } from "./lipSyncState.js";
import { isToonScene } from "./toonReel.js";
import { AVATAR_PER_MINUTE } from "../data/creditPrices.js";

// Clips made before scenes carried the mark are still known by where a stick man render is published (one file per line).
const STORY_CLIP = /\/motion-templates\/[^/]+\/template_\d+_[0-9a-f]{8}_\d+\.mp4(\?|$)/;
export const isStickScene = (scene) => !!scene && (clipSpeaks(scene) || STORY_CLIP.test(scene.mediaUrl || scene.url || ""));

export const creditLine = (credits, { free = false } = {}) =>
  free ? "It is free for you." : credits == null ? "Its price could not be worked out." : `It will cost ${credits} credits.`;

export function confirmStickReplace(scene, { what, cost = "" }, ask = (m) => window.confirm(m)) {
  if (!isStickScene(scene)) return true;
  return ask([`This replaces your stick man clip with ${what}.`, cost, "Continue?"].filter(Boolean).join("\n"));
}

// Apply brand (the server's lib/brandApply.js) leaves the voice alone on clips that already speak, puts no avatar on
// cartoon scenes, and starts a paid avatar video for every other narrated scene (routes/heygen.js charges by the started
// minute of 150 words). -> the question, or null if it would neither change a stick man clip nor charge on a reel with these.
export function brandApplyQuestion(scenes, brand) {
  if (!brand?.default_avatar_id) return null;
  const narrated = (scenes || []).filter((s) => String(s?.narration || "").trim());
  if (!narrated.some(isStickScene)) return null;
  const presented = narrated.filter((s) => !isToonScene(s));
  if (!presented.length) return null;
  const avatar = presented.reduce((total, s) => total + Math.max(1, Math.ceil(s.narration.trim().split(/\s+/).length / 150)) * AVATAR_PER_MINUTE, 0);
  const stick = presented.filter(isStickScene).length;
  return [
    `The brand avatar is added over every scene with narration${presented.length < narrated.length ? " except cartoon scenes" : ""}${stick ? `, including ${stick} stick man clip${stick === 1 ? "" : "s"}` : ""}, about ${avatar} credits.`,
    brand.default_voice_id ? "Cartoon and stick man clips keep their own voice." : "",
    "Continue?",
  ].filter(Boolean).join("\n");
}
