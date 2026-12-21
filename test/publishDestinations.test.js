import { test } from "node:test";
import assert from "node:assert/strict";
import {
  pickInitialBrandId, reelBrandHint, effectiveDestination, connectedMap, summaryLines, choiceList,
  chooseDestination, overrideFields, tiktokQuery, platformsWithoutDestination, describePublishError, cleanNicknameDraft,
} from "../src/utils/publishDestinations.js";

const A = "brand-a", B = "brand-b", C = "brand-c";
const brands = [{ id: A, brand_label: "Onyx", is_default: true }, { id: B, brand_label: "Side Hustle" }, { id: C, brand_label: "Empty" }];
const item = (id, kind, label, brand_id, brand_label) => ({ id, kind, label, nickname: null, brand_id, brand_label });
// Destinations for brand A
const destA = {
  brand: { id: A, label: "Onyx" },
  platforms: {
    youtube: { own: item("yt-a", "youtube", "Onyx Channel", A, "Onyx"), others: [item("yt-b", "youtube", "Side channel", B, "Side Hustle")] },
    linkedin: { own: item("li-a", "social", "Nathan A", A, "Onyx"), others: [item("li-null", "social", "Account level", null, null)] },
    tiktok: { own: null, others: [item("tt-b", "social", "Connected", B, "Side Hustle")] },
    instagram: { own: null, others: [] },
  },
};

test("preselect: a reel opened with ?reelId= opens in its own brand", () => {
  assert.equal(pickInitialBrandId({ brands, reelBrandId: B, arrivedWithReel: true }), B);
});
test("preselect: no reel brand, unknown brand, or not arrived with a reel -> the default brand", () => {
  assert.equal(pickInitialBrandId({ brands, reelBrandId: null, arrivedWithReel: true }), A);
  assert.equal(pickInitialBrandId({ brands, reelBrandId: "gone", arrivedWithReel: true }), A);
  assert.equal(pickInitialBrandId({ brands, reelBrandId: B, arrivedWithReel: false }), A);
});
test("preselect: no default flag -> first brand; no brands -> null", () => {
  assert.equal(pickInitialBrandId({ brands: [{ id: "x" }, { id: "y" }] }), "x");
  assert.equal(pickInitialBrandId({ brands: [] }), null);
});

test("a picked reel from another brand gives a hint to switch; same brand or unknown gives none", () => {
  assert.deepEqual(reelBrandHint({ project: { brand_id: B }, selectedBrandId: A, brands }), { id: B, label: "Side Hustle" });
  assert.equal(reelBrandHint({ project: { brand_id: A }, selectedBrandId: A, brands }), null);
  assert.equal(reelBrandHint({ project: { brand_id: null }, selectedBrandId: A, brands }), null);
  assert.equal(reelBrandHint({ project: { brand_id: "gone" }, selectedBrandId: A, brands }), null);
});

test("summary: the brand's own connections read 'Platform: label'", () => {
  const lines = summaryLines({ selectedPlatforms: ["youtube", "linkedin"], brandLabel: "Onyx", dest: destA });
  assert.deepEqual(lines.map((l) => l.text), ["YouTube: Onyx Channel", "LinkedIn: Nathan A"]);
  assert.deepEqual(lines.map((l) => l.state), ["own", "own"]);
  assert.equal(lines[0].canChoose, true);
});

test("summary: not connected names the brand and says whether another account could be used", () => {
  const [tt, ig] = summaryLines({ selectedPlatforms: ["tiktok", "instagram"], brandLabel: "Onyx", dest: destA });
  assert.equal(tt.text, "TikTok: Not connected for Onyx");
  assert.equal(tt.state, "none");
  assert.equal(tt.canChoose, true);
  assert.equal(ig.text, "Instagram: Not connected for Onyx");
  assert.equal(ig.canChoose, false);
});

test("summary: no brand selected still reads sensibly", () => {
  const [l] = summaryLines({ selectedPlatforms: ["tiktok"], brandLabel: null, dest: destA });
  assert.equal(l.text, "TikTok: Not connected");
});

test("override: the picked account is shown, marked 'This post only', with the brand it comes from", () => {
  const overrides = chooseDestination({ platform: "youtube", choice: { ...destA.platforms.youtube.others[0], isOwn: false }, overrides: {} });
  const [l] = summaryLines({ selectedPlatforms: ["youtube"], brandLabel: "Onyx", dest: destA, overrides });
  assert.equal(l.text, "YouTube: Side channel");
  assert.equal(l.state, "override");
  assert.equal(l.note, "This post only (from Side Hustle)");
});

