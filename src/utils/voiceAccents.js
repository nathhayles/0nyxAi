// Which accents the Premium voice picker offers for the language the person picked.
//
// ElevenLabs labels each voice with the accent it speaks in ("american", "british", "en-cockney", "indian"...), and
// "speaks English" includes every voice that can read English, whatever its own accent. So the accent list used to
// show every English accent for "English (US)" (cockney, indian, swedish...). For the two English regional pickers the
// list is now limited to the accents that belong to that region; other languages keep the accents their voices have.
// The search box still finds a voice by any accent word, so nothing becomes unreachable.

const REGIONS = {
  "en-US": ["american", "us", "usa", "en-us", "us midwest", "midwest", "us southern", "southern", "texan", "new york", "california", "general american"],
  "en-GB": ["british", "uk", "en-gb", "english", "cockney", "en-cockney", "scottish", "welsh", "irish", "northern", "yorkshire", "london", "received pronunciation", "rp", "british-rp"],
};

const norm = (s) => String(s || "").trim().toLowerCase().replace(/[_]+/g, " ");

// The accent options for `language` ("en-US"), from the accents seen on the loaded voices (`seen`) plus the one
// already chosen, so picking an accent never makes its own option vanish.
export function accentOptions(language, seen = [], selected = "all") {
  const region = REGIONS[language];
  const all = new Set((seen || []).map((a) => String(a || "")).filter(Boolean));
  if (selected && selected !== "all") all.add(selected);
  const keep = region ? [...all].filter((a) => region.includes(norm(a))) : [...all];
  return keep.sort((a, b) => a.localeCompare(b));
}

// Genders are a fixed set. They used to be read off the voices on screen, so choosing "Male" left only "Male" (and
// "All") to choose from, and a list with no women in it could never offer "Female".
export const VOICE_GENDERS = ["female", "male", "neutral"];
