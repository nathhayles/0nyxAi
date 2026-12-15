// What an AI Studio tile draws. A saved item's `thumbnail` is sometimes the video's own address (20 of 29 real rows), and an
// <img> pointed at a video is a broken image. Those draw the video's first frame instead (a muted, metadata-only <video>).
import { isVideo } from "./mediaType.js";

const VIDEO_FILE = /\.(mp4|webm|mov|m4v)(\?|#|$)/i;

// -> { kind: "image" | "video" | "none", src }
// imageFailed: the <img> errored; videoFailed: the <video> errored.
export function aiThumbSource(item, { imageFailed = false, videoFailed = false } = {}) {
  if (!item) return { kind: "none", src: "" };
  const url = item.url || "";
  const thumb = item.thumbnail || "";
  const isVideoItem = item.mediaType === "video" || (!item.mediaType && isVideo(url));
  const thumbIsPicture = !!thumb && thumb !== url && !VIDEO_FILE.test(thumb);
  if (thumbIsPicture && !imageFailed) return { kind: "image", src: thumb };
  if (isVideoItem) return videoFailed || !url ? { kind: "none", src: "" } : { kind: "video", src: `${url.split("#")[0]}#t=0.1` };
  // an image item: its own image (a picture is its own thumbnail)
  if (url && !imageFailed) return { kind: "image", src: url };
  return { kind: "none", src: "" };
}
