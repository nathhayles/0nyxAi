// Calls to POST /api/beats/analyse (routes/beats.js). 1 credit per user per track; snapping the same track
// again is free. -> { ok: true, data } | { ok: false, error, code }
import { creditErrorMessage } from "./creditErrors.js";

export async function requestBeats(url, { fetchFn = fetch, getHeaders } = {}) {
  try {
    const headers = { "Content-Type": "application/json", ...(getHeaders ? await getHeaders() : {}) };
    const res = await fetchFn("/api/beats/analyse", { method: "POST", headers, body: JSON.stringify({ url }) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, data };
    const credit = creditErrorMessage(res.status, data);
    if (credit) return { ok: false, error: credit, code: data?.code || "INSUFFICIENT_CREDITS" };
    if (data?.code === "BEATS_BUSY") return { ok: false, error: "This track is already being analysed. Give it a few seconds.", code: data.code };
    if (data?.code === "BEATS_QUEUE_FULL") return { ok: false, error: "The beat analyser is busy right now. Please try again in a minute.", code: data.code };
    return { ok: false, error: data?.error || "Couldn't analyse this track. Please try again.", code: data?.code || "BEATS_FAILED" };
  } catch {
    return { ok: false, error: "Connection problem. Please check your connection and try again.", code: "NETWORK" };
  }
}

export async function fetchBeatsCost({ fetchFn = fetch, getHeaders } = {}) {
  try {
    const res = await fetchFn("/api/beats/cost", { headers: getHeaders ? await getHeaders() : {} });
    const data = await res.json();
    return Number(data?.credits) || 1;
  } catch {
    return 1;
  }
}

// A steadiness below this means the tempo is loose and some beats may be off.
export const LOOSE_STEADINESS = 0.6;
