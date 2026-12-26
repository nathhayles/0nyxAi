// What "Generate Reel" on the Create page will cost, and the Auto review
// request. Kept out of the page so it can be tested with `node --test`.
import { ANALYSE_SCRIPT } from "../data/creditPrices.js";

// The script analysis is charged before any scene, in every mode.
export const withAnalysisFee = (sceneCredits) => (sceneCredits === null ? null : sceneCredits + ANALYSE_SCRIPT);

// Veo 3.1 with a character reference always makes an 8s clip; the server marks
// those scenes with referenceSeconds.
export const referenceNote = (seconds) => `${seconds} seconds (Veo reference mode)`;

const referenceLine = (count) => (count ? `${count} scene${count > 1 ? "s are" : " is"} ${referenceNote(8)}.` : "");

// The question asked before charging a reel that has no review screen, or null
// when there is nothing the user hasn't already seen.
export function reviewConfirmText({ total, estimatedCredits, cappedAt, longestSeconds, longLimit, referenceScenes, modelLabel }) {
  const long = longestSeconds > longLimit;
  if (!cappedAt && !long && !referenceScenes && total === estimatedCredits) return null;
  return [
    cappedAt && `This reel is capped at ${cappedAt} scenes.`,
    long && `The longest scene runs about ${Math.round(longestSeconds)}s.`,
    referenceLine(referenceScenes),
    `It will cost ${total} credits with ${modelLabel}.`,
    `The ${ANALYSE_SCRIPT}-credit script analysis is separate and already charged.`,
    "",
    "Generate it?",
  ].filter((line) => line || line === "").join("\n");
}

const NOT_AGAIN = "Not charged again while the script and settings stay the same.";

export function createCost({ mode, isAuto, hasScript, sceneCredits, approximate = false, upTo = false, referenceScenes = 0 }) {
  const say = (value, detail = "") => ({ headline: `AI Credits Needed: ${value}`, detail });
  if (!hasScript) return say(0);
  if (mode !== "ai") return say(ANALYSE_SCRIPT, `For script analysis. ${NOT_AGAIN}`);
  if (isAuto) return say(`${ANALYSE_SCRIPT} now, scenes priced in the review step`, `The ${ANALYSE_SCRIPT} is for script analysis. ${NOT_AGAIN}`);
  if (sceneCredits === null) return say("working out…", `Includes ${ANALYSE_SCRIPT} for script analysis.`);
  const refs = referenceLine(referenceScenes);
  return say(
    `${upTo ? "up to " : approximate ? "about " : ""}${withAnalysisFee(sceneCredits)}`,
    `${upTo ? "Up to " : ""}${sceneCredits} for scenes + ${ANALYSE_SCRIPT} for script analysis. The analysis is not charged again while the script and settings stay the same.${refs ? ` ${upTo ? "Up to " : ""}${refs}` : ""}`,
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
