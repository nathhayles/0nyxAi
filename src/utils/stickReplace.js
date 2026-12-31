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

// Apply brand voices every scene with narration and, with a brand avatar, starts a paid video for each (the server's
// lib/brandApply.js; routes/heygen.js charges by the started minute of 150 words). -> the question, or null if no stick clip changes.
export function brandApplyQuestion(scenes, brand) {
  if (!brand?.default_voice_id && !brand?.default_avatar_id) return null;
  const narrated = (scenes || []).filter((s) => String(s?.narration || "").trim());
  const stick = narrated.filter(isStickScene).length;
  if (!stick) return null;
  // Cartoon scenes get no avatar (the server's lib/brandApply.js), so they are not priced.
  const presented = narrated.filter((s) => !isToonScene(s));
  const avatar = brand.default_avatar_id
    ? presented.reduce((total, s) => total + Math.max(1, Math.ceil(s.narration.trim().split(/\s+/).length / 150)) * AVATAR_PER_MINUTE, 0)
    : 0;
  return [
    `Apply brand changes ${stick} stick man clip${stick === 1 ? "" : "s"}.`,
    brand.default_voice_id ? "The brand voice replaces their spoken lines and mutes their own sound." : "",
    avatar ? `The brand avatar is added over every scene with narration${presented.length < narrated.length ? " except cartoon scenes" : ""}, about ${avatar} credits.` : "There is no credit cost.",
    "Continue?",
  ].filter(Boolean).join("\n");
}
