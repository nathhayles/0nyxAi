// useVoiceoverEngine.js
// Shared voiceover generation logic used by AudioPanel (AI Voice tab) and
// VoiceOverPanel (per-scene sidebar panel), so both surfaces regenerate scenes
// through the exact same code path (and the same scene-array dedup guard in
// EditorV2's timeline-sync effect, which keys off scene.voiceoverUrl).
import { useMemo, useRef, useState } from "react";
import { getAuthHeaders } from "../utils/auth.js";
import { stripNarrationTags } from "../utils/narrationTags.js";
import { voiceFitDuration, sceneFootageLength } from "../utils/voiceGap.js";
import { premiumVoicesUrl, mergeVoicePage } from "../utils/premiumVoiceQuery.js";
import { voiceoverReplacedChanges, scenesToVoice } from "../utils/lipSyncState.js";
import { creditErrorMessage } from "../utils/creditErrors.js";
import { voiceVolumeLevel01 } from "../utils/voiceVolume.js";
import { batchWordTimings, needsTranscribeWords, appliedVoiceFields, transcribeWordsBody } from "../utils/voiceoverWords.js";
import { sceneAsSent } from "../utils/voiceByScene.js";

// OpenAI voices are no longer offered: OpenAI shuts down its speech models
// on 2027-01-06 and the server now makes them with Google (backend
// lib/openaiVoiceMap.js). Kept as an empty export so existing imports work;
// the standard tier is the Google Standard/WaveNet catalog.
export const STANDARD_VOICES = [];

export const GOOGLE_LANGUAGES = [
  { code: "en-US",  label: "English (US)" },
  { code: "en-GB",  label: "English (UK)" },
  { code: "de-DE",  label: "German" },
  { code: "fr-FR",  label: "French" },
  { code: "it-IT",  label: "Italian" },
  { code: "es-ES",  label: "Spanish (Spain)" },
  { code: "es-US",  label: "Spanish (US)" },
  { code: "ja-JP",  label: "Japanese" },
  { code: "cmn-CN", label: "Mandarin Chinese" },
  { code: "ko-KR",  label: "Korean" },
  { code: "pt-BR",  label: "Portuguese (Brazil)" },
  { code: "nl-NL",  label: "Dutch" },
  { code: "pl-PL",  label: "Polish" },
  { code: "sv-SE",  label: "Swedish" },
  { code: "ru-RU",  label: "Russian" },
  { code: "ar-XA",  label: "Arabic" },
  { code: "hi-IN",  label: "Hindi" },
];

export function normalizeNarrationText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

// Mirrors backend/lib/resolveTaggedEntities.js's SPEAKER_TAG_RE exactly --
// strips every "@Tag: " speaker-attribution prefix (Option A/B convention,
// leading or mid-string) so char-count-based estimates reflect what will
// actually be spoken, not the tag syntax around it. Used here for the
// premium (ElevenLabs) credit precheck below, which was previously counting
// literal "@Tag: " characters toward the cost estimate -- fixed 2026-08-12
// alongside the VoiceOverPanel manual-apply rebuild (Option 1), same lines
// of code. Not a full turn split (no character resolution) -- just enough
// to give an honest character count for billing purposes.
export function stripSpeakerTags(value) {
  return String(value || "").replace(/@([A-Za-z0-9_]+):\s*/g, "").trim();
}

// Client-side mirror of backend/lib/resolveTaggedEntities.js's
// normalize() -- same name-matching normalization used everywhere else
// this app compares an @Tag against a saved character name
// (StoryboardPanel.jsx's normalizeTagName is the same thing under a
// different local name).
function normalizeTagName(value) {
  return String(value || "").toLowerCase().replace(/\s+/g, "");
}

