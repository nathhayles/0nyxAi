// The safety rules of the daily live-site check (daily-check.mjs).
export const TITLE_PREFIX = "Daily check";

// Anything that only reads is allowed. Of the requests that change something, only these:
// signing in, this check's own project, and the price estimates. Everything else is blocked
// in the browser, so the check cannot generate or buy even if the page tries.
export function allowed({ method, url }, site) {
  if (["GET", "HEAD", "OPTIONS"].includes(method)) return true;
  const u = new URL(url);
  if (method === "POST" && /^\/auth\/v1\/(token|logout)$/.test(u.pathname)) return true;
  if (u.origin !== new URL(site).origin) return false;
  const p = u.pathname;
  if (method === "POST") return ["/api/reels", "/api/kling/estimate-scenes", "/api/presenter/estimate", "/api/client-errors"].includes(p);
  if (method === "PUT" || method === "DELETE") return /^\/api\/reels\/[\w-]+$/.test(p);
  return false;
}

export function assertZeroBalance(body) {
  if (body?.balance !== 0) {
    throw new Error(`the test account's balance is not zero (${Number(body?.balance)}), so nothing else was done`);
  }
}

export function safeMessage(error, secrets = []) {
  let text = String(error?.message || error).split("\nCall log:")[0];
  for (const s of secrets) if (s) text = text.split(s).join("[hidden]");
  return text.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]").replace(/\beyJ[\w.-]+/g, "[token]").replace(/\s+/g, " ").trim().slice(0, 300);
}

export const leftovers = (reels) => (Array.isArray(reels) ? reels : []).filter((r) => String(r?.title || "").startsWith(TITLE_PREFIX));
