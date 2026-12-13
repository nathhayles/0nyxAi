// Scene length after new media lands on it (Library Apply, or a drop on a
// scene in the timeline). Pure, so it's unit-tested (test/sceneAutoFit.test.js).
//
// A video sets the scene to the file's real length (probed from its
// metadata) so the file fills the block exactly. A scene with a voiceover
// never gets shorter than the voiceover: its clip starts VOICEOVER_OFFSET
// into the scene (importFromScenes), so that is added on top.
// Images, and videos whose length couldn't be read, keep the current length.

export const VOICEOVER_OFFSET = 0.15;
const round3 = (n) => Math.round(n * 1000) / 1000;

// -> { duration, changed, keptForVoiceover }
export function fitSceneDuration({ mediaType, videoDuration, currentDuration, voiceoverDuration }) {
  const current = Number(currentDuration) || 0;
  const vid = Number(videoDuration);
  if (mediaType !== "video" || !Number.isFinite(vid) || vid <= 0) {
    return { duration: current, changed: false, keptForVoiceover: false };
  }
  const vo = Number(voiceoverDuration);
  const voMin = Number.isFinite(vo) && vo > 0 ? round3(vo + VOICEOVER_OFFSET) : 0;
  const target = round3(Math.max(vid, voMin));
  return {
    duration: target,
    changed: Math.abs(target - current) > 0.001,
    keptForVoiceover: voMin > vid,
  };
}

// Puts each voiceover clip at its scene's start (+ VOICEOVER_OFFSET) on the
// video track. On reload the voiceover track is rebuilt assuming every voiced
// scene is voiceover + 1.5 s long, while the saved video track keeps real
// lengths -- so any other length (an auto-fitted video, a regenerated clip)
// left later scenes' voiceovers out of line in the preview.
export function anchorVoiceoverClips(tracks) {
  const video = (tracks || []).find((t) => t?.key === "video");
  if (!video) return tracks;
  const startBySceneId = new Map((video.clips || []).filter((c) => c?.sceneId != null).map((c) => [String(c.sceneId), c.startTime || 0]));
  return tracks.map((t) => {
    if (t?.key !== "voiceover") return t;
    return {
      ...t,
      clips: (t.clips || []).map((c) => {
        const start = c?.sceneId != null ? startBySceneId.get(String(c.sceneId)) : undefined;
        // placedOffset: where the user had moved this clip, as an offset from its scene's start (see
        // utils/timelineReload.js). Used once here and dropped, so it can never go stale on the clip.
        const { placedOffset, ...rest } = c || {};
        if (start === undefined) return c && "placedOffset" in c ? rest : c;
        const offset = Number.isFinite(placedOffset) ? placedOffset : VOICEOVER_OFFSET;
        return { ...rest, startTime: Math.max(0, round3(start + offset)) };
      }),
    };
  });
}