// Client-side mirror of the backend's speaker resolution for one scene
// (lib/resolveTaggedEntities.js: splitNarrationIntoSpeakerTurns +
// matchSceneSpeakerTurns), which routes/tts.mjs's generate-batch applies to
// every item this panel sends. Returns the character (or null) voicing each
// non-empty speaker turn, in order:
//   - an "@Name:" turn is voiced by that saved character (null if none)
//   - single-character rule: if the scene's tags -- in its narration or its
//     visual fields, with or without a colon -- resolve to EXACTLY ONE saved
//     character, every untagged turn is voiced by that character too
// Keep in step with the backend copy; VoiceOverPanel uses this to label each
// scene row and to warn when the manual pick won't apply.
const SCENE_TAG_FIELDS = ["narration", "action", "prompt", "visual_direction", "visual_prompt"];

export function resolveSceneTurnCharacters(scene, characters) {
  const list = characters || [];
  const findCharacter = (name) => list.find((c) => normalizeTagName(c.name) === normalizeTagName(name)) || null;

  const text = String(scene?.narration || "");
  const turns = [];
  let lastIndex = 0;
  let lastTagName = null;
  for (const match of text.matchAll(/@([A-Za-z0-9_]+):\s*/g)) {
    const segment = text.slice(lastIndex, match.index);
    if (lastIndex > 0 || segment.trim()) turns.push({ tagName: lastTagName, spokenText: stripNarrationTags(segment) });
    lastTagName = match[1];
    lastIndex = match.index + match[0].length;
  }
  const finalSegment = text.slice(lastIndex);
  if (lastIndex > 0 || finalSegment.trim() || !turns.length) {
    turns.push({ tagName: lastTagName, spokenText: stripNarrationTags(finalSegment) });
  }
  const spoken = turns.filter((t) => t.spokenText);

  const sceneCharacters = [];
  for (const field of SCENE_TAG_FIELDS) {
    for (const m of String(scene?.[field] || "").matchAll(/@([A-Za-z0-9_]+)/g)) {
      const character = findCharacter(m[1]);
      if (character && !sceneCharacters.some((c) => c.id === character.id)) sceneCharacters.push(character);
    }
  }
  const inferred = sceneCharacters.length === 1 ? sceneCharacters[0] : null;

  return spoken.map((t) => (t.tagName ? findCharacter(t.tagName) : inferred));
}

// Names of the saved characters whose OWN linked voice will speak some of
// this scene, in turn order -- drives the "Using [Name]'s voice" row label.
export function sceneCharacterVoiceNames(scene, characters) {
  const names = [];
  for (const character of resolveSceneTurnCharacters(scene, characters)) {
    if (character?.linked_voice_id && !names.includes(character.name)) names.push(character.name);
  }
  return names;
}

// True only when EVERY speaker turn resolves to a saved character that has
// its own linked_voice_id -- the exact case where the manually-picked voice
// has NO effect on this scene (generate-batch: a character's linked voice
// always wins over the manual pick). Used to show a proactive "your
// selection won't apply here" note BEFORE the user clicks Apply.
export function isSceneFullyCharacterVoiced(scene, characters) {
  const turnCharacters = resolveSceneTurnCharacters(scene, characters);
  return turnCharacters.length > 0 && turnCharacters.every((c) => !!c?.linked_voice_id);
}

export function normalizePremiumVoice(voice, index = 0) {
  const labels = voice?.labels && typeof voice.labels === "object" ? voice.labels : {};
  const language =
    voice?.language ||
    labels.language ||
    (String(labels.accent || "").toLowerCase().includes("british") ? "English" : "") ||
    "English";
  const gender = String(voice?.gender || labels.gender || "unknown").toLowerCase();
  const accent = voice?.accent || labels.accent || labels.use_case || "unknown";

  return {
    id: String(voice?.id || voice?.voice_id || `premium_${index}`),
    name: String(voice?.name || `Premium Voice ${index + 1}`),
    gender,
    accent: String(accent),
    language: String(language),
    previewUrl: String(voice?.previewUrl || voice?.preview_url || ""),
    category: String(voice?.category || ""),
    // These are ElevenLabs voices. Without this the apply step fell back to "google" and sent an ElevenLabs
    // voice id to Google ("Voice 'IKne3meq5aSn9XLyUdCD' does not exist").
    provider: "elevenlabs",
    labels
  };
}

// The provider to ask the server to speak a voice with.
export function backendProviderFor(voice) {
  return voice?.provider === "elevenlabs" ? "elevenlabs" : (voice?.provider || "google");
}

