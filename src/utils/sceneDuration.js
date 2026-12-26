// The length a regenerate really produces: Generate sends scene.duration || 5
// and the server fits it to the model (routes/kling.js resolveDuration). The
// picker and the price use this, so neither shows a length that isn't made.
export const SENT_DEFAULT_SECONDS = 5;

export function effectiveSceneDuration(saved, spec) {
  const requested = Number(saved) || SENT_DEFAULT_SECONDS;
  if (!spec) return requested;
  if (spec.type === "discrete") {
    return spec.values.reduce((best, v) => (Math.abs(v - requested) < Math.abs(best - requested) ? v : best), spec.values[0]);
  }
  return Math.min(spec.max, Math.max(spec.min, Math.round(requested)));
}
