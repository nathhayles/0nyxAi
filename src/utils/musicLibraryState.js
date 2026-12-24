// The built-in music library can be empty (the SoundHelix tracks were taken out until a replacement library exists, see
// backend lib/stockAudioPolicy.js). "Empty" only means something when nothing narrowed the request: an empty result for
// a search or a mood/genre filter is just "no match" and keeps the normal "No tracks found".
export const isUnfilteredLibraryRequest = ({ q = "", mood = "all", genre = "all" } = {}) =>
  !String(q).trim() && (!mood || mood === "all") && (!genre || genre === "all");

export const libraryIsEmpty = (request, trackCount) => isUnfilteredLibraryRequest(request) && Number(trackCount) === 0;

export const LIBRARY_EMPTY_TITLE = "The built-in track library is being refreshed";
export const LIBRARY_EMPTY_BODY = "There's nothing to browse here right now. You can still make music: generate a track, write one with AI Rapper, or open My Music for tracks you've saved.";
export const BRAND_LIBRARY_EMPTY = "No built-in tracks are available right now.";
