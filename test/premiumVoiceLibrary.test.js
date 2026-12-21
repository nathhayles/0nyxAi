// Run with: npm test
// The Premium tab shows the ElevenLabs voices that match the chosen language, and searches the whole library
// (about 4,600 voices) on the server, instead of the 24 it used to show whatever the language.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { premiumVoicesUrl, mergeVoicePage, PREMIUM_PAGE_SIZE, FAVOURITES_PAGE_SIZE } from "../src/utils/premiumVoiceQuery.js";

const qs = (url) => Object.fromEntries(new URL(url, "http://x").searchParams);

test("the request: the library, the language as picked, the search, a page", () => {
  const u = premiumVoicesUrl({ language: "es-ES", q: "warm narrator", offset: 60 });
  assert.ok(u.startsWith("/api/tts/voices?"));
  assert.deepEqual(qs(u), { provider: "elevenlabs", library: "1", limit: String(PREMIUM_PAGE_SIZE), offset: "60", language: "es-ES", q: "warm narrator" });
  assert.deepEqual(qs(premiumVoicesUrl({})), { provider: "elevenlabs", library: "1", limit: String(PREMIUM_PAGE_SIZE), offset: "0" });
  assert.equal(qs(premiumVoicesUrl({ gender: "female" })).gender, "female");
  assert.equal(qs(premiumVoicesUrl({ gender: "all" })).gender, undefined, '"all" is no filter');
  assert.equal(qs(premiumVoicesUrl({ q: "   " })).q, undefined, "blank search is no search");
  assert.equal(qs(premiumVoicesUrl({ q: "x&y=z" })).q, "x&y=z", "search text is encoded, not injected");
});

test("pages append without repeats, and a new search replaces", () => {
  const a = [{ id: "1" }, { id: "2" }], b = [{ id: "2" }, { id: "3" }];
  assert.deepEqual(mergeVoicePage(a, b, true).map((v) => v.id), ["1", "2", "3"]);
  assert.deepEqual(mergeVoicePage(a, b, false).map((v) => v.id), ["2", "3"]);
  assert.deepEqual(mergeVoicePage([], [], true), []);
});

