// All hover/focus/tap tooltip copy lives here. A control opts in with
// data-tip="<id>" (see components/TipLayer.jsx). The long "?" guides in
// components/HelpTooltip.jsx are separate and stay as they are.
//
// PRICES: never type one into the copy. Use a function that reads the figure
// from ./creditPrices.js, e.g. (p) => `... ${p.DOWNLOAD_PER_MINUTE} credit ...`.
// test/tooltips.test.js fails the build if a literal "<number> credit(s)" or a
// "$" amount appears in a plain string here. Where the figure is not in
// creditPrices.js, leave the price out (the control shows its own price).
//
// Keep each tip to one or two short sentences (the test caps the length).
// Dynamic id families used by the pages:
//   editor.tab.<SIDEBAR_TABS key>      create.writing.<write|verbatim>
import * as creditPrices from "./creditPrices.js";

export const TIPS = {
  // ── Editor: top bar ──────────────────────────────────────────────────────
  "editor.back": "Go back to your dashboard.",
  "editor.details": "Edit this project's description and tags.",
  "editor.addScene": "Add a new scene to this project.",
  "editor.upload": "Upload your own video, image or audio from your device. You can also drop files onto this button.",
  "editor.theme": "Switch the editor between the dark Onyx look and the light Opal look.",
  "editor.save": "Save your project.",
  "editor.share": "Make a watermarked preview link you can send to anyone. Sharing never costs credits.",
  "editor.publish": "Post this reel to your connected YouTube and LinkedIn accounts. TikTok and Instagram are coming soon.",
  "editor.magicResize": "Export this reel in other aspect ratios. It re-renders your existing footage and does not generate anything new with AI.",
  "editor.export": (p) => `Render the finished video and download it. Export costs ${p.DOWNLOAD_PER_MINUTE} credit per started minute of video.`,

  // ── Editor: left rail (one per SIDEBAR_TABS key) ─────────────────────────
  "editor.tab.storyboard": "See and edit every scene: its text, its clip and its length.",
  "editor.tab.visuals": "Find stock footage and photos, or use your own, for the selected scene.",
  "editor.tab.audio": "Add background music and adjust the sound.",
  "editor.tab.voiceover": (p) => `Turn your scene text into a spoken voiceover. Premium voices cost ${p.PREMIUM_VOICE_PER_100_CHARS} credits per 100 characters.`,
  "editor.tab.sfx": "Add sound effects to the timeline.",
  "editor.tab.library": "Your uploaded and saved files.",
  "editor.tab.text": "Add text, titles and captions to the video.",
  "editor.tab.broll": "Layer extra footage (B-roll) over the main clip.",
  "editor.tab.elements": "Add overlays and effects.",
  "editor.tab.transitions": "Choose how one scene moves into the next.",
  "editor.tab.branding": "Apply your brand's logo, colours and fonts.",
  "editor.tab.avatar": (p) => `Add a talking AI avatar presenter. Avatars start at ${p.AVATAR_PER_MINUTE} credits per minute of avatar video.`,
  "editor.tab.paint": "Paint over an area of a clip to edit just that part.",

  // ── Editor: timeline toolbar ─────────────────────────────────────────────
  "editor.split": "Cut the selected clip in two at the playhead.",
  "editor.delete": "Delete the selected clip. Shortcut: the Delete key.",
  "editor.snap": "Make clips snap to each other's edges as you drag them. Shortcut: S.",
  "editor.loop": "Play one section over and over. Hold Shift and drag on the ruler to choose the section, then switch this on.",
  "editor.undo": "Undo your last change. Shortcut: Cmd or Ctrl + Z.",
  "editor.redo": "Redo the change you just undid. Shortcut: Cmd or Ctrl + Shift + Z.",
  "editor.colourGrade": "Change brightness, contrast and saturation for the selected scene. Changes show in the preview and are applied when you export.",
  "editor.captions": "Turn captions on or off for the whole reel. Each scene also needs narration text and its own captions tick.",
  "editor.safeZone": "Show a guide of where each platform's buttons and text cover the video. It is an approximate guide only.",
  "editor.detectBpm": "Find the tempo of the music track so clips can snap to the beat.",

  // ── Create ───────────────────────────────────────────────────────────────
  "create.dictate": "Speak your script instead of typing it. Works in Chrome and Edge.",
  "create.writing.write": "We write the scene text for you from your idea.",
  "create.writing.verbatim": "Keep your script exactly as you wrote it. We only split it into scenes.",
  "create.sceneCount": "How many scenes the written script will have.",
  "create.generate": "Build your reel from this script and these settings.",
  "create.mode": "Standard Storyboard builds the reel from stock footage. AI Video generates the clips with an AI model; the price is shown before you pay.",
  "create.theme": "The visual style applied to the whole reel.",
  "create.ratio": "The shape of the video: vertical for Shorts, Reels and TikTok, wide for YouTube, square for feeds.",
  "create.characterLock": "Keep the same character looking the same across all scenes.",

  // ── Publish ──────────────────────────────────────────────────────────────
  "publish.brand": "Choose which brand this post belongs to.",
  "publish.platform": "Pick where to post. YouTube and LinkedIn are live; TikTok and Instagram are coming soon.",
  "publish.connect": "Connect your account for this platform so Onyx can post for you.",
  "publish.aiCaption": "Describe your reel and we write a caption and hashtags for you.",
  "publish.caption": "The text that goes with your post.",
  "publish.hashtags": "Separate hashtags with spaces. Each platform has its own limit; the counter shows it.",
  "publish.variants": "Rewrite your caption for each platform you picked, in that platform's style.",
  "publish.scheduleTime": "Pick a date and time to post later. Leave it blank to post now.",
  "publish.now": "Post to the platforms you picked right away.",
  "publish.schedule": "Post at the time you chose.",
  "publish.destinations": "Where this post will go. Each brand keeps its own connected accounts, and the list below shows the ones this brand will use.",
  "publish.changeDestination": "Pick a different connected account for this post only. The brand keeps its own account as the default.",
  "publish.useAnother": "This brand has no account here yet. Post through another of your accounts this time, or connect one for this brand.",
  "publish.nickname": "Give this connection a name you will recognise. Only you see it.",
};

// Resolve a tip id to its text. Function entries get the creditPrices module.
export function tipText(id, prices = creditPrices) {
  const t = TIPS[id];
  if (t == null) return null;
  return typeof t === "function" ? t(prices) : t;
}
