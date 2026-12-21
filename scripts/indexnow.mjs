// Tells Bing (and the other IndexNow search engines: Yandex, Naver, Seznam; Google does not use IndexNow) that
// pages have changed, so they are crawled in minutes rather than whenever the crawler next comes round.
//
//   npm run indexnow                      submit every URL in the live sitemap
//   npm run indexnow -- /pricing /learn   submit just those pages (paths or full URLs)
//   npm run indexnow -- --dry-run         show what would be sent, send nothing
//
// Run it by hand AFTER a deploy (it reads the live site). It is not part of `npm run build`, so a build never makes
// an outside call. The key file public/<KEY>.txt (contents = the key) must be live: it is how IndexNow checks that
// we own the site, and this script refuses to send if the live file is missing or does not match.

import { fileURLToPath } from "url";

export const SITE = "https://onyx-reelz.com";
export const HOST = "onyx-reelz.com";
export const KEY = "1a1b884fd21bb6b9bebc94572a6542f0";
export const KEY_LOCATION = `${SITE}/${KEY}.txt`;
export const ENDPOINT = "https://api.indexnow.org/indexnow";
export const MAX_URLS = 10000; // IndexNow's limit per request

// The <loc> addresses in a sitemap, in order, without repeats.
export function parseSitemap(xml) {
  const out = [];
  for (const m of String(xml).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
    const u = m[1].replace(/&amp;/g, "&");
    if (!out.includes(u)) out.push(u);
  }
  return out;
}

// Paths ("/pricing") and full URLs both become full URLs on our own host; anything on another host is dropped,
// because IndexNow only accepts URLs of the host the key belongs to.
export function normaliseUrls(list) {
  const out = [];
  for (const raw of list) {
    let u;
    try { u = new URL(String(raw).trim(), SITE); } catch { continue; }
    if (u.protocol !== "https:" || u.hostname !== HOST) continue;
    u.hash = "";
    const s = u.toString();
    if (!out.includes(s)) out.push(s);
  }
  return out;
}

export function buildPayload(urls) {
  return { host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList: urls.slice(0, MAX_URLS) };
}

async function main(argv) {
  const dry = argv.includes("--dry-run");
  const given = argv.filter((a) => !a.startsWith("--"));

  // 1. The key file must be live and say exactly the key.
  const keyRes = await fetch(KEY_LOCATION);
  const keyText = keyRes.ok ? (await keyRes.text()).trim() : "";
  if (keyText !== KEY) {
    console.error(`IndexNow key file is not live at ${KEY_LOCATION} (got ${keyRes.status}). Deploy it first; nothing sent.`);
    return 1;
  }

  // 2. Which pages: the ones named, else the whole live sitemap.
  let urls;
  if (given.length) urls = normaliseUrls(given);
  else {
    const sm = await fetch(`${SITE}/sitemap.xml`);
    if (!sm.ok) { console.error(`Could not read ${SITE}/sitemap.xml (${sm.status}); nothing sent.`); return 1; }
    urls = normaliseUrls(parseSitemap(await sm.text()));
  }
  if (!urls.length) { console.error("No URLs to submit."); return 1; }

  if (dry) { console.log(`Dry run: would submit ${urls.length} URL(s) to ${ENDPOINT}:\n${urls.join("\n")}`); return 0; }

  // 3. Submit. 200 = received; 202 = received, key check still pending: both are success.
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(buildPayload(urls)),
  });
  if (res.status === 200 || res.status === 202) { console.log(`IndexNow accepted ${urls.length} URL(s) (HTTP ${res.status}).`); return 0; }
  console.error(`IndexNow refused the submission (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
  return 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.error("IndexNow failed:", e.message); process.exit(1); });
}
