// A save can make (or re-use) a scene's voiceover on the server. The editor used to read only updated_at from the response, so
// it never held that voice: its next save sent the scene without it (and, with a grown block, the old clip length).
//
// This merges what the server did back into the editor, touching only what the user has NOT changed since the save was sent:
//   - scenes named in serverVoicedSceneIds that had no voice when sent, still have none, have the same words and were not
//     marked removed: the voice fields (and the grown length) are copied;
//   - video / voice / avatar clips whose start, duration and trimEnd are still what was sent take the saved values.
//   - a scene that gained a voice and has no voice clip gets one, placed where a reload would place it.
// Pure: returns { scenes, clipChanges, newVoiceClips } -- scenes is the SAME array when nothing changes.
import { VOICEOVER_OFFSET } from "./sceneAutoFit.js";

const VOICE_FIELDS = ["voiceoverUrl", "voiceover", "voiceoverDuration", "voiceoverDurationSource", "voiceoverProvider", "voiceoverVoice",
  "voiceoverVoiceId", "voiceoverVoiceName", "voiceoverTier", "voiceoverSegments", "voiceoverSourceText", "word_timestamps"];
const TRACKS = ["video", "voiceover", "avatar"];
const CLIP_KEYS = ["startTime", "duration", "trimEnd"];
const words = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

export function mergeServerVoicing({ ids, sent, current, saved }) {
  const none = { scenes: current?.scenes || [], clipChanges: [], newVoiceClips: [] };
  if (!Array.isArray(ids) || !ids.length || !Array.isArray(saved?.scenes)) return none;
  const wanted = new Set(ids.map(String));
  const byId = (list) => new Map((list || []).map((x) => [String(x.id), x]));
  const sentScenes = byId(sent?.scenes), savedScenes = byId(saved.scenes);
  let changed = false;
  const scenes = (current?.scenes || []).map((now) => {
    const id = String(now.id);
    const was = sentScenes.get(id), got = savedScenes.get(id);
    if (!wanted.has(id) || !was || !got?.voiceoverUrl || was.voiceoverUrl || now.voiceoverUrl || now.voiceoverRemoved) return now;
    if (words(now.narration) !== words(was.narration)) return now;
    const next = { ...now };
    for (const k of VOICE_FIELDS) if (got[k] !== undefined) next[k] = got[k];
    // "Voiceover out of date" is cleared only when the voice was made from the words the scene has now
    const madeFrom = words(got.voiceoverSourceText);
    if (madeFrom) next.voiceoverStale = madeFrom !== words(next.narration);
    else if (got.voiceoverStale) next.voiceoverStale = true;
    for (const k of ["duration", "trimEnd"]) if (now[k] === was[k] && got[k] !== undefined) next[k] = got[k];
    changed = true;
    return next;
  });

  const clips = (tl) => byId((tl?.tracks || []).filter((t) => TRACKS.includes(t.key)).flatMap((t) => t.clips || []));
  const sentClips = clips(sent?.timeline), savedClips = clips(saved.timeline);
  const clipChanges = [];
  for (const [id, now] of clips(current?.timeline)) {
    const was = sentClips.get(id), got = savedClips.get(id);
    if (!was || !got || !CLIP_KEYS.every((k) => now[k] === was[k])) continue; // not sent, or edited since
    const changes = Object.fromEntries(CLIP_KEYS.filter((k) => got[k] !== undefined && got[k] !== was[k]).map((k) => [k, got[k]]));
    if (Object.keys(changes).length) clipChanges.push({ clipId: now.id, changes });
  }
  // the voice clip for a scene that just gained its voice (a reload would build it from the scene; show it now)
  const currentTracks = current?.timeline?.tracks || [];
  const voiceClips = currentTracks.find((t) => t.key === "voiceover")?.clips || [];
  const videoClips = currentTracks.find((t) => t.key === "video")?.clips || [];
  const moved = new Map(clipChanges.map((c) => [String(c.clipId), c.changes]));
  const newVoiceClips = [];
  scenes.forEach((s, i) => {
    if (s === current.scenes[i] || voiceClips.some((c) => c.sceneId === s.id)) return;
    const block = videoClips.filter((c) => c.sceneId === s.id).sort((a, b) => a.startTime - b.startTime)[0];
    if (!block) return;
    const start = moved.get(String(block.id))?.startTime ?? block.startTime;
    newVoiceClips.push({ sceneId: s.id, src: s.voiceoverUrl, duration: Number(s.voiceoverDuration) || block.trimEnd - block.trimStart, startTime: Math.round((start + VOICEOVER_OFFSET) * 1000) / 1000 });
  });

  return { scenes: changed ? scenes : none.scenes, clipChanges, newVoiceClips };
}

// Deleting a scene's last voice clip is "remove this voiceover": the scene forgets the audio and is marked so that no save
// copies it back or makes a new one. -> the scene id to mark, or null (not a voice clip, or other pieces of that voice remain).
export function sceneVoiceRemovedBy(action, tracks) {
  if (action?.type !== "DELETE_CLIP") return null;
  const voice = (tracks || []).find((t) => t.key === "voiceover")?.clips || [];
  const clip = voice.find((c) => c.id === action.clipId);
  if (!clip || clip.sceneId == null || clip.lipSynced) return null;
  return voice.some((c) => c.id !== clip.id && c.sceneId === clip.sceneId) ? null : clip.sceneId;
}

export const removedVoiceFields = () => ({ voiceoverUrl: null, voiceover: null, voiceoverDuration: null, voiceoverSourceText: "", voiceoverStale: false, voiceoverRemoved: true });
