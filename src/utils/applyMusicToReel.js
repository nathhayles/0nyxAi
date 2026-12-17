// Saves a Music Library track onto a reel. The editor prefers a clip already
// on the saved Music track over global_music_url, so that clip is removed too
// and the editor builds a new one from the new URL when the reel opens.
export async function applyMusicToReel(reelId, track, headers, fetchFn = fetch) {
  const url = `/api/reels/${reelId}`;
  const res = await fetchFn(`${url}?t=${Date.now()}`, { headers });
  if (!res.ok) throw new Error("Could not load the reel");
  const reel = await res.json();

  const body = {
    globalMusicUrl: track.url,
    globalMusicName: track.name || track.title || "",
    expected_updated_at: reel.updated_at,
  };
  if (reel.timeline?.tracks?.some(t => t.key === "music" && t.clips?.length)) {
    body.timeline = {
      ...reel.timeline,
      tracks: reel.timeline.tracks.map(t => (t.key === "music" ? { ...t, clips: [] } : t)),
    };
  }

  const saved = await fetchFn(url, {
    method: "PUT",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!saved.ok) {
    const err = await saved.json().catch(() => ({}));
    throw new Error(err.error || `HTTP ${saved.status}`);
  }
}
