// Pure logic for the Publish page's "Publishing to" panel (no React, so plain
// `node --test` can cover it). The server decides what a brand's own
// connection is (GET /api/social/destinations); this only chooses what to show
// and what to send.
//
//  - A reel opened with ?reelId= preselects that reel's brand.
//  - Each selected platform shows the brand's own connection, or the one the
//    user picked for THIS publish only (an override). Overrides are never saved
//    on the brand and are cleared after a publish.
//  - Publishing sends socialAccountId (LinkedIn/TikTok/Instagram) or
//    youtubeTokenId (YouTube) only when an override is set.

export const PLATFORM_LABELS = { youtube: "YouTube", linkedin: "LinkedIn", tiktok: "TikTok", instagram: "Instagram" };

// Which brand Publish opens with.
// reelBrandId: the reel's own brand (from /api/reels/for-publish), only used
// when the user arrived with ?reelId=. Falls back to the default brand, then
// the first brand, then null.
export function pickInitialBrandId({ brands = [], reelBrandId = null, arrivedWithReel = false }) {
  if (arrivedWithReel && reelBrandId && brands.some((b) => b.id === reelBrandId)) return reelBrandId;
  const def = brands.find((b) => b.is_default) || brands[0];
  return def ? def.id : null;
}

// A picked reel belongs to another brand than the one selected -> { id, label }.
export function reelBrandHint({ project, selectedBrandId, brands = [] }) {
  const id = project?.brand_id || null;
  if (!id || id === selectedBrandId) return null;
  const b = brands.find((x) => x.id === id);
  return b ? { id, label: b.brand_label || "Unnamed" } : null;
}

const own = (dest, platform) => dest?.platforms?.[platform]?.own || null;
const others = (dest, platform) => dest?.platforms?.[platform]?.others || [];

// What this platform will use: the override if set, else the brand's own, else nothing.
export function effectiveDestination(platform, dest, overrides = {}) {
  const o = overrides[platform];
  if (o) return { state: "override", item: o };
  const mine = own(dest, platform);
  return mine ? { state: "own", item: mine } : { state: "none", item: null };
}

// accounts[platform] = label for every platform that will publish somewhere.
// (The page's older code only needs truthiness plus a label.)
export function connectedMap(dest, overrides = {}) {
  const out = {};
  for (const p of Object.keys(PLATFORM_LABELS)) {
    const e = effectiveDestination(p, dest, overrides);
    if (e.item) out[p] = e.item.label || "Connected";
  }
  return out;
}

// One line per selected platform for the "Publishing to" panel.
export function summaryLines({ selectedPlatforms = [], brandLabel = null, dest, overrides = {} }) {
  return selectedPlatforms.map((platform) => {
    const name = PLATFORM_LABELS[platform] || platform;
    const e = effectiveDestination(platform, dest, overrides);
    if (e.state === "none") {
      return { platform, state: "none", text: `${name}: Not connected${brandLabel ? ` for ${brandLabel}` : ""}`, label: null, note: null, canChoose: others(dest, platform).length > 0 };
    }
    const label = e.item.label || "Connected";
    if (e.state === "override") {
      const where = e.item.brand_label ? ` (from ${e.item.brand_label})` : e.item.brand_id ? "" : " (account level)";
      return { platform, state: "override", text: `${name}: ${label}`, label, note: `This post only${where}`, canChoose: true };
    }
    return { platform, state: "own", text: `${name}: ${label}`, label, note: null, canChoose: others(dest, platform).length > 0 };
  });
}

// The list behind "Change": the brand's own connection first (when it exists),
// then the others, each with the brand it belongs to.
export function choiceList({ platform, dest, overrides = {} }) {
  const o = overrides[platform] || null;
  const mine = own(dest, platform);
  const rows = [];
  if (mine) rows.push({ ...mine, isOwn: true, selected: !o, caption: "This brand's account" });
  for (const x of others(dest, platform)) {
    rows.push({ ...x, isOwn: false, selected: !!o && o.id === x.id, caption: x.brand_label ? `Brand: ${x.brand_label}` : "Account level (no brand)" });
  }
  return rows;
}

// Apply a choice: choosing the brand's own connection clears the override.
export function chooseDestination({ platform, choice, overrides = {} }) {
  const next = { ...overrides };
  if (!choice || choice.isOwn) delete next[platform];
  else next[platform] = { id: choice.id, kind: choice.kind, label: choice.label, brand_id: choice.brand_id ?? null, brand_label: choice.brand_label ?? null };
  return next;
}

// The override fields to add to a /api/publish/now or /schedule body.
export function overrideFields(platform, overrides = {}) {
  const o = overrides[platform];
  if (!o) return {};
  return platform === "youtube" ? { youtubeTokenId: o.id } : { socialAccountId: o.id };
}

// TikTok's creator-info / publish-status endpoints take the override as a query param.
export function tiktokQuery({ brandId = null, overrides = {} }) {
  const p = new URLSearchParams();
  if (brandId) p.set("brand_id", brandId);
  if (overrides.tiktok) p.set("social_account_id", overrides.tiktok.id);
  const s = p.toString();
  return s ? `?${s}` : "";
}

// Platforms selected that have nowhere to publish (no own connection, no override).
export function platformsWithoutDestination({ selectedPlatforms = [], dest, overrides = {} }) {
  return selectedPlatforms.filter((p) => effectiveDestination(p, dest, overrides).state === "none");
}

// A failed publish -> text for the user. The server's NOT_CONNECTED_FOR_BRAND
// message already names the platform and brand; other errors pass through.
export function describePublishError(data, fallback = "Publish failed") {
  if (data?.code === "NOT_CONNECTED_FOR_BRAND" || data?.code === "AMBIGUOUS_CONNECTION" || data?.code === "DESTINATION_NOT_YOURS") return data.error;
  return data?.error || fallback;
}

// Re-select state after a brand change or a finished publish.
export function clearOverrides() { return {}; }

// Nickname draft -> what the server will accept (trim, 60 chars). "" clears it.
export function cleanNicknameDraft(v) {
  return String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 60);
}
