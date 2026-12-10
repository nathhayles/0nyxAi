// Copy of the backend's OpenAI -> Google voice mapping (backend
// lib/openaiVoiceMap.js + lib/textLanguage.js), for display only: the
// VoiceOver panel shows which Google voice a scene saved with an OpenAI
// voice now uses. The backend decides what is actually synthesised; keep
// the two in step (test/openaiVoiceMap.test.js uses the same vectors as the
// backend test).

const SCRIPT_RULES = [
  // [locale, regex for its script]; kana is checked before Han (Japanese uses both)
  ["ko-KR", /[가-힯ᄀ-ᇿ㄰-㆏]/gu],
  ["ja-JP", /[぀-ヿ]/gu],
  ["cmn-CN", /[一-鿿]/gu],
  ["ru-RU", /[Ѐ-ӿ]/gu],
  ["ar-XA", /[؀-ۿ]/gu],
  ["hi-IN", /[ऀ-ॿ]/gu],
];

const STOPWORDS = {
  en: "the and is are you your of to in it this that for with on we our be have not was what from they at",
  es: "el la los las de que y en un una es por para con no su se lo como más pero del al tu nuestro este esta muy hay",
  fr: "le la les de des et est un une pour avec que qui dans pas vous nous sur ce cette au du ne sont aussi votre",
  de: "der die das und ist nicht mit ein eine zu den von für auf ich sie wir ihr dem sich auch im sind",
  it: "il lo la gli le di che e un una per con non è del della sono nel ma come questo anche alla",
  pt: "o a os as de que e um uma para com não é do da em no na por mais você seu sua são também",
  nl: "de het een en is van dat niet met voor op je ik zijn ook maar wij ze dit",
  pl: "i w na z że nie to jest się do o jak ale co po tak dla",
  sv: "och att det är en som på för med inte av jag du vi den till har om ett",
};
// Words that are also everyday English are never evidence for another
// language ("a", "no", "do", "is", "to", "I"...): checked against all 602
// saved narrations, which are English.
const ENGLISH_TOO = new Set("a an as at be by do go he i if in is it me my no of on or so to up us we o e".split(" "));
const STOP = Object.fromEntries(Object.entries(STOPWORDS).map(([k, v]) => [k, new Set(v.split(" ").filter((w) => k === "en" || !ENGLISH_TOO.has(w)))]));

// Letters that point at one language (each hit adds 2).
// (No è/à/ù for French: Italian uses them all the time.)
const MARKS = { es: /[ñ¿¡]/gu, fr: /[çœêôîûë]/gu, de: /[ß]/gu, pt: /[ãõ]/gu, pl: /[łśżźćńąę]/gu, sv: /[å]/gu, it: /[ìò]/gu };

// The text to detect a speaker turn's language from: the turn itself, or
// -- when it's a Latin-script line too short to tell ("¡Hola!", "Hi!") --
// the whole scene's narration it belongs to.
export function languageTextFor(turnText, sceneText) {
  if (detectLocale(turnText)) return turnText;
  return isTooShortToDetect(turnText) && sceneText ? sceneText : turnText;
}

export const LANGUAGE_LOCALE = Object.freeze({
  es: "es-US", fr: "fr-FR", de: "de-DE", it: "it-IT", pt: "pt-BR", nl: "nl-NL", pl: "pl-PL", sv: "sv-SE",
});

// Too short to tell a Latin-script language from English: under 6 letters
// or under 3 words. (Non-Latin scripts are detected however short.)
export function isTooShortToDetect(text) {
  const s = String(text || "");
  return (s.match(/\p{L}/gu) || []).length < 6 || (s.match(/\p{L}+/gu) || []).length < 3;
}

export function detectLocale(text) {
  const s = String(text || "");
  const letters = (s.match(/\p{L}/gu) || []).length;
  if (letters === 0) return null;
  // Non-Latin scripts first, whatever the length: 30% of the letters in the
  // script, or any kana at all for Japanese ("ありがとう" is Japanese).
  for (const [locale, re] of SCRIPT_RULES) {
    const n = (s.match(re) || []).length;
    if (n / letters >= 0.3 || (locale === "ja-JP" && n >= 1)) return locale;
  }
  if (isTooShortToDetect(s)) return null;
  const words = s.toLowerCase().match(/\p{L}+/gu) || [];
  const score = {};
  for (const [lang, set] of Object.entries(STOP)) score[lang] = words.filter((w) => set.has(w)).length;
  const lower = s.toLowerCase();
  for (const [lang, re] of Object.entries(MARKS)) score[lang] += 2 * (lower.match(re) || []).length;
  const ranked = Object.entries(score).filter(([l]) => l !== "en").sort((a, b) => b[1] - a[1]);
  const [best, bestScore] = ranked[0];
  const second = ranked[1][1];
  // English wins ties and anything weak: at least 2 hits and 10% of the
  // words, more than English, and a clear lead over the runner-up.
  if (bestScore < Math.max(2, 0.1 * words.length) || bestScore <= score.en || bestScore - second < 1) return null;
  return LANGUAGE_LOCALE[best];
}

export const DEFAULT_GOOGLE_VOICE = "en-US-Wavenet-C";

