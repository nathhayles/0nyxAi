// Ambassador accounts (backend: lib/ambassadorPolicy.js, migration 087).
//
// This file only decides what the UI SHOWS. Every rule is enforced by the
// server. Ambassadors can use every feature: some are free for them (marked
// "Free for you"), everything else costs credits at the normal price. Only
// what would ship or cut an export without its ad is not offered (Trim,
// export ratios without an ad).
//
// Pure functions (no React, no fetch) so they can be unit-tested with node --test.

// Keep in step with the backend's AMBASSADOR_PRO_VIDEO_MODELS (free for Pro)
// and AD_ASPECT_RATIOS.
export const AMBASSADOR_PRO_VIDEO_MODELS = Object.freeze(["seedance-1-pro", "wan-2.5", "vidu-q3-turbo"]);
export const AMBASSADOR_RATIOS = Object.freeze(["9:16", "16:9", "1:1", "4:5"]);

// `amb` is the GET /api/ambassador/me body when ambassador === true, else null.
export const isAmbassador = (amb) => !!amb && amb.ambassador === true;
export const isPro = (amb) => isAmbassador(amb) && amb.tier === "pro";

// Feature switches. One place, so a page never has to know the tier rules.
// true = show the feature. Everything is shown for ambassadors too, except
// Trim: it re-cuts a finished export and could cut the ad out (the server
// refuses it).
const ALL_FEATURES = Object.freeze({
  aiVideo: true, autoModel: true, presenter: true, avatars: true, regenerate: true, reshoot: true,
  upscale: true, lipSync: true, fadr: true, musicGeneration: true, trim: true, premiumVoices: true,
  startFrames: true, motionRef: true, compare: true,
});
export function ambassadorFeatures(amb) {
  if (!isAmbassador(amb)) return { ...ALL_FEATURES };
  return { ...ALL_FEATURES, trim: false };
}

export const FREE_FOR_YOU = "Free for you";

// Video models free for this ambassador (Pro, within their monthly
// allowance). Every other model costs credits at the normal price.
export function isFreeVideoModel(model, amb) {
  return isPro(amb) && AMBASSADOR_PRO_VIDEO_MODELS.includes(model);
}

// Aspect ratio choices. Accepts strings or { value|id } objects.
export function filterRatios(ratios, amb, key = "value") {
  if (!isAmbassador(amb)) return ratios;
  return (ratios || []).filter((r) => AMBASSADOR_RATIOS.includes(typeof r === "string" ? r : r?.[key]));
}

export function defaultRatio(current, amb) {
  if (!isAmbassador(amb) || AMBASSADOR_RATIOS.includes(current)) return current;
  return "9:16";
}

// Same rule as the backend's lib/ttsCharge.js isPremiumVoice: free only when
// positively a standard voice (OpenAI, or Google Standard/WaveNet by name).
const STANDARD_GOOGLE_VOICE = /^[a-z]{2,3}-[A-Z]{2}-(Standard|Wavenet)-[A-Z]$/i;
export function isPremiumVoice(provider, voice) {
  const p = String(provider ?? "").trim().toLowerCase();
  if (p === "openai") return false;
  if (p === "google") {
    if (voice == null || voice === "") return false;
    return !(typeof voice === "string" && STANDARD_GOOGLE_VOICE.test(voice));
  }
  return true;
}

// Google Chirp 3 HD, same anchored name rule as the backend's isChirp3HdVoice.
const CHIRP3_HD_GOOGLE_VOICE = /^[a-z]{2,3}-[A-Z]{2}-Chirp3-HD-[A-Za-z]+$/i;
export function isChirp3HdVoice(provider, voice) {
  return String(provider ?? "").trim().toLowerCase() === "google" && typeof voice === "string" && CHIRP3_HD_GOOGLE_VOICE.test(voice);
}

// Whether a voiceover in this voice is free for this ambassador (from their
// monthly voiceover minutes): Standard voices for both tiers, Chirp 3 HD for
// Pro. Same rule as the backend's lib/ambassadorVoice.js. false for everyone
// else (normal pricing applies).
export function isVoiceFreeForAmbassador(provider, voice, amb) {
  if (!isAmbassador(amb)) return false;
  return !isPremiumVoice(provider, voice) || (isPro(amb) && isChirp3HdVoice(provider, voice));
}

// Normal price of a premium voiceover: 1.5 credits per 100 characters,
// rounded up (backend lib/ttsCharge.js PREMIUM_TTS_RATE). Standard voices
// cost no credits.
export const PREMIUM_VOICE_CREDITS_PER_100_CHARS = 1.5;
export function premiumVoiceCredits(charCount) {
  return charCount > 0 ? Math.ceil((charCount * PREMIUM_VOICE_CREDITS_PER_100_CHARS) / 100) : 0;
}

// User-facing text for the backend's ambassador refusals, or null when the
// response isn't one (the caller keeps its own message then).
export function ambassadorErrorMessage(data) {
  switch (data?.code) {
    case "AMBASSADOR_NOT_ALLOWED":
      return "This isn't available for ambassador exports, because every ambassador export carries an ad.";
    case "AMBASSADOR_CAP_REACHED": {
      const cap = Number(data?.cap);
      return `You've reached this month's ambassador limit${Number.isFinite(cap) && cap > 0 ? ` of ${cap} credits` : ""}. It resets on the 1st (UTC).`;
    }
    case "AMBASSADOR_VO_MINUTES_REACHED":
      return "You've used this month's ambassador voiceover minutes. They reset on the 1st (UTC).";
    case "AMBASSADOR_RATIO_NOT_SUPPORTED":
      return "Ambassador exports support 9:16, 16:9, 1:1 and 4:5. Switch the aspect ratio and try again.";
    case "AMBASSADOR_AD_UNAVAILABLE":
      return "Export is temporarily unavailable. Please try again shortly.";
    default:
      return null;
  }
}

// "120 / 200" style usage numbers for the badge and panels.
export function ambassadorUsageSummary(amb) {
  if (!isAmbassador(amb)) return null;
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return {
    tierLabel: amb.tier === "pro" ? "Pro" : "Limited",
    spent: n(amb.spent_this_month),
    cap: n(amb.monthly_cap),
    capRemaining: n(amb.cap_remaining),
    voUsed: Math.round(n(amb.vo_minutes_used) * 10) / 10,
    voQuota: n(amb.vo_minutes_quota),
    voRemaining: Math.round(n(amb.vo_minutes_remaining) * 10) / 10,
  };
}
