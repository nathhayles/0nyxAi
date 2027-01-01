// A timeline clip's background, as ONE css property. React only rewrites the style keys that changed, so
// mixing the `background` shorthand with `backgroundImage` lost the thumbnail whenever the selection
// changed (the shorthand was rewritten, the unchanged image was not) and the clip turned a solid colour.
export function clipBackground({ thumbnail, isAudio, selected, trackColor, trackDimColor, trackKey }) {
  if (thumbnail && !isAudio) return `url("${thumbnail}") 0 0 / auto 100% repeat-x`;
  return selected
    ? `linear-gradient(180deg, ${trackColor}cc, ${trackColor}88)`
    : `var(--clip-${trackKey}, linear-gradient(180deg, ${trackDimColor}, rgba(0,0,0,0.25)))`;
}
