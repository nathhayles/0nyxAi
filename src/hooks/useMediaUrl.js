// For addresses written into the code (landing page videos/images): returns a function that gives the media-domain address once
// the probe has shown it works in this browser, the original address until then. Re-renders when the probe finishes.
import { useEffect, useState } from "react";
import { mediaHost } from "../mediaHostInstall.js";

export function useMediaUrl() {
  const [, bump] = useState(0);
  useEffect(() => {
    const off = mediaHost.subscribe(() => bump((n) => n + 1));
    if (mediaHost.isEnabled()) bump((n) => n + 1); // it may have switched on between the first render and this effect
    return off;
  }, []);
  return (url) => mediaHost.toMedia(url);
}
