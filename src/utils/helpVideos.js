// Tutorial videos shown in the (?) help pop-ups, by topic. The files are on R2 under help/tutorials/, not in the repo; a
// changed video gets a new -vN name, so nobody is served an old cached copy.
const video = (title, name) => {
  const base = `https://pub-31e667ae894f4cddbf03ae6a7578eff1.r2.dev/help/tutorials/${name}`;
  return { title, src: `${base}.mp4`, poster: `${base}.jpg` };
};

export const HELP_VIDEOS = {
  stickman: [video("How to make stick man reels", "stick-man-reels-lyria-v2")],
  templates: [video("How to use Templates", "templates-lyria-v2"), video("How to use the Hook card", "hook-card")],
};
