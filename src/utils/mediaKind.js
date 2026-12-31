// Whether an address is a video file: an <img> given one shows a broken picture.
export const isVideoUrl = (url) => /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(String(url || ""));
