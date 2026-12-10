// The resolution to send for one scene, from the card's pick and the selected
// model's capabilities. The backend charges and generates what it is sent;
// null means the model has no resolution choice.
export function sceneResolution(picked, { resolutionOptions = null, supports1080pUpgrade = false } = {}) {
  if (resolutionOptions) return resolutionOptions.values.includes(picked) ? picked : resolutionOptions.default;
  return supports1080pUpgrade ? picked || "720p" : null;
}
