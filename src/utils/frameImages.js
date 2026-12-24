// Start / end frame notices. The server enforces the same rules before any
// credits are taken (backend lib/frameChecks.js); these say so earlier.

// -> why this image is outside the model's limits, or null.
export function shapeProblem(limits, size) {
  if (!limits || !size?.width || !size?.height) return null;
  const { width, height } = size;
  if (width < limits.minSide || height < limits.minSide) return "is too small";
  if (width / height > limits.maxAspect) return "is too wide";
  if (width / height < limits.minAspect) return "is too tall";
  return null;
}

// True when the end frame would be dropped for want of a start image. Kling
// with a tagged character supplies its own.
export function endFrameNeedsStart({ model, endUrl, startUrl, continues, tagged }) {
  if (!String(endUrl || "").trim()) return false;
  if (String(startUrl || "").trim() || continues) return false;
  return !(model === "kling-2.6-pro" && tagged);
}

// "Kling v3 Pro and HappyWan", from the capability list.
export function logoModelNames(capabilities) {
  const names = Object.values(capabilities || {}).filter((m) => m.supportsAddLogo && !m.pickerHidden).map((m) => m.label);
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

export async function fitImage({ headers, file, imageUrl, ratio, background = "auto", padding, preview = false, fetchImpl = fetch }) {
  const form = new FormData();
  if (file) form.append("image", file);
  else form.append("imageUrl", imageUrl);
  form.append("ratio", ratio);
  form.append("background", background);
  if (padding !== undefined) form.append("padding", String(padding));
  if (preview) form.append("preview", "1");
  const res = await fetchImpl("/api/media/fit-image", { method: "POST", headers, body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Couldn't prepare that image. Please try again.");
  return data;
}
