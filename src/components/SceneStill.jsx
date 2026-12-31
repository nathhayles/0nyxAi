// A scene's small picture. A clip from the Library often has no picture of its own, only its video address, so that is
// shown as the video's first frame; the same when a picture will not load.
import React, { useState } from "react";
import { isVideoUrl } from "../utils/mediaKind.js";

export default function SceneStill({ picture, video, alt = "", style }) {
  const [broken, setBroken] = useState("");
  if (picture && !isVideoUrl(picture) && broken !== picture) return <img src={picture} alt={alt} style={style} draggable={false} onError={() => setBroken(picture)} />;
  const src = video || picture;
  return src ? <video src={src} aria-label={alt || undefined} style={style} muted playsInline preload="metadata" tabIndex={-1} /> : null;
}
