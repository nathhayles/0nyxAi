// A lip-synced video (the Lip-sync button's Sync.so output, or a Talking
// presenter scene) carries the voiceover in its own audio track, which is
// why render.js skips muxing scene.voiceoverUrl for lipSynced scenes. When
// such a scene gets a NEW voiceover, lipSynced is cleared so the new one is
// muxed -- and the clip's own (old) audio must be muted too, or export plays
// the old narration under the new one. The scene card then shows
// "Voiceover changed -- regenerate to re-sync" until it's re-synced.

// A clip that already speaks its own narration (stick man reels; the server's lib/voiceCarryOver.js voiceIsInClip).
// Unlike a lip-synced scene it has no separate voiceover to skip; it only must not be given one unasked.
export const clipSpeaks = (scene) => !!scene?.voiceInVideoUrl && scene.voiceInVideoUrl === (scene.mediaUrl || scene.url);

// The scenes "Apply to all" voices: those with narration, except where the clip already says it.
export const scenesToVoice = (scenes) => (scenes || [])
  .map((scene, index) => ({ scene, index }))
  .filter(({ scene }) => String(scene?.narration || "").trim() && !clipSpeaks(scene));

// Changes to merge into a scene that is getting voiceover `newVoiceoverUrl`.
// autoMutedForVoiceover records that WE muted it, so a re-sync only unmutes
// a clip the user hadn't muted themselves.
export function voiceoverReplacedChanges(scene, newVoiceoverUrl) {
  if (!newVoiceoverUrl || newVoiceoverUrl === scene?.voiceoverUrl) return {};
  // applying a voice lifts a "removed on purpose" mark (utils/serverVoicing.js)
  const lift = scene?.voiceoverRemoved ? { voiceoverRemoved: false } : {};
  if (!scene?.lipSynced && clipSpeaks(scene)) {
    // the user chose a different voice: silence the clip's own, so only one is heard
    return { lipSynced: false, ...lift, ...(scene.sourceAudioMuted ? {} : { sourceAudioMuted: true, autoMutedForVoiceover: true }) };
  }
  if (!scene?.lipSynced) return { lipSynced: false, ...lift };
  return {
    ...lift,
    lipSynced: false,
    voiceoverChangedAfterLipSync: true,
    sourceAudioMuted: true,
    autoMutedForVoiceover: !scene.sourceAudioMuted,
  };
}

// Changes to merge when the scene gets a new video (regenerated, lip-synced
// again, a Talking presenter result): clears the note and undoes our mute.
export function resyncedChanges(scene) {
  if (!scene?.voiceoverChangedAfterLipSync && !scene?.autoMutedForVoiceover) return {};
  return {
    voiceoverChangedAfterLipSync: false,
    autoMutedForVoiceover: false,
    ...(scene.autoMutedForVoiceover ? { sourceAudioMuted: false } : {}),
  };
}

// A lip-synced scene's voice is already in its video's own audio track, so
// its voiceover must never also play from the timeline's Voice track (the
// editor preview skips it; render.js skips muxing it for lipSynced scenes).
// Once the voiceover is changed, voiceoverReplacedChanges clears lipSynced,
// and the new voiceover plays over the (muted) clip as normal.
export function voiceIsInVideo(scene) {
  return !!scene?.lipSynced;
}

// String ids of the scenes whose voice is in the video -- what the preview's
// audio loop checks each Voice-track clip's sceneId against.
export function voiceInVideoSceneIds(scenes) {
  return new Set((scenes || []).filter(voiceIsInVideo).map((s) => String(s.id)));
}

// Changes to merge when a scene's media is REPLACED with different footage (Library Apply, or a drop on the timeline). A lip-synced scene's
// voice lives in the old video's own audio, so the export and preview skip the scene's separate voiceover; the new footage has no such
// voice, and the scene would play with none at all. Clearing the flag lets the voiceover play over the new footage again (the voiceover
// itself is untouched). Does nothing for a scene that was not lip-synced, or when the media is the same.
export function mediaReplacedChanges(scene, newMediaUrl) {
  if (!newMediaUrl || newMediaUrl === (scene?.mediaUrl || scene?.url)) return {};
  if (!scene?.lipSynced) return clipSpeaks(scene) ? resyncedChanges(scene) : {};
  return { lipSynced: false, needsBleedFade: false, lipSyncJobId: null, lipSyncSourceUrl: null };
}
