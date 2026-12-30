// Which scene the Voice Over panel works on: the one picked from its own list, else the editor's selected scene, else
// the first. Held by the scene's id, so reordering or deleting scenes cannot move the choice to another one.
const indexOfId = (scenes, id) => (id === null || id === undefined ? -1 : scenes.findIndex((s) => String(s?.id) === String(id)));

export function panelSceneIndex(scenes, pickedId, activeId) {
  const picked = indexOfId(scenes, pickedId);
  if (picked >= 0) return picked;
  return Math.max(0, indexOfId(scenes, activeId));
}