test("the voice engine fetches pages from the library, ignores stale answers, and says when it is still indexing", () => {
  const hook = fs.readFileSync(new URL("../src/hooks/useVoiceoverEngine.js", import.meta.url), "utf8");
  assert.match(hook, /premiumVoicesUrl\(/);
  assert.match(hook, /premiumTotal/);
  assert.match(hook, /premiumIndexing/);
  assert.match(hook, /premiumRequestRef/, "a slow answer for an old search must not overwrite a newer one");
});

test("the Premium tab: language drives the ElevenLabs list, the search box asks the server, more pages load on demand", () => {
  const panel = fs.readFileSync(new URL("../src/components/VoiceOverPanel.jsx", import.meta.url), "utf8");
  assert.match(panel, /fetchPremiumVoices\(\{ language: googleLanguage/);
  assert.match(panel, /Load more voices/);
  assert.match(panel, /premiumTotal/);
  assert.doesNotMatch(panel, /Premium voices speak 29\+ languages automatically\. Select a language above for Premium HD regional voices\./, "the old copy said language did nothing for ElevenLabs");
});

import { normalizePremiumVoice, backendProviderFor } from "../src/hooks/useVoiceoverEngine.js";

test("favourites: the request asks for exactly those voice ids, with no language or paging in the way", () => {
  const u = premiumVoicesUrl({ ids: ["v1", "v2", "x y"], language: "es-ES", gender: "female", accent: "quebec", q: "warm" });
  const p = qs(u);
  assert.equal(p.ids, "v1,v2,x y");
  assert.equal(p.language, undefined, "a favourite is a favourite whatever language is picked");
  assert.equal(p.gender, "female", "Favourites + Female must show only women");
  assert.equal(p.accent, "quebec");
  assert.equal(p.q, "warm", "a search still narrows them");
  assert.equal(qs(premiumVoicesUrl({ ids: [] })).ids, "", "no favourites yet: an empty list, not the whole library");
});

test("an ElevenLabs voice is sent to the server as an ElevenLabs voice (it used to go as provider google)", () => {
  const v = normalizePremiumVoice({ id: "IKne3meq5aSn9XLyUdCD", name: "Aria", labels: { language: "en" } });
  assert.equal(v.provider, "elevenlabs");
  assert.equal(backendProviderFor(v), "elevenlabs");
  assert.equal(backendProviderFor({ id: "en-US-Chirp3-HD-Aoede", provider: "google" }), "google");
  assert.equal(backendProviderFor(undefined), "google", "unknown voice: the old default");
});

test("a failed first build shows its message and keeps the standard voices; the list retries on its own", () => {
  const hook = fs.readFileSync(new URL("../src/hooks/useVoiceoverEngine.js", import.meta.url), "utf8");
  assert.match(hook, /data\?\.error/);
  assert.match(hook, /setPremiumVoicesError\(data\.error\)/);
  assert.match(hook, /60000/, "retries after a minute");
});

test("the panel: favourites ask the server for every favourite, and the chosen voice survives a new search", () => {
  const panel = fs.readFileSync(new URL("../src/components/VoiceOverPanel.jsx", import.meta.url), "utf8");
  assert.match(panel, /ids: favoriteLibraryIds/);
  assert.match(panel, /resolveSelectedVoice\(/);
  assert.match(panel, /pinVoice\(/);
  assert.match(panel, /applyVoiceToReel\(selectedVoiceId, voiceTier, \[selectedSceneIndex\], selectedVoice\)/);
  assert.match(panel, /matchesVoiceSearch\(/);
  assert.doesNotMatch(panel, /setSelectedVoiceId\(filteredVoices\[0\]\.id\)[\s\S]{0,40}\}, \[filteredVoices, selectedVoiceId\]\)/, "no more reset-to-first when the list changes");
});

test("the recording help text is true: it says where earlier recordings are, and what can be dropped on the track", () => {
  const panel = fs.readFileSync(new URL("../src/components/VoiceOverPanel.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(panel, /drop a recording from the Library/i, "recordings made here are not in the Library");
  assert.match(panel, /Earlier recordings/);
  assert.match(panel, /audio from the Library/i);
});

test("the chosen voice object reaches the code that asks the server (it was undefined there once)", () => {
  const hook = fs.readFileSync(new URL("../src/hooks/useVoiceoverEngine.js", import.meta.url), "utf8");
  assert.match(hook, /regenerateVoiceovers = async \(\{[^}]*voiceObj = null[^}]*\}\)/, "regenerateVoiceovers takes it");
  assert.match(hook, /applyVoiceToReel = async \(voiceId, tier, targetIndexes, voiceObj = null\)/);
  assert.match(hook, /await regenerateVoiceovers\(\{[^}]*voiceObj[^}]*\}\)/, "and applyVoiceToReel hands it on");
  // every use of voiceObj sits inside a function that declares it
  const fn = hook.slice(hook.indexOf("const regenerateVoiceovers"), hook.indexOf("const applyVoiceToReel"));
  assert.ok((fn.match(/voiceObj/g) || []).length >= 3);
});

test("favourites ask for the server's whole page (200), not the library's 60; a language/search request stays at 60", () => {
  assert.equal(qs(premiumVoicesUrl({ ids: ["a", "b"] })).limit, String(FAVOURITES_PAGE_SIZE));
  assert.equal(FAVOURITES_PAGE_SIZE, 200);
  assert.equal(qs(premiumVoicesUrl({ ids: ["a"], limit: 50 })).limit, "50", "an explicit limit still wins");
  assert.equal(qs(premiumVoicesUrl({ language: "es-ES" })).limit, String(PREMIUM_PAGE_SIZE));
});

test("Load more keeps the favourites filter: it sends the same ids and the offset", () => {
  const panel = fs.readFileSync(new URL("../src/components/VoiceOverPanel.jsx", import.meta.url), "utf8");
  assert.match(panel, /showFavOnly\s*\?\s*\{\s*ids: favoriteLibraryIds/, "Load more passes ids while Favourites only is on");
});

import { accentOptions, VOICE_GENDERS } from "../src/utils/voiceAccents.js";

test("gender choices are always Female, Male and Neutral, whatever voices are on screen", () => {
  assert.deepEqual(VOICE_GENDERS, ["female", "male", "neutral"]);
});

test("accent: the library request carries the accent, and 'all' is no filter", () => {
  assert.equal(qs(premiumVoicesUrl({ language: "en-GB", accent: "cockney" })).accent, "cockney");
  assert.equal(qs(premiumVoicesUrl({ language: "en-GB", accent: "all" })).accent, undefined);
});

test("accent: English (US) lists American accents only, English (UK) the British ones", () => {
  const seen = ["american", "en-cockney", "british", "indian", "swedish", "en-US", "us midwest", "australian", "polish", "slovak"];
  assert.deepEqual(accentOptions("en-US", seen), ["american", "en-US", "us midwest"]);
  assert.deepEqual(accentOptions("en-GB", seen), ["british", "en-cockney"]);
});

test("accent: other languages keep the accents their voices have, and a chosen accent never vanishes", () => {
  assert.deepEqual(accentOptions("fr-FR", ["quebec", "", "french"]), ["french", "quebec"]);
  assert.deepEqual(accentOptions("en-US", ["american"], "indian"), ["american"], "an accent outside the region drops out");
  assert.deepEqual(accentOptions("fr-FR", [], "quebec"), ["quebec"]);
});
