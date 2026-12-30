import {createClip} from './scene.js';

// Deep copy of a clip tree with fresh identifiers. The map records every
// old → new correspondence so companion data (effects, shapes) follows.
export function cloneClip(clip, newId = () => crypto.randomUUID(), map = new Map()) {
  const copy = structuredClone(clip);
  const rewrite = node => {
    const next = newId();
    map.set(node.id, next);
    node.id = next;
    node.children.forEach(rewrite);
  };
  rewrite(copy);
  return copy;
}

// A saved composition becomes one reusable act. Children keep their world
// placement because the group itself sits at the origin.
export function groupClips(clips, {name = 'Composition', id = crypto.randomUUID(), newId} = {}) {
  if (!Array.isArray(clips) || !clips.length) throw new TypeError('Composition vide');
  const map = new Map();
  const children = clips.map(clip => cloneClip(clip, newId, map));
  return {clip: createClip({id, name, children}), map};
}

// Copy an insertion next to its source so it stays independently selectable.
export function offsetRoots(clips, offset = 0) {
  for (const clip of clips) {
    clip.transform.x += offset;
    clip.transform.y += offset;
    for (const track of clip.tracks) {
      if (track.channel === 'x' || track.channel === 'y') {
        for (const key of track.keys) key.value += offset;
      }
    }
  }
  return clips;
}
