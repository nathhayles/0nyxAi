// The narration box shows any asterisks still in the text bold red (stray
// markdown such as "**Hook**" is not spoken as a word but is easy to miss).
// Splits text into runs: consecutive asterisks are one flagged piece, the rest
// is untouched, and the pieces always join back to the original text.
export function splitAsterisks(text) {
  const out = [];
  for (const m of String(text ?? "").matchAll(/\*+|[^*]+/g)) out.push({ text: m[0], hot: m[0][0] === "*" });
  return out;
}
