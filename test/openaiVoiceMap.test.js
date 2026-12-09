// Run with: npm test
//
// src/utils/openaiVoiceMap.js is a display copy of the backend's OpenAI ->
// Google mapping (backend lib/openaiVoiceMap.js + lib/textLanguage.js). The
// sentence vectors below are the backend test's, so the two stay in step.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { detectLocale, languageTextFor, googleVoiceFor, savedOpenAiVoiceLabel, OPENAI_TO_GOOGLE, LOCALE_VOICES, OPENAI_VOICE_GENDER } from "../src/utils/openaiVoiceMap.js";

const SAMPLES = {
  en: "Fresh coffee, roasted this morning. Come and try it with your friends.",
  "es-US": "El café recién tostado de esta mañana. Ven a probarlo con tus amigos, ¡te va a encantar!",
  "fr-FR": "Le café est torréfié ce matin. Venez le goûter avec vos amis, c'est une belle surprise.",
  "de-DE": "Der Kaffee ist heute Morgen frisch geröstet. Komm vorbei und probier ihn mit deinen Freunden.",
  "it-IT": "Il caffè è stato tostato questa mattina. Vieni a provarlo con i tuoi amici, non te ne pentirai.",
  "pt-BR": "O café foi torrado hoje de manhã. Venha experimentar com seus amigos, você não vai se arrepender.",
  "nl-NL": "De koffie is vanochtend vers gebrand. Kom het proberen met je vrienden, het is echt lekker.",
  "pl-PL": "Kawa jest świeżo palona dziś rano. Przyjdź i spróbuj jej z przyjaciółmi, nie pożałujesz tego.",
  "sv-SE": "Kaffet är nyrostat i morse. Kom och prova det med dina vänner, det är verkligen gott.",
  "ja-JP": "今朝焙煎したばかりのコーヒーです。友達と一緒にぜひお試しください。",
  "cmn-CN": "今天早上新鲜烘焙的咖啡。快来和朋友们一起品尝吧。",
  "ko-KR": "오늘 아침에 갓 볶은 커피입니다. 친구들과 함께 맛보세요.",
  "ru-RU": "Кофе обжарен сегодня утром. Приходите попробовать его с друзьями.",
  "ar-XA": "القهوة محمصة طازجة هذا الصباح. تعال وجربها مع أصدقائك.",
  "hi-IN": "आज सुबह ताज़ी भुनी हुई कॉफ़ी। अपने दोस्तों के साथ आकर इसका स्वाद लें।",
};

// Same vectors as the backend test.
const SHORT_SCRIPT = { "ありがとう": "ja-JP", "안녕하세요": "ko-KR", "谢谢": "cmn-CN", "Привет": "ru-RU", "مرحبا": "ar-XA", "नमस्ते": "hi-IN" };

test("short non-Latin text is detected by script before any length minimum (same as the backend)", () => {
  for (const [t, want] of Object.entries(SHORT_SCRIPT)) assert.equal(detectLocale(t), want, t);
  assert.equal(detectLocale("OK ありがとう"), "ja-JP");
  assert.equal(googleVoiceFor("nova", "ありがとう"), "ja-JP-Wavenet-A");
  assert.equal(googleVoiceFor("echo", "안녕하세요"), "ko-KR-Wavenet-C");
  assert.equal(savedOpenAiVoiceLabel({ voiceProvider: "openai", voiceId: "nova", narration: "ありがとう" }), "Nova (now Google ja-JP-Wavenet-A)");
  // short Latin text still can't be told from English
  for (const t of ["Hola", "Hi!", "¡Hola!"]) assert.equal(detectLocale(t), null, t);
  assert.equal(languageTextFor("¡Hola!", SAMPLES["es-US"]), SAMPLES["es-US"]);
});

test("detects every catalog language from a real sentence; English is null", () => {
  for (const [want, text] of Object.entries(SAMPLES)) assert.equal(detectLocale(text), want === "en" ? null : want, want);
});

test("short, empty, mixed or uncertain text stays English (null)", () => {
    for (const t of ["", null, undefined, "Hola", "Café latte", "Grab a café con leche on your way to work this morning.", "Fiesta time at the shop!", "12345 !!!", "OK",
      // shapes that fooled an earlier version (English full of "a", "as", "no", "do", "I", "to")
      "I tried editing apps. I hired freelancers. Nothing was fast enough, as I had no time to do it.",
      "A small shop, a big idea, and no budget: do it anyway, as soon as you can.",
      "As long as BTC holds above the 200W MA, the outlook remains bullish. A break below is a warning.",
      "Onyx is free -- no card, no trial. Get started free at onyx-reelz.com."]) {
    assert.equal(detectLocale(t), null, String(t));
  }
});

test("same mapping as the backend: English voices, and same gender per language", () => {
  assert.equal(OPENAI_TO_GOOGLE.nova, "en-US-Wavenet-F");
  assert.equal(OPENAI_TO_GOOGLE.fable, "en-GB-Wavenet-B");
  assert.equal(googleVoiceFor("nova", SAMPLES["es-US"]), "es-US-Wavenet-A");
  assert.equal(googleVoiceFor("echo", SAMPLES["es-US"]), "es-US-Wavenet-B");
  for (const [locale, text] of Object.entries(SAMPLES)) {
    if (locale === "en") continue;
    for (const v of Object.keys(OPENAI_TO_GOOGLE)) assert.equal(googleVoiceFor(v, text), LOCALE_VOICES[locale][OPENAI_VOICE_GENDER[v]], v + " " + locale);
  }
});

test("savedOpenAiVoiceLabel: only scenes saved with an OpenAI voice", () => {
  assert.equal(savedOpenAiVoiceLabel({ voiceProvider: "openai", voiceId: "nova", narration: SAMPLES.en }), "Nova (now Google en-US-Wavenet-F)");
  assert.equal(savedOpenAiVoiceLabel({ voiceoverProvider: "openai", voiceoverVoiceId: "echo", voiceoverVoiceName: "Echo", narration: SAMPLES["es-US"] }), "Echo (now Google es-US-Wavenet-B)");
  assert.equal(savedOpenAiVoiceLabel({ voiceId: "alloy", narration: "Hi" }), "Alloy (now Google en-US-Wavenet-C)"); // no provider saved
  assert.equal(savedOpenAiVoiceLabel({ voiceoverProvider: "openai", voiceoverVoice: "shimmer", voiceoverVoiceName: "Shimmer" }), "Shimmer (now Google en-US-Wavenet-H)");
  for (const s of [null, {}, { voiceoverProvider: "google", voiceoverVoiceId: "en-US-Wavenet-D" }, { voiceProvider: "google", voiceId: "nova" }, { voiceoverProvider: "elevenlabs", voiceoverVoiceId: "nova" }, { voiceProvider: "openai", voiceId: "not-a-voice" }]) {
    assert.equal(savedOpenAiVoiceLabel(s), null, JSON.stringify(s));
  }
});

test("the VoiceOver panel's scene row uses it", () => {
  const src = fs.readFileSync(new URL("../src/components/VoiceOverPanel.jsx", import.meta.url), "utf8");
  assert.match(src, /import \{ savedOpenAiVoiceLabel \} from "\.\.\/utils\/openaiVoiceMap\.js"/);
  assert.match(src, /savedOpenAiVoiceLabel\(scene\)/);
});