export const OPENAI_TO_GOOGLE = Object.freeze({
  alloy: "en-US-Wavenet-C",   // neutral -> the app's default voice
  echo: "en-US-Wavenet-D",    // male
  fable: "en-GB-Wavenet-B",   // male, UK
  onyx: "en-US-Wavenet-J",    // male, deep
  nova: "en-US-Wavenet-F",    // female
  shimmer: "en-US-Wavenet-H", // female, soft
  ash: "en-US-Wavenet-A",     // male
  coral: "en-US-Wavenet-G",   // female
  sage: "en-US-Wavenet-E",    // neutral/female, calm
  ballad: "en-US-Wavenet-I",  // male
  verse: "en-US-Wavenet-B",   // male
  marin: "en-US-Standard-H",  // female
  cedar: "en-US-Standard-J",  // male
});

// Gender used to pick a voice in another language (neutral voices -> female,
// as alloy's English voice is).
export const OPENAI_VOICE_GENDER = Object.freeze({
  alloy: "female", echo: "male", fable: "male", onyx: "male", nova: "female", shimmer: "female",
  ash: "male", coral: "female", sage: "female", ballad: "male", verse: "male", marin: "female", cedar: "male",
});

// One free WaveNet voice per gender for each non-English catalog language
// (all have stored previews; checked against Google's voice list 2026-12-09).
export const LOCALE_VOICES = Object.freeze({
  "de-DE": { female: "de-DE-Wavenet-G", male: "de-DE-Wavenet-H" },
  "fr-FR": { female: "fr-FR-Wavenet-F", male: "fr-FR-Wavenet-G" },
  "it-IT": { female: "it-IT-Wavenet-E", male: "it-IT-Wavenet-F" },
  "es-US": { female: "es-US-Wavenet-A", male: "es-US-Wavenet-B" },
  "pt-BR": { female: "pt-BR-Wavenet-A", male: "pt-BR-Wavenet-B" },
  "nl-NL": { female: "nl-NL-Wavenet-F", male: "nl-NL-Wavenet-G" },
  "pl-PL": { female: "pl-PL-Wavenet-F", male: "pl-PL-Wavenet-G" },
  "sv-SE": { female: "sv-SE-Wavenet-A", male: "sv-SE-Wavenet-C" },
  "ja-JP": { female: "ja-JP-Wavenet-A", male: "ja-JP-Wavenet-C" },
  "cmn-CN": { female: "cmn-CN-Wavenet-A", male: "cmn-CN-Wavenet-B" },
  "ko-KR": { female: "ko-KR-Wavenet-A", male: "ko-KR-Wavenet-C" },
  "ru-RU": { female: "ru-RU-Wavenet-A", male: "ru-RU-Wavenet-B" },
  "ar-XA": { female: "ar-XA-Wavenet-A", male: "ar-XA-Wavenet-B" },
  "hi-IN": { female: "hi-IN-Wavenet-A", male: "hi-IN-Wavenet-B" },
});

export function isOpenAiVoiceName(voice) {
  return typeof voice === "string" && Object.prototype.hasOwnProperty.call(OPENAI_TO_GOOGLE, voice.toLowerCase());
}

// The Google voice for an OpenAI voice name (anything else -- missing,
// unknown -- is treated as the default, female). With text in another
// catalog language, the same gender in that language; otherwise the
// English voice from OPENAI_TO_GOOGLE.
export function googleVoiceFor(openaiVoice, text) {
  const name = isOpenAiVoiceName(openaiVoice) ? openaiVoice.toLowerCase() : null;
  const locale = text ? detectLocale(text) : null;
  if (locale && LOCALE_VOICES[locale]) return LOCALE_VOICES[locale][name ? OPENAI_VOICE_GENDER[name] : "female"];
  return name ? OPENAI_TO_GOOGLE[name] : DEFAULT_GOOGLE_VOICE;
}

// "Nova (now Google en-US-Wavenet-F)" for a scene saved with an OpenAI voice (picked
// in the panel, from Create, or by a brand), else null. The mapped voice
// follows the scene's narration language, as on the server.
export function savedOpenAiVoiceLabel(scene) {
  if (!scene) return null;
  const provider = String(scene.voiceoverProvider || scene.voiceProvider || "").toLowerCase();
  if (provider && provider !== "openai") return null;
  // voiceoverVoiceId is what the Voice Over panel last applied; when it's
  // set, it alone decides (a re-voiced scene can still carry a stale
  // creation-time voiceoverVoice/voiceoverProvider such as openai/"nova").
  const id = scene.voiceoverVoiceId
    ? (isOpenAiVoiceName(scene.voiceoverVoiceId) ? scene.voiceoverVoiceId : null)
    : [scene.voiceoverVoice, scene.voiceId].find((v) => isOpenAiVoiceName(v));
  if (!id) return null;
  const name = scene.voiceoverVoiceName && isOpenAiVoiceName(scene.voiceoverVoiceName) ? scene.voiceoverVoiceName
    : id.charAt(0).toUpperCase() + id.slice(1).toLowerCase();
  return `${name} (now Google ${googleVoiceFor(id, scene.narration)})`;
}
