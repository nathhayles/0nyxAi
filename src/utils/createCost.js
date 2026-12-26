// What "Generate Reel" on the Create page will cost, and the Auto review
// request. Kept out of the page so it can be tested with `node --test`.
import { ANALYSE_SCRIPT } from "../data/creditPrices.js";

// The script analysis is charged before any scene, in every mode.
export const withAnalysisFee = (sceneCredits) => (sceneCredits === null ? null : sceneCredits + ANALYSE_SCRIPT);

const NOT_AGAIN = "Not charged again while the script and settings stay the same.";

export function createCost({ mode, isAuto, hasScript, sceneCredits, approximate = false }) {
  const say = (value, detail = "") => ({ headline: `AI Credits Needed: ${value}`, detail });
  if (!hasScript) return say(0);
  if (mode !== "ai") return say(ANALYSE_SCRIPT, `For script analysis. ${NOT_AGAIN}`);
  if (isAuto) return say(`${ANALYSE_SCRIPT} now, scenes priced in the review step`, `The ${ANALYSE_SCRIPT} is for script analysis. ${NOT_AGAIN}`);
  if (sceneCredits === null) return say("working out…", `Includes ${ANALYSE_SCRIPT} for script analysis.`);
  return say(
    `${approximate ? "about " : ""}${withAnalysisFee(sceneCredits)}`,
    `${sceneCredits} for scenes + ${ANALYSE_SCRIPT} for script analysis. The analysis is not charged again while the script and settings stay the same.`,
  );
}

// The Auto review, priced by the server from the pipeline's own request body.
export async function fetchAutoPreview(fetchFn, token, klingBody, overrides) {
  const res = await fetchFn("/api/kling/preview-auto-model", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ ...klingBody, sceneModelOverrides: overrides }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.scenes) throw new Error(data?.error || "Couldn't compute auto model picks — try a specific model instead.");
  return data;
}

// What is sent to the pipeline after the review: it never charges more than
// expected_total.
export function autoSubmitBody(klingBody, { overrides, totalCost }) {
  return {
    ...klingBody,
    ...(overrides && Object.keys(overrides).length ? { sceneModelOverrides: overrides } : {}),
    expected_total: totalCost,
  };
}
