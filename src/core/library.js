import {createClip} from './scene.js';

// Deep copy of a clip tree with fresh identifiers. The map records every
// old → new correspondence so companion data (effects, shapes) follows.
export function cloneClip(clip, newId = () => crypto.randomUUID(), map = new Map(), {relink = true, keepExternal = true} = {}) {
  const copy = structuredClone(clip);
  const rewrite = node => {
    const next = newId();
    map.set(node.id, next);
    node.id = next;
    node.children.forEach(rewrite);
  };
  rewrite(copy);
  if (relink) relinkSources(copy, map, {keepExternal});
  return copy;
}

// LiveCut lineage must follow a clone; a source outside the copied tree is
// dropped so the copy never depends on a scene it does not contain.
export function relinkSources(node, map, {keepExternal = true} = {}) {
  if (node.sourceId) node.sourceId = map.get(node.sourceId) ?? (keepExternal ? node.sourceId : null);
  if (!node.sourceId) delete node.sourceMode;
  for (const child of node.children) relinkSources(child, map, {keepExternal});
  return node;
}

// A saved composition becomes one reusable act. Children keep their world
// placement because the group itself sits at the origin.
export function groupClips(clips, {name = 'Composition', id = crypto.randomUUID(), newId, keepExternal = true} = {}) {
  if (!Array.isArray(clips) || !clips.length) throw new TypeError('Composition vide');
  const map = new Map();
  // Clone everything first: sources may point at a sibling cloned later.
  const children = clips.map(clip => cloneClip(clip, newId, map, {relink: false}));
  for (const child of children) relinkSources(child, map, {keepExternal});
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

// Keep the selected branch and an invisible carrier for each ancestor. Carriers
// retain their photographic dimensions and deformation fields, unlike a bare
// affine group. The original tree and its pixels are never modified.
export function captureBranch(roots, id) {
  function visit(node) {
    if (node.id === id) return structuredClone(node);
    for (const child of node.children) {
      const branch = visit(child);
      if (!branch) continue;
      const carrier = structuredClone({...node, children: []});
      carrier.children = [branch];
      if (carrier.assetId) {
        carrier.mask = {w: 1, h: 1, data: 'AA=='};
        delete carrier.holes; delete carrier.erase; delete carrier.flow;
      }
      return carrier;
    }
    return null;
  }
  for (const root of roots) {
    const branch = visit(root);
    if (branch) return branch;
  }
  throw new Error('Matière introuvable');
}
