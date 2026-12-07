// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AMBASSADOR_PRO_VIDEO_MODELS, AMBASSADOR_RATIOS, isAmbassador, ambassadorFeatures,
  isFreeVideoModel, filterRatios, defaultRatio, isChirp3HdVoice, isVoiceFreeForAmbassador, premiumVoiceCredits,
  isPremiumVoice, ambassadorErrorMessage, ambassadorUsageSummary,
} from "../src/utils/ambassador.js";
import { creditErrorMessage } from "../src/utils/creditErrors.js";
import { CREATE_RATIO_OPTIONS } from "../src/data/createRatios.js";

const LIMITED = { ambassador: true, tier: "limited", monthly_cap: 200, spent_this_month: 40, cap_remaining: 160, vo_minutes_quota: 200, vo_minutes_used: 12.34, vo_minutes_remaining: 187.66 };
const PRO = { ...LIMITED, tier: "pro" };
const MODELS = ["wan-2.5", "wan-2.7", "kling-2.6-pro", "veo-3", "seedance-1-pro", "vidu-q3-pro", "vidu-q3-turbo", "seedance-2.5"];

test("stays in step with the backend's allowed models and ad ratios", () => {
  assert.deepEqual([...AMBASSADOR_PRO_VIDEO_MODELS], ["seedance-1-pro", "wan-2.5", "vidu-q3-turbo"]);
  assert.deepEqual([...AMBASSADOR_RATIOS], ["9:16", "16:9", "1:1", "4:5"]);
});

test("normal accounts: everything on, nothing filtered", () => {
  assert.equal(isAmbassador(null), false);
  assert.equal(isAmbassador({ ambassador: false }), false);
  assert.ok(Object.values(ambassadorFeatures(null)).every(Boolean));
  assert.ok(MODELS.every((m) => !isFreeVideoModel(m, null)), "no 'Free for you' labels");
  assert.deepEqual(filterRatios(["9:16", "4:3", "21:9"], null), ["9:16", "4:3", "21:9"]);
  assert.equal(defaultRatio("4:3", null), "4:3");
});

test("ambassadors (both tiers): every feature shown except Trim (it could cut the export ad)", () => {
  for (const amb of [LIMITED, PRO]) {
    const f = ambassadorFeatures(amb);
    assert.equal(f.trim, false);
    for (const [k, v] of Object.entries(f)) if (k !== "trim") assert.equal(v, true, k);
  }
});

test("video models: all offered; Pro's three are free for them, Limited has none free", () => {
  assert.deepEqual(MODELS.filter((m) => isFreeVideoModel(m, PRO)), ["wan-2.5", "seedance-1-pro", "vidu-q3-turbo"]);
  assert.deepEqual(MODELS.filter((m) => isFreeVideoModel(m, LIMITED)), []);
});

test("ratios: ambassadors get 9:16, 16:9, 1:1 and 4:5 only", () => {
  const opts = ["9:16", "16:9", "1:1", "4:3", "3:4", "21:9", "4:5"].map((id) => ({ id }));
  assert.deepEqual(filterRatios(opts, LIMITED, "id").map((r) => r.id), ["9:16", "16:9", "1:1", "4:5"]);
  assert.deepEqual(filterRatios(["4:3", "1:1"], PRO), ["1:1"]);
  assert.equal(defaultRatio("21:9", PRO), "9:16");
  assert.equal(defaultRatio("4:5", PRO), "4:5");
});

test("premium voices: same rule as the backend", () => {
  assert.equal(isPremiumVoice("openai", "nova"), false);
  assert.equal(isPremiumVoice("google", "en-US-Wavenet-C"), false);
  assert.equal(isPremiumVoice("google", "en-GB-Standard-A"), false);
  assert.equal(isPremiumVoice("google", "en-US-Chirp3-HD-Aoede"), true);
  assert.equal(isPremiumVoice("elevenlabs", "abc"), true);
  assert.equal(isPremiumVoice("something", "x"), true);
});

