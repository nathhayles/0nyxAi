// The voice engine sends scenes to the server by their position in the list. The list can change while it waits (a hook
// card goes on the start), so each answer is matched back to the scene that was at that position when it was asked for.
export function sceneAsSent(scenes, indexes) {
  const at = new Map(indexes.map((i) => [scenes[i]?.id, i]));
  return (scene) => at.get(scene?.id);
}
