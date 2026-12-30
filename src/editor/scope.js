// A focus is a local editing table, not a different scene. The focused actor
// remains the parent and its direct children are the selectable matters.
export function scopeFrame(frames, hit, focusId = null) {
  const byId = new Map(frames.map(frame => [frame.id, frame]));
  let frame = hit;
  while (frame && frame.id !== focusId) {
    if (frame.parentId === focusId) return frame;
    frame = byId.get(frame.parentId);
  }
  return null;
}

export function scopeIds(frames, focusId = null) {
  if (!focusId) return null;
  const ids = new Set([focusId]);
  for (const frame of frames) {
    if (ids.has(frame.parentId)) ids.add(frame.id);
  }
  ids.delete(focusId);
  return ids;
}