test("ambassador refusals get their own messages", () => {
  assert.match(ambassadorErrorMessage({ code: "AMBASSADOR_NOT_ALLOWED" }), /carries an ad/);
  assert.equal(ambassadorErrorMessage({ code: "AMBASSADOR_CAP_REACHED", spent: 198, cap: 200 }), "You've reached this month's ambassador limit of 200 credits. It resets on the 1st (UTC).");
  assert.equal(ambassadorErrorMessage({ code: "AMBASSADOR_CAP_REACHED" }), "You've reached this month's ambassador limit. It resets on the 1st (UTC).");
  assert.match(ambassadorErrorMessage({ code: "AMBASSADOR_VO_MINUTES_REACHED" }), /voiceover minutes/);
  assert.match(ambassadorErrorMessage({ code: "AMBASSADOR_RATIO_NOT_SUPPORTED" }), /9:16, 16:9, 1:1 and 4:5/);
  assert.equal(ambassadorErrorMessage({ code: "INSUFFICIENT_CREDITS" }), null);
  assert.equal(ambassadorErrorMessage(null), null);
});

test("creditErrorMessage shows ambassador messages for their 403s", () => {
  assert.match(creditErrorMessage(403, { error: "x", code: "AMBASSADOR_NOT_ALLOWED" }), /ambassador exports/);
  assert.match(creditErrorMessage(403, { code: "AMBASSADOR_CAP_REACHED", cap: 200 }), /limit of 200 credits/);
  assert.match(creditErrorMessage(403, { code: "AMBASSADOR_VO_MINUTES_REACHED" }), /voiceover minutes/);
  // Other 403s are still not credit errors.
  assert.equal(creditErrorMessage(403, { error: "Forbidden" }), null);
});

test("usage summary for the badge", () => {
  assert.equal(ambassadorUsageSummary(null), null);
  assert.deepEqual(ambassadorUsageSummary(PRO), { tierLabel: "Pro", spent: 40, cap: 200, capRemaining: 160, voUsed: 12.3, voQuota: 200, voRemaining: 187.7 });
});

test("Create's aspect-ratio picker: ambassadors only see exportable ratios", () => {
  // Normal accounts: the full list, unchanged.
  assert.equal(filterRatios(CREATE_RATIO_OPTIONS, null), CREATE_RATIO_OPTIONS);
  for (const amb of [LIMITED, PRO]) {
    const shown = filterRatios(CREATE_RATIO_OPTIONS, amb).map((o) => o.value);
    assert.ok(shown.length > 0);
    assert.ok(shown.every((r) => AMBASSADOR_RATIOS.includes(r)), shown.join(","));
    assert.deepEqual(shown, CREATE_RATIO_OPTIONS.map((o) => o.value).filter((r) => AMBASSADOR_RATIOS.includes(r)));
  }
  // If a non-exportable ratio is ever added to Create, ambassadors don't get it.
  const extended = [...CREATE_RATIO_OPTIONS, { value: "21:9", label: "21:9" }, { value: "4:3", label: "4:3" }];
  assert.deepEqual(filterRatios(extended, PRO).map((o) => o.value), ["16:9", "9:16", "1:1"]);
  assert.equal(filterRatios(extended, null).length, 5);
});

test("voices: free for ambassadors = Standard (both tiers) + Chirp 3 HD (Pro); nothing is locked", () => {
  for (const amb of [LIMITED, PRO]) {
    assert.equal(isVoiceFreeForAmbassador("google", "en-US-Wavenet-D", amb), true);
    assert.equal(isVoiceFreeForAmbassador("openai", "nova", amb), true);
    assert.equal(isVoiceFreeForAmbassador("elevenlabs", "21m00Tcm4TlvDq8ikWAM", amb), false); // paid, normal price
    assert.equal(isVoiceFreeForAmbassador("google", "en-US-Studio-O", amb), false);
    assert.equal(ambassadorFeatures(amb).premiumVoices, true);
  }
  assert.equal(isVoiceFreeForAmbassador("google", "en-US-Chirp3-HD-Aoede", PRO), true);
  assert.equal(isVoiceFreeForAmbassador("google", "en-US-Chirp3-HD-Aoede", LIMITED), false);
  assert.equal(isChirp3HdVoice("google", "en-US-Chirp3-HD-Aoede-Extra"), false);
  assert.equal(isChirp3HdVoice("elevenlabs", "en-US-Chirp3-HD-Aoede"), false);
});

test("non-ambassadors: no 'Free for you' voices, everything shown", () => {
  assert.equal(isVoiceFreeForAmbassador("google", "en-US-Wavenet-D", null), false);
  assert.equal(ambassadorFeatures(null).premiumVoices, true);
});

test("premium voice price shown before use matches the backend (1.5 credits / 100 chars, rounded up)", () => {
  assert.equal(premiumVoiceCredits(0), 0);
  assert.equal(premiumVoiceCredits(1), 1);
  assert.equal(premiumVoiceCredits(200), 3);
  assert.equal(premiumVoiceCredits(780), 12);
});
