// The chosen voice stays chosen when a search or a language change replaces the list under it. The panel pins the
// voice object it was last seen as; the pin only counts for the tier it was chosen in.
export function pinVoice(pinned, voice, tier) {
  if (!voice) return pinned;
  return pinned && pinned.voice === voice && pinned.tier === tier ? pinned : { voice, tier };
}

// The voice for `selectedId`: from the list when it is there, else the pinned one (same id, same tier), else null.
export function resolveSelectedVoice({ catalog, selectedId, pinned, tier }) {
  const inList = (catalog || []).find((v) => v.id === selectedId);
  if (inList) return inList;
  return pinned && pinned.tier === tier && pinned.voice?.id === selectedId ? pinned.voice : null;
}
