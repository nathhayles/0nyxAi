// Helpers for the HeyGen avatar lists (AvatarPanel, BrandingPanel).
//
// GET /api/heygen/avatars returns { avatars: [...] } on success. When HeyGen
// fails it now returns 502/503 with { error, code: "HEYGEN_UNAVAILABLE" }
// instead of an empty list, so the panels can say so rather than showing an
// empty picker.

export const AVATARS_LOAD_FAILED =
  "Couldn't load avatars right now. This is usually a temporary problem with our avatar provider. Please try again in a few minutes.";

// -> { avatars, error }. error is a message to show, or null.
export function readAvatarList(ok, data) {
  if (ok && Array.isArray(data?.avatars)) return { avatars: data.avatars, error: null };
  const msg = typeof data?.error === "string" && data.error.trim() ? data.error.trim() : AVATARS_LOAD_FAILED;
  return { avatars: [], error: msg };
}

// Avatar IV only works on avatars whose HeyGen look lists the avatar_iv
// engine. An avatar without an `engines` list (older data) is not blocked;
// the server checks again before anything is charged.
export function supportsAvatarIV(avatar) {
  if (!avatar || !Array.isArray(avatar.engines)) return true;
  return avatar.engines.includes("avatar_iv");
}

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

// A photo File -> data: URL the server can pass to HeyGen (the old code sent
// a blob: URL, which only exists inside this browser tab).
export function photoToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Couldn't read that photo. Please try another one."));
    reader.readAsDataURL(file);
  });
}
