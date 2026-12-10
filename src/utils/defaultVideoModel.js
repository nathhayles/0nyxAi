// The generation model the pickers start on: HappyWan (at the backend's
// default 480p), except Pro ambassadors, who start on a model free for them.
import { isPro } from "./ambassador.js";

export const DEFAULT_VIDEO_MODEL = "happy-wan";
const PRO_AMBASSADOR_VIDEO_MODEL = "seedance-1-pro";

export const defaultVideoModelFor = (ambassador) => (isPro(ambassador) ? PRO_AMBASSADOR_VIDEO_MODEL : DEFAULT_VIDEO_MODEL);
