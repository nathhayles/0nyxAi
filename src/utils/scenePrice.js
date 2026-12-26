// The editor's price for one scene: the request sent to
// POST /api/kling/estimate-scenes, built from the same inputs as Generate.
import { SENT_DEFAULT_SECONDS } from "./sceneDuration.js";

export const UNPRICED_TEXT = "couldn't be worked out";

export function sceneEstimateBody({ scene, model, aspectRatio, brandId, supportsRefs, supportsStartImage, supportsEndFrame, resolution, continueUrl }) {
  const sc = scene || {};
  const hasStartImage = !!(supportsStartImage && (sc.sourceImageUrl || "").trim());
  // continueUrl is null unless this scene continues from the previous one.
  const continues = !!continueUrl;
  const hasEndImage = !!(supportsEndFrame && sc.endImageUrl);
  return {
    scenes: [{
      text: [sc.stylePromptPrefix, sc.action || sc.narration].filter(Boolean).join(" "),
      model,
      duration: sc.duration || SENT_DEFAULT_SECONDS,
      resolution,
      reference_mode: supportsRefs ? (sc.referenceMode || null) : null,
      has_start_image: hasStartImage,
      continue_from_previous: continues,
      is_start_end: hasEndImage && (hasStartImage || continues),
    }],
    aspect_ratio: aspectRatio,
    brand_id: brandId || null,
    start_frame_model: sc.startFrameModel || null,
  };
}

// A saved price only counts for the inputs it was worked out from.
export function estimateFor(saved, key) {
  const current = saved.key === key;
  return { loading: !current, estimate: current ? saved.value : null };
}
