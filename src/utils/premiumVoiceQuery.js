// The Premium tab's ElevenLabs library request. The backend (lib/elevenVoices.js) keeps the whole library
// (about 4,600 voices) in an index and answers a language filter plus a search in milliseconds, a page at a time.
export const PREMIUM_PAGE_SIZE = 60;
// A favourites (ids) request: the server's own page size for it (it caps any page at 200), so a user with more than 60 favourites sees them all.
export const FAVOURITES_PAGE_SIZE = 200;

// language: the Language picker's value ("es-ES"); the server reads the language part and prefers a locale match.
// ids: a list of voice ids = exactly those voices (the user's favourites), wherever they are in the library; the
// language is then left out, so a favourite is found whatever language is picked. Gender and accent still narrow them.
export function premiumVoicesUrl({ language = "", q = "", gender = "", accent = "", offset = 0, limit, ids = null } = {}) {
  if (limit === undefined) limit = Array.isArray(ids) ? FAVOURITES_PAGE_SIZE : PREMIUM_PAGE_SIZE;
  const p = new URLSearchParams({ provider: "elevenlabs", library: "1", limit: String(limit), offset: String(offset) });
  if (Array.isArray(ids)) {
    p.set("ids", ids.join(","));
    if (String(q).trim()) p.set("q", String(q).trim());
    if (gender && gender !== "all") p.set("gender", gender);
    if (accent && accent !== "all") p.set("accent", accent);
    return `/api/tts/voices?${p.toString()}`;
  }
  if (language && language !== "all") p.set("language", language);
  if (String(q).trim()) p.set("q", String(q).trim());
  if (gender && gender !== "all") p.set("gender", gender);
  if (accent && accent !== "all") p.set("accent", accent);
  return `/api/tts/voices?${p.toString()}`;
}

// A page of voices into the list: appended (load more, no repeats) or replacing (a new search).
export function mergeVoicePage(prev, page, append) {
  if (!append) return [...page];
  const seen = new Set(prev.map((v) => v.id));
  return [...prev, ...page.filter((v) => !seen.has(v.id))];
}