// Retries once on 401 with a forced session refresh before giving up --
// getAuthHeaders() proactively refreshes when the token is within its 60s
// expiry buffer (see utils/auth.js), but switching to the Premium voice tier
// fires this same fetch pattern from two call sites at once (fetchPremiumVoices
// + fetchGooglePremiumVoices), so a token sitting right at that buffer edge
// can genuinely 401 on one or both -- a real, live-confirmed timing race, not
// a broken route/key/permission (requireAuth returns identical {error:
// "Unauthorized"} for any invalid/expired token on every /api/tts/voices
// variant). Same retry-on-transient-failure discipline as every other
// external call in this app, not a cosmetic error-message fix.
async function fetchVoicesWithRetry(url) {
  let res = await fetch(url, { cache: "no-store", headers: await getAuthHeaders() });
  if (res.status === 401) {
    const { supabase } = await import("../supabaseClient.js");
    await supabase.auth.refreshSession();
    res = await fetch(url, { cache: "no-store", headers: await getAuthHeaders() });
  }
  return res;
}

export function useVoiceoverEngine({ scenes, setScenes, speed = 1, voiceoverVolume = 100, onSave, generatingVoiceoverScenes, setGeneratingVoiceoverScenes }) {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  const [appliedVoiceName, setAppliedVoiceName] = useState("");

  const [premiumVoices, setPremiumVoices] = useState([]);
  const [premiumVoicesLoading, setPremiumVoicesLoading] = useState(false);
  const [premiumVoicesError, setPremiumVoicesError] = useState("");
  const [premiumTotal, setPremiumTotal] = useState(null);       // how many library voices match (null = not asked yet)
  const [premiumIndexing, setPremiumIndexing] = useState(false); // the server is still building its voice index
  const [premiumMissing, setPremiumMissing] = useState(0);        // favourites that are no longer in the library
  const premiumRequestRef = useRef(0);                           // only the newest request may change the list
  const premiumRetryRef = useRef(null);

  const [googleVoices, setGoogleVoices] = useState([]);
  const [googleVoicesLoading, setGoogleVoicesLoading] = useState(false);
  const [googleVoicesError, setGoogleVoicesError] = useState("");

  const [googlePremiumVoices, setGooglePremiumVoices] = useState([]);
  const [googlePremiumVoicesLoading, setGooglePremiumVoicesLoading] = useState(false);

  const [voMinutes, setVoMinutes] = useState(null);

  const [playingPreviewId, setPlayingPreviewId] = useState(null);
  const [previewLoadingId, setPreviewLoadingId] = useState(null);
  const previewAudioRef = useRef(null);

  const autoRefreshRequestIdRef = useRef(0);
  const manualApplyInFlightRef = useRef(false);

  const safeScenes = Array.isArray(scenes) ? scenes : [];

  const narratedSceneIndexes = useMemo(() => scenesToVoice(safeScenes).map((x) => x.index), [safeScenes]);

  const isVoiceoverGenerating = useMemo(() => {
    if (!generatingVoiceoverScenes || !generatingVoiceoverScenes.size) return false;
    return narratedSceneIndexes.some((i) => generatingVoiceoverScenes.has(i));
  }, [generatingVoiceoverScenes, narratedSceneIndexes]);

  const voiceCatalogFor = (tier) => {
    if (tier === "premium") return [...premiumVoices, ...googlePremiumVoices];
    // standard: Google Standard/WaveNet voices
    return [...STANDARD_VOICES, ...googleVoices];
  };

  const fetchVoMinutes = async () => {
    try {
      const res = await fetch("/api/user/vo-minutes", { cache: "no-store", headers: await getAuthHeaders() });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (data) setVoMinutes(data);
    } catch (_) {}
  };

  // The ElevenLabs library, a page at a time: voices for `language`, matching the search `q`. `append` adds the
  // next page (offset = how many are showing); otherwise the list is replaced. A slow answer for an older search
  // is dropped, and while the server is still building its index the request is retried every few seconds.
  const fetchPremiumVoices = async ({ language = "", q = "", gender = "", accent = "", offset = 0, append = false, ids = null } = {}) => {
    const request = ++premiumRequestRef.current;
    clearTimeout(premiumRetryRef.current);
    setPremiumVoicesLoading(true);
    setPremiumVoicesError("");
    try {
      const res = await fetchVoicesWithRetry(premiumVoicesUrl({ language, q, gender, accent, offset, ids }));
      const data = await res.json().catch(() => ({}));
      if (request !== premiumRequestRef.current) return;
      if (!res.ok) throw new Error(data?.error || `Premium voices request failed (${res.status})`);
      const list = Array.isArray(data?.voices) ? data.voices : [];
      const normalized = list.map(normalizePremiumVoice).filter((voice) => voice.id);
      setPremiumVoices((prev) => mergeVoicePage(prev, normalized, append));
      setPremiumTotal(Number.isFinite(data?.total) ? data.total : normalized.length);
      setPremiumIndexing(!!data?.indexing);
      setPremiumMissing(Array.isArray(data?.missing) ? data.missing.length : 0);
      // The server says why when the full library could not be built (it then sends the standard premium voices):
      // show it instead of a list that quietly lacks most voices, and ask again in a minute.
      if (data?.error) setPremiumVoicesError(data.error);
      const again = () => fetchPremiumVoices({ language, q, gender, accent, offset, append, ids });
      if (data?.indexing) premiumRetryRef.current = setTimeout(again, 5000);
      else if (data?.error) premiumRetryRef.current = setTimeout(again, 60000);
    } catch (err) {
      if (request !== premiumRequestRef.current) return;
      console.error("premium voices load error", err);
      if (!append) setPremiumVoices([]);
      setPremiumVoicesError(err?.message || "Failed to load premium voices.");
    } finally {
      if (request === premiumRequestRef.current) setPremiumVoicesLoading(false);
    }
  };

  const fetchGoogleVoices = async (languageCode = "en-US") => {
    setGoogleVoicesLoading(true);
    setGoogleVoicesError("");
    try {
      const res = await fetchVoicesWithRetry(`/api/tts/voices?provider=google&language=${encodeURIComponent(languageCode)}&tier=standard`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Google voices request failed (${res.status})`);
      const list = Array.isArray(data?.voices) ? data.voices : [];
      const normalized = list.map(v => ({
        id: v.id,
        name: v.name,
        gender: v.gender || "neutral",
        accent: languageCode,
        language: languageCode,
        provider: "google",
        tier: v.tier,
      }));
      setGoogleVoices(normalized);
    } catch (err) {
      console.error("google voices load error", err);
      setGoogleVoices([]);
      setGoogleVoicesError(err?.message || "Failed to load Google voices.");
    } finally {
      setGoogleVoicesLoading(false);
    }
  };

  const fetchGooglePremiumVoices = async (languageCode = "en-US") => {
    setGooglePremiumVoicesLoading(true);
    try {
      const res = await fetchVoicesWithRetry(`/api/tts/voices?provider=google&language=${encodeURIComponent(languageCode)}&tier=premium`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return;
      const list = Array.isArray(data?.voices) ? data.voices : [];
      const normalized = list.map(v => ({
        id: v.id,
        name: v.name,
        gender: v.gender || "neutral",
        accent: languageCode,
        language: languageCode,
        provider: "google",
        tier: v.tier,
        premium: true,
      }));
      setGooglePremiumVoices(normalized);
    } catch (err) {
      console.error("google premium voices load error", err);
      setGooglePremiumVoices([]);
    } finally {
      setGooglePremiumVoicesLoading(false);
    }
  };

  const regenerateVoiceovers = async ({ targetIndexes, voiceId, tier, isAuto = false, voiceObj = null }) => {
    const uniqueIndexes = Array.from(new Set((targetIndexes || []).filter((v) => Number.isInteger(v))));
    if (!uniqueIndexes.length) return;

    const items = uniqueIndexes
      .map((index) => ({
        sceneId: `scene_index_${index}`,
        sceneIndex: index,
        text: normalizeNarrationText(scenes[index]?.narration || ""),
        // Sent so generate-batch can apply the single-character voice rule
        // to @tags in the scene's visual fields, not just its narration.
        action: scenes[index]?.action || "",
        prompt: scenes[index]?.prompt || "",
        visual_direction: scenes[index]?.visual_direction || "",
        visual_prompt: scenes[index]?.visual_prompt || ""
      }))
      .filter((item) => item.text);

    if (!items.length) return;

    const requestId = Date.now() + Math.random();
    autoRefreshRequestIdRef.current = requestId;
    // answers come back by position; a hook card added while waiting moves every position (utils/voiceByScene.js)
    const sentAt = sceneAsSent(scenes, uniqueIndexes);

    setGeneratingVoiceoverScenes?.((prev) => {
      const next = new Set(prev);
      uniqueIndexes.forEach((i) => next.add(i));
      return next;
    });

    if (!isAuto) {
      manualApplyInFlightRef.current = true;
      setLoading(true);
      setStatus(`Applying ${tier} voice to reel...`);
    } else {
      setStatus("Refreshing edited voiceover...");
    }

    try {
      // voiceObj: the voice as the panel has it (a chosen voice may no longer be in the loaded list after a search)
      const selectedVoice = voiceObj || voiceCatalogFor(tier).find(v => v.id === voiceId);
      // Use the voice's actual provider so mixed-catalog tiers (Premium has ElevenLabs+Google) route correctly
      const backendProvider = backendProviderFor(selectedVoice);
      const res = await fetch("/api/tts/generate-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...await getAuthHeaders() },
        body: JSON.stringify({ provider: backendProvider, voice: voiceId, speed, items })
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data?.success || !Array.isArray(data?.results)) {
        // Premium voices are charged here, server-side (402 when the balance
        // doesn't cover it); there is no separate client pre-charge any more.
        throw new Error(creditErrorMessage(res.status, data) || data?.error || `Voice generation failed (${res.status})`);
      }

      if (autoRefreshRequestIdRef.current !== requestId) return;

      const durationMap = {};
      await Promise.all(
        data.results
          .filter((item) => item?.url)
          .map(
            (item) =>
              new Promise((resolve) => {
                const audio = new Audio();
                audio.onloadedmetadata = () => { durationMap[item.url] = audio.duration; resolve(); };
                audio.onerror = () => resolve();
                audio.src = item.url;
              })
          )
      );

      if (autoRefreshRequestIdRef.current !== requestId) return;

      const matchedVoice = voiceObj || voiceCatalogFor(tier).find((voice) => voice.id === voiceId);

      setScenes?.((prevScenes) =>
        prevScenes.map((scene) => {
          const index = sentAt(scene);
          if (index === undefined) return scene;

          const expectedSceneId = `scene_index_${index}`;
          const match = data.results.find((item) => {
            const itemSceneId = String(item?.sceneId || "");
            const itemSceneIndex = Number(item?.sceneIndex);
            return itemSceneId === expectedSceneId || itemSceneIndex === index;
          });

          const latestNarration = normalizeNarrationText(scene?.narration || "");

          if (!latestNarration) {
            return { ...scene, voiceoverUrl: null, voiceover: null, voiceoverStale: false, voiceoverSourceText: "", voiceoverDuration: null, voiceoverVoiceId: null, voiceoverVoiceName: null, voiceoverTier: null };
          }

          if (!match?.url) return { ...scene, voiceoverStale: true };

          const voDuration = durationMap[match.url] ?? null;
          // Mirror render.js / importFromScenes: scene length must track the
          // freshly generated VO audio (+0.3s of silence), or the VO clip overlaps
          // into the next scene because the video clip keeps its old duration.
          const clipDuration = voDuration > 0 ? voiceFitDuration({ voiceoverDuration: voDuration, mediaDuration: sceneFootageLength(scene) }) : (Number(scene.duration) || 3);

          // manualVoiceOverridden (Option 1, 2026-08-12): every turn in this
          // scene resolved to its own tagged character's linked voice, so
          // the picked voiceId/matchedVoice never actually got used here --
          // reflected in the display name so "Applied" doesn't silently
          // claim a voice this scene didn't end up using. match.segments
          // (present whenever the scene had 2+ turns) mirrors the
          // auto-assignment path's scene.voiceoverSegments shape exactly --
          // same additive metadata field, same consumers (none downstream
          // require it, same as Option B).
          const voiceoverVoiceName = match.manualVoiceOverridden
            ? "Tagged character voices"
            : matchedVoice?.name || voiceId;

          return {
            ...scene,
            voiceoverUrl: match.url,
            voiceover: match.url,
            voiceoverStale: false,
            voiceoverSourceText: latestNarration,
            voiceoverDuration: voDuration,
            voiceoverVoiceId: voiceId,
            voiceoverVoiceName,
            voiceoverTier: tier,
            // Keep the voice/provider labels in step with the audio (they
            // used to keep the creation-time voice); utils/voiceoverWords.js.
            ...appliedVoiceFields({ voiceId, provider: backendProvider, manualVoiceOverridden: match.manualVoiceOverridden }),
            voiceoverSegments: match.segments || null,
            // Word timings that came with the voiceover (Google Standard/
            // WaveNet); otherwise transcribe-words fills them in below.
            ...(batchWordTimings(match) ? { word_timestamps: batchWordTimings(match) } : {}),
            // A new voiceover no longer matches the audio an earlier
            // lip-sync baked into the video. Clearing the flag makes the
            // export mux this voiceover again (render.js skips muxing for
            // lip-synced scenes) and brings the Lip-sync button back; on a
            // lip-synced scene the clip's own (old) audio is muted too and
            // the card says to regenerate (utils/lipSyncState.js).
            lipSynced: false,
            ...voiceoverReplacedChanges(scene, match.url),
            duration: clipDuration,
            // trimEnd is a point in the file, so a trimmed start has to be added to the length.
            trimEnd: (Number(scene.trimStart) || 0) + clipDuration,
          };
        })
      );

      // How many of the just-applied scenes used tagged character voices
      // instead of the picked one -- surfaced in the status message below
      // so "Apply to scene"/"Apply to all" never silently implies the
      // picked voice was used everywhere when it wasn't.
      const overriddenCount = uniqueIndexes.filter((i) => {
        const expectedSceneId = `scene_index_${i}`;
        return data.results.some((item) => {
          const itemSceneId = String(item?.sceneId || "");
          const itemSceneIndex = Number(item?.sceneIndex);
          return (itemSceneId === expectedSceneId || itemSceneIndex === i) && item.manualVoiceOverridden;
        });
      }).length;

      // Word timings that came back with the voiceover are already applied
      // above; save them like the transcribe-words path below does.
      if (data.results.some((item) => uniqueIndexes.includes(Number(item?.sceneIndex ?? -1)) && batchWordTimings(item))) {
        setTimeout(() => onSave?.(), 500);
      }

      // Non-blocking: fetch word-level timings for karaoke captions, only for
      // voiceovers that didn't come with them (Chirp3-HD, ElevenLabs, ...)
      data.results
        .filter(needsTranscribeWords)
        .forEach(async (item) => {
          const idx = Number(item?.sceneIndex ?? -1);
          if (!uniqueIndexes.includes(idx)) return;
          try {
            const twRes = await fetch('/api/tts/transcribe-words', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...await getAuthHeaders() },
              // the same narration text that was sent to generate-batch
              body: JSON.stringify(transcribeWordsBody(item.url, items.find((it) => it.sceneIndex === idx)?.text)),
            });
            const twData = await twRes.json();
            if (twData.words?.length) {
              setScenes?.(prev => prev.map((s) =>
                sentAt(s) === idx ? { ...s, word_timestamps: twData.words } : s
              ));
              setTimeout(() => onSave?.(), 500);
            }
          } catch (e) {
            console.warn('[karaoke] transcribe-words failed, captions fall back to full text', e);
          }
        });

      if (!isAuto) {
        setAppliedVoiceName(overriddenCount === uniqueIndexes.length ? "Tagged character voices" : matchedVoice?.name || voiceId);
        const overrideNote = overriddenCount > 0
          ? ` (${overriddenCount} scene${overriddenCount > 1 ? "s" : ""} used tagged character voices instead)`
          : "";
        // Every line was voiced by its tagged character: don't name the picked voice, it was not used.
        setStatus(overriddenCount === uniqueIndexes.length
          ? "Voiceover applied using your tagged character voices."
          : `${matchedVoice?.name || voiceId} applied to reel.${overrideNote}`);
      } else {
        setStatus("Edited voiceover refreshed.");
      }
    } catch (err) {
      setStatus(err?.message || "Voice generation failed.");
    } finally {
      if (!isAuto) {
        setLoading(false);
        manualApplyInFlightRef.current = false;
      }
      setGeneratingVoiceoverScenes?.((prev) => {
        const next = new Set(prev);
        uniqueIndexes.forEach((i) => next.delete(i));
        return next;
      });
    }
  };

  // targetIndexes: optional explicit scene indexes to apply to (e.g. a single
  // scene from VoiceOverPanel's "Apply to scene" button). Defaults to every
  // narrated scene in the reel, which is AudioPanel's existing "Apply to Reel"
  // behavior.
  const applyVoiceToReel = async (voiceId, tier, targetIndexes, voiceObj = null) => {
    const targetScenes = (Array.isArray(targetIndexes) ? targetIndexes : scenesToVoice(scenes).map((x) => x.index))
      .map((index) => ({ index, text: normalizeNarrationText(scenes[index]?.narration || "") }))
      .filter((item) => item.text);

    if (!targetScenes.length) {
      setStatus("No narration found.");
      return;
    }

    // No client-side charge here: premium voices are charged by the server
    // inside /api/tts/generate-batch (TTS_SERVER_CHARGE), and a 402 from it
    // is shown by regenerateVoiceovers. The old POST /api/credits/deduct-tts
    // pre-charge is a no-op on the server now and has been removed.
    await regenerateVoiceovers({ targetIndexes: targetScenes.map((s) => s.index), voiceId, tier, isAuto: false, voiceObj });
    if (tier === "standard") fetchVoMinutes();
  };

  const handlePreviewVoice = (voice, tier) => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    if (playingPreviewId === voice.id) {
      setPlayingPreviewId(null);
      return;
    }
    const provider = voice.provider || (tier === "premium" ? "elevenlabs" : "google");
    const url = provider === "google"
      ? `/api/tts/voice-preview-google?voice=${encodeURIComponent(voice.id)}`
      : provider === "elevenlabs"
      ? `/api/tts/voice-preview?voice_id=${voice.id}`
      : `/api/tts/voice-preview-standard?voice=${encodeURIComponent(voice.id)}`;
    // Create and start audio immediately to preserve user gesture context.
    const audio = new Audio();
    audio.volume = voiceVolumeLevel01(voiceoverVolume); // 0 stays 0: a muted narration must not preview at 100%
    previewAudioRef.current = audio;
    audio.onended = () => { setPlayingPreviewId(null); previewAudioRef.current = null; };
    audio.onerror = () => { setPlayingPreviewId(null); setPreviewLoadingId(null); previewAudioRef.current = null; };
    audio.src = url;
    audio.play().catch(() => { setPlayingPreviewId(null); setPreviewLoadingId(null); });
    setPlayingPreviewId(voice.id);
    setPreviewLoadingId(null);
  };

  return {
    loading, status, setStatus,
    appliedVoiceName,
    premiumVoices, premiumVoicesLoading, premiumVoicesError, fetchPremiumVoices, premiumTotal, premiumIndexing, premiumMissing,
    googleVoices, googleVoicesLoading, googleVoicesError, fetchGoogleVoices,
    googlePremiumVoices, googlePremiumVoicesLoading, fetchGooglePremiumVoices,
    voMinutes, fetchVoMinutes,
    regenerateVoiceovers, applyVoiceToReel,
    handlePreviewVoice, playingPreviewId, previewLoadingId,
    isVoiceoverGenerating, narratedSceneIndexes,
    manualApplyInFlightRef,
    voiceCatalogFor,
  };
}
