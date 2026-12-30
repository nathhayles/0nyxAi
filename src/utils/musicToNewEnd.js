// When an end card is added, music that ran to the old end of the reel is stretched to the new one, so its fade-out moves
// with it. Music that stops earlier was trimmed on purpose and is left alone. The first clip is the one played and exported.
const SLACK = 0.1; // seconds: clip ends and the video's end are sums of floats

export function musicToNewEnd(tracks, oldEnd, newEnd) {
  const clip = tracks?.find((t) => t.key === "music")?.clips?.[0];
  if (!clip) return null;
  const end = (clip.startTime || 0) + (clip.trimEnd - clip.trimStart);
  if (!(end >= oldEnd - SLACK && end < newEnd)) return null;
  const duration = +(newEnd - (clip.startTime || 0)).toFixed(3);
  const trimEnd = +(clip.trimStart + duration).toFixed(3);
  return { clipId: clip.id, changes: { trimEnd, duration, sourceDuration: Math.max(clip.sourceDuration || 0, trimEnd) } };
}
