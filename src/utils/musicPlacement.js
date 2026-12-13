// Where the music clip sits, sent with the export so the exported video plays it where the editor
// preview does: `musicStartTime` = seconds into the video the clip starts, `musicTrimStart` = seconds
// into the music file it begins. Both 0 = the track plays from its own start at the video's start
// (what the export always did before, and still does for an unmoved, untrimmed clip).
const secs = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function musicRequestFields(musicClip) {
  return { musicStartTime: secs(musicClip?.startTime), musicTrimStart: secs(musicClip?.trimStart) };
}
