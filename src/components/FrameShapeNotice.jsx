import React, { useEffect, useState } from "react";
import { getAuthHeaders } from "../utils/auth.js";
import { shapeProblem, fitImage } from "../utils/frameImages.js";

// Under a start / end image the model would refuse: why, and one tap to fix.
// Fitting only swaps the image; it never starts a generation.
export default function FrameShapeNotice({ url, limits, ratio, onFitted }) {
  const [size, setSize] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setSize(null);
    setError("");
    if (!url || !limits) return undefined;
    let stale = false;
    const img = new Image();
    img.onload = () => { if (!stale) setSize({ url, width: img.naturalWidth, height: img.naturalHeight }); };
    img.src = url;
    return () => { stale = true; };
  }, [url, limits]);

  const why = size?.url === url ? shapeProblem(limits, size) : null;
  if (!why) return null;

  const fit = async () => {
    setBusy(true);
    try {
      const data = await fitImage({ headers: await getAuthHeaders(), imageUrl: url, ratio });
      onFitted(data.url);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div role="alert" style={{ fontSize: 12, color: "#f5a524", margin: "6px 0" }}>
      This image {why} for {limits.label}.{" "}
      <button type="button" className="sceneSmallBtn" disabled={busy} onClick={fit}>{busy ? "Fitting…" : "Fit it for me"}</button>
      {error && <div style={{ color: "#ff6b6b", marginTop: 4 }}>{error}</div>}
    </div>
  );
}
