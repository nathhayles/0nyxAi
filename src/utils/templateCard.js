// A hook or end card: a finished title clip from Templates. Generating video "for" one would pay to replace it, so its
// scene offers no Generate. End cards added before they were marked are known by what every one of them has.
export function isTemplateCard(scene) {
  if (scene?.hookCard || scene?.endCard) return true;
  return scene?.label === "Template" && Math.abs(Number(scene?.duration) - 2.5) < 0.05 && /\/motion-templates\//.test(String(scene?.mediaUrl || scene?.url || ""));
}
