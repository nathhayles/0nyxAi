// Tutorial videos shown in the (?) help pop-ups, by topic. The files are on R2 under help/tutorials/, not in the repo; a
// changed video gets a new -vN name, so nobody is served an old cached copy.
const video = (title, name) => {
  const base = `https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/help/tutorials/${name}`;
  return { title, src: `${base}.mp4`, poster: `${base}.jpg` };
};

const voicesCaptionsMusic = video("Voices, captions and music", "voices-captions-music-v1");

// Shown once to new sign-ups (components/WelcomeVideo.jsx).
export const WELCOME_VIDEO = video("Welcome to Onyx Reelz", "welcome-v1");

export const HELP_VIDEOS = {
  stickman: [video("How to make stick man reels", "stick-man-reels-lyria-v2")],
  templates: [video("How to use Templates", "templates-lyria-v2"), video("How to use the Hook card", "hook-card")],
  create: [video("How to make your first reel", "first-reel-v1")],
  sequencer: [video("How to edit on the timeline", "timeline-v1"), video("How to edit your reel", "edit-your-reel-v1")],
  voiceover: [voicesCaptionsMusic],
  captions: [voicesCaptionsMusic],
  music: [voicesCaptionsMusic],
  export: [video("How to export your reel", "export-v1")],
  urlToVideo: [video("How to turn a web page into a video", "url-to-video-v1")],
  videoToReel: [video("How to use Video to Reel", "video-to-reel-v1")],
  dashboard: [video("How to use your dashboard", "dashboard-v1")],
  broll: [video("How to add B-Roll", "broll-v1")],
  nameStrip: [video("How to add a name strip", "name-strip-v1")],
  colorGrade: [video("How to colour grade a scene", "colour-grade-v1")],
  narration: [video("Character voices in narration", "character-voices-v1")],
  characters: [video("How to use the Character Library", "character-library-v1")],
  heygen: [video("How to write your avatar script", "heygen-v1")],
  kling: [video("How to prompt Kling", "kling-v1")],
  lyria: [video("How to make your own music", "lyria-v1")],
  audioToVideo: [video("How to turn audio into a video", "audio-to-video-v1")],
  webcamRecorder: [video("How to record to camera", "webcam-recorder-v1")],
  viralHooks: [video("How to use Viral Hooks", "viral-hooks-v1")],
  pptToVideo: [video("How to turn a PowerPoint into a video", "ppt-to-video-v1")],
  screenRecorder: [video("How to record your screen", "screen-recorder-v1")],
  campaign: [video("How to make a campaign", "campaign-v1")],
};
