// Camera and lighting terms a user can tap into a scene prompt. The camera
// terms match /learn/camera-glossary. `single` groups hold one choice at a
// time (two camera moves in one short clip fight each other).
export const PROMPT_HELPER_GROUPS = [
  { id: "move", label: "Camera movement", single: true, items: [
    ["Dolly in", "slow dolly in"], ["Pull back", "slow pull back"], ["Pan left", "pan left"], ["Pan right", "pan right"],
    ["Tilt up", "tilt up"], ["Tilt down", "tilt down"], ["Tracking", "tracking shot"], ["Handheld", "handheld follow"],
    ["Crash zoom", "crash zoom in"], ["Whip pan", "whip pan"], ["Camera roll", "camera roll"], ["Rack focus", "rack focus"],
    ["Still camera", "locked-off static camera"],
  ] },
  { id: "shot", label: "Shot and angle", single: true, items: [
    ["Close-up", "close-up"], ["Medium shot", "medium shot"], ["Wide shot", "wide establishing shot"], ["Low angle", "low angle"],
    ["Eye level", "eye level"], ["High angle", "high angle"], ["Over the shoulder", "over-the-shoulder"], ["Dutch angle", "Dutch angle"],
    ["Selfie", "handheld selfie framing"],
  ] },
  { id: "light", label: "Light", items: [
    ["Golden hour", "warm golden hour light"], ["Soft daylight", "soft window daylight"], ["Studio", "soft key light with clean fill"],
    ["Side light", "dramatic side lighting"], ["Backlight", "backlit with a rim light"], ["Neon", "neon night lighting"],
    ["Lens flare", "lens flare"], ["Light glare", "bright light glare across the lens"],
  ] },
  { id: "lens", label: "Lens and look", items: [
    ["Blurred background", "shallow depth of field"], ["Wide lens", "wide-angle lens"], ["Macro", "macro detail"],
    ["Slow motion", "slow motion"], ["Film grain", "subtle film grain"], ["Phone video", "natural smartphone video look"],
  ] },
].map((g) => ({ ...g, items: g.items.map(([label, phrase]) => ({ label, phrase })) }));

// Phrases are kept as whole comma-separated parts, so "close-up" inside the
// user's own sentence is never edited or removed.
const parts = (text) => String(text || "").split(",").map((p) => p.trim()).filter(Boolean);

export const hasPhrase = (text, phrase) => parts(text).includes(phrase);

export function togglePhrase(text, group, phrase) {
  const value = String(text || "");
  const drop = hasPhrase(value, phrase) ? [phrase] : group.single ? group.items.map((i) => i.phrase) : [];
  const has = drop.some((p) => hasPhrase(value, p));
  const kept = has ? value.split(",").filter((p) => !drop.includes(p.trim())).join(",").trim() : value.trimEnd();
  if (hasPhrase(value, phrase)) return kept;
  if (!kept) return phrase;
  return `${kept.replace(/,$/, "")}, ${phrase}`;
}
