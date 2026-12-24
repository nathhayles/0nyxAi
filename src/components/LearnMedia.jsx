// Screenshots and short clips for Learn pages. Both load only when they are close to the screen:
//  - LearnImage: a lazy <img> with real width/height (no layout jump) and a caption; it opens full size in a new tab, which
//    is how a phone reader gets to read a desktop screenshot.
//  - LearnVideo: muted, never autoplays, preload="none", and not even the poster is requested until it is about
//    a screen away. Tap play to load the clip. Addresses go through useMediaUrl so they also load on networks that block r2.dev.
import { useEffect, useRef, useState } from "react";
import { useMediaUrl } from "../hooks/useMediaUrl";

const frame = {
  width: "100%", display: "block", borderRadius: 12,
  border: "1px solid var(--onyx-hairline-strong)", background: "var(--onyx-surface)",
};
const captionStyle = { fontSize: 13, color: "var(--onyx-text-faint)", marginTop: 8, lineHeight: 1.5 };

export function LearnImage({ src, alt, width, height, caption, maxWidth = 800 }) {
  const media = useMediaUrl();
  return (
    <figure style={{ margin: "20px 0 28px", maxWidth }}>
      <a href={media(src)} target="_blank" rel="noopener noreferrer" title="Open full size" style={{ display: "block" }}>
        <img src={media(src)} alt={alt} width={width} height={height} loading="lazy" decoding="async"
          style={{ ...frame, height: "auto", aspectRatio: `${width} / ${height}` }} />
      </a>
      {caption && <figcaption style={captionStyle}>{caption}</figcaption>}
    </figure>
  );
}

export function LearnVideo({ src, poster, width, height, caption, maxWidth = 800, label }) {
  const media = useMediaUrl();
  const ref = useRef(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setNear(true); return undefined; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: "400px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <figure style={{ margin: "20px 0 28px", maxWidth }}>
      <video ref={ref} controls muted playsInline preload="none" width={width} height={height} aria-label={label || caption}
        poster={near ? media(poster) : undefined} src={near ? media(src) : undefined}
        style={{ ...frame, height: "auto", aspectRatio: `${width} / ${height}`, background: "#000" }} />
      {caption && <figcaption style={captionStyle}>{caption}</figcaption>}
    </figure>
  );
}
