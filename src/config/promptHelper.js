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

// Phrases are kept as whole parts, separated by commas or sentence ends, so
// "close-up" inside the user's own sentence is never edited or removed.
// Splitting keeps the separators: [part, separator, part, ...].
const SEPARATORS = /(\s*,\s*|(?<=[.!?…]["'”’)]*)\s+)/;
const SENTENCE_END = /[.!?…]["'”’)]*$/;

export const hasPhrase = (text, phrase) => String(text || "").split(SEPARATORS).some((p, i) => i % 2 === 0 && p.trim() === phrase);

function removePhrases(text, drop) {
  const tokens = text.split(SEPARATORS);
  for (let i = 0; i < tokens.length; i += 2) {
    if (!drop.includes(tokens[i].trim())) continue;
    // Take the comma before the phrase, or after it when what comes before is
    // the end of a sentence (that space stays).
    const commaBefore = i > 0 && tokens[i - 1].includes(",");
    const start = i === 0 || (!commaBefore && i + 1 < tokens.length) ? i : i - 1;
    tokens.splice(start, 2);
    i -= 2;
  }
  return tokens.join("").trim();
}

export function togglePhrase(text, group, phrase) {
  const value = String(text || "");
  const drop = hasPhrase(value, phrase) ? [phrase] : group.single ? group.items.map((i) => i.phrase) : [];
  const kept = drop.some((p) => hasPhrase(value, p)) ? removePhrases(value, drop) : value.trimEnd();
  if (hasPhrase(value, phrase)) return kept;
  if (!kept) return phrase;
  const base = kept.replace(/,$/, "");
  return `${base}${SENTENCE_END.test(base) ? " " : ", "}${phrase}`;
}
