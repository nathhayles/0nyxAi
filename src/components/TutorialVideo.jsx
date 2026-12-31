import React from "react";

export default function TutorialVideo({ video }) {
  return (
    <figure style={{ margin: "0 0 32px", textAlign: "center" }}>
      <video src={video.src} poster={video.poster} controls preload="none" playsInline style={{ maxWidth: "100%", maxHeight: "72vh", borderRadius: 12, background: "#000" }} />
      <figcaption style={{ fontSize: 13, color: "var(--onyx-text-faint)", marginTop: 8 }}>{video.title}</figcaption>
    </figure>
  );
}