test("override from an account-level connection says so", () => {
  const overrides = chooseDestination({ platform: "linkedin", choice: { ...destA.platforms.linkedin.others[0], isOwn: false } });
  const [l] = summaryLines({ selectedPlatforms: ["linkedin"], brandLabel: "Onyx", dest: destA, overrides });
  assert.equal(l.note, "This post only (account level)");
});

test("override makes a not-connected platform publishable; choosing the brand's own clears it", () => {
  let overrides = chooseDestination({ platform: "tiktok", choice: { ...destA.platforms.tiktok.others[0], isOwn: false } });
  assert.deepEqual(platformsWithoutDestination({ selectedPlatforms: ["tiktok", "instagram"], dest: destA, overrides }), ["instagram"]);
  assert.equal(connectedMap(destA, overrides).tiktok, "Connected");
  overrides = chooseDestination({ platform: "tiktok", choice: null, overrides });
  assert.deepEqual(platformsWithoutDestination({ selectedPlatforms: ["tiktok"], dest: destA, overrides }), ["tiktok"]);
  overrides = chooseDestination({ platform: "youtube", choice: { ...destA.platforms.youtube.own, isOwn: true }, overrides: { youtube: { id: "yt-b" } } });
  assert.equal(overrides.youtube, undefined);
});

test("choice list: the brand's own first (selected unless overridden), then others with their brand", () => {
  const list = choiceList({ platform: "youtube", dest: destA });
  assert.deepEqual(list.map((r) => [r.id, r.selected, r.caption]), [["yt-a", true, "This brand's account"], ["yt-b", false, "Brand: Side Hustle"]]);
  const picked = choiceList({ platform: "linkedin", dest: destA, overrides: { linkedin: { id: "li-null" } } });
  assert.deepEqual(picked.map((r) => [r.id, r.selected, r.caption]), [["li-a", false, "This brand's account"], ["li-null", true, "Account level (no brand)"]]);
  assert.deepEqual(choiceList({ platform: "tiktok", dest: destA }).map((r) => r.id), ["tt-b"]);
});

test("override payload: nothing without an override; socialAccountId for social platforms; youtubeTokenId for YouTube", () => {
  assert.deepEqual(overrideFields("youtube", {}), {});
  assert.deepEqual(overrideFields("linkedin", { linkedin: { id: "li-null" } }), { socialAccountId: "li-null" });
  assert.deepEqual(overrideFields("tiktok", { tiktok: { id: "tt-b" } }), { socialAccountId: "tt-b" });
  assert.deepEqual(overrideFields("youtube", { youtube: { id: "yt-b" } }), { youtubeTokenId: "yt-b" });
  assert.deepEqual(overrideFields("youtube", { linkedin: { id: "x" } }), {});
});

test("an override never leaks into another platform's payload", () => {
  const o = { youtube: { id: "yt-b" } };
  assert.deepEqual(overrideFields("linkedin", o), {});
});

test("tiktok query carries the brand and, only when overridden, the account", () => {
  assert.equal(tiktokQuery({ brandId: null, overrides: {} }), "");
  assert.equal(tiktokQuery({ brandId: A, overrides: {} }), `?brand_id=${A}`);
  assert.equal(tiktokQuery({ brandId: A, overrides: { tiktok: { id: "tt-b" } } }), `?brand_id=${A}&social_account_id=tt-b`);
});

test("server errors: NOT_CONNECTED_FOR_BRAND keeps the server's message naming platform and brand", () => {
  const msg = 'TikTok isn\'t connected for the brand "Onyx". Connect it for this brand, or choose another account for this publish.';
  assert.equal(describePublishError({ code: "NOT_CONNECTED_FOR_BRAND", error: msg }), msg);
  assert.equal(describePublishError({ error: "boom" }), "boom");
  assert.equal(describePublishError({}), "Publish failed");
});

test("effectiveDestination: own -> override -> none", () => {
  assert.equal(effectiveDestination("youtube", destA, {}).state, "own");
  assert.equal(effectiveDestination("youtube", destA, { youtube: { id: "yt-b", label: "x" } }).state, "override");
  assert.equal(effectiveDestination("instagram", destA, {}).state, "none");
  assert.equal(effectiveDestination("youtube", null, {}).state, "none"); // destinations not loaded yet
});

test("nickname draft is trimmed, stripped of control characters and cut to 60", () => {
  assert.equal(cleanNicknameDraft("  My TikTok \n"), "My TikTok");
  assert.equal(cleanNicknameDraft("x".repeat(100)).length, 60);
  assert.equal(cleanNicknameDraft(null), "");
});
