// CSS object-position for a preview element, matching the export's crop
// (backend routes/render.js scaleFilter): focalPoint {x,y}, each 0-1, picks
// where the "fill" crop window sits. Centre when nothing is cropped or the
// scene has no usable focalPoint.
export function previewObjectPosition(scene, objectFit) {
  const fp = scene?.focalPoint;
  if (objectFit !== "cover" || typeof fp?.x !== "number" || typeof fp?.y !== "number") {
    return "50% 50%";
  }
  const pct = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) * 100 : 50);
  return `${pct(fp.x)}% ${pct(fp.y)}%`;
}
