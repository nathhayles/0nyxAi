// Voice search: every word typed must match a whole word or the START of a word in the voice's text, so "male"
// finds male voices and not "female" ones ("fem" finds female, "emale" finds nothing). Case and accents ignored.
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/\p{M}+/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function matchesVoiceSearch(hay, query) {
  const tokens = norm(query).split(" ").filter(Boolean);
  if (!tokens.length) return true;
  const h = " " + norm(hay);
  return tokens.every((t) => h.includes(" " + t));
}
