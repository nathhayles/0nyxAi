// The editor preview frame: the largest box of the reel's shape that fits the
// frame area (.onyx-frame-area, a size container). One side is computed and the
// other follows from the ratio, so neither a short nor a narrow window can
// squash it. (width:100% + max-height used to cut the bottom off wide reels.)
const SHAPES = { "9:16": [9, 16], "3:4": [3, 4], "1:1": [1, 1], "16:9": [16, 9], "4:3": [4, 3], "21:9": [21, 9] };

export function previewFrameStyle(ratio) {
  const [w, h] = SHAPES[ratio] || SHAPES["9:16"];
  return { width: `min(100cqw, calc(100cqh * ${w} / ${h}))`, height: "auto", aspectRatio: `${w}/${h}` };
}
