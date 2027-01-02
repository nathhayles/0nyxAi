import { creditErrorMessage } from "./creditErrors.js";

const FAILED = "We couldn't analyse your script, so no reel was made. Please press Generate again.";

// POST /api/analyse. Every failure throws with a message for the page: carrying
// on without an analysis splits the raw script, and headings get read aloud.
export async function requestAnalysis(body, token) {
  let res;
  try {
    res = await fetch("/api/analyse", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
  } catch (err) {
    console.warn("[requestAnalysis] network error:", err);
    throw new Error("We couldn't reach the server, so no reel was made. Check your connection, then press Generate again.");
  }
  const data = await res.json().catch(() => null);
  if (res.ok && data?.scenes?.length) return data;

  console.warn("[requestAnalysis] failed:", res.status, data);
  const credit = creditErrorMessage(res.status, data);
  if (credit) throw new Error(credit);
  if (res.status === 401) throw new Error("Your session has expired. Please sign in again.");
  throw new Error(`${FAILED} (Error ${res.status})`);
}
