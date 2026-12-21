// Asks the server what an export of these scenes will cost: the same
// measurement and rules POST /api/render charges with (routes/render.js,
// POST /render/quote), so the figure shown is the figure charged. The client's
// own scene durations are never used: footage with no trim end, or narration
// longer than its scene, makes the export longer than `duration` says.
// -> { credits, seconds } or null when the server could not say.
export async function fetchRenderQuote(fetchFn, headers, scenes, renderMode = "download") {
  try {
    const res = await fetchFn("/api/render/quote", { method: "POST", headers, body: JSON.stringify({ scenes, renderMode }) });
    const data = await res.json().catch(() => null);
    if (!res.ok || !Number.isFinite(data?.credits)) return { error: data?.error || "Could not work out the price" };
    return { credits: data.credits, seconds: data.seconds };
  } catch {
    return { error: "Could not work out the price" };
  }
}
