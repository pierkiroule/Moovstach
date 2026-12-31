import {createClip} from './scene.js';
import {wrap, localMatrix, multiply, transformPoint, invertMatrix, identity} from './math.js';
import {sampleTrack} from './motion.js';
import {encodeBytes, decodeBytes} from './base64.js';
import {validateFlowField} from './flow.js';

// One universal object: a photograph, a fragment, an animated fragment, a
// group, a region taken from a group, a clone, a whole composition. Everything
// is a clip with optional actor data, so every tool can act on anything.
export const MAX_MASK = 768;
export const SOURCE_MODES = Object.freeze(['extract', 'duplicate']);

const cache = new WeakMap();

export function maskSize(width, height) {
  const longest = Math.max(1, Math.max(width, height));
  const side = Math.min(MAX_MASK, longest);
  return {w: Math.max(1, Math.round(width * side / longest)), h: Math.max(1, Math.round(height * side / longest))};
}

// Logical actor dimensions are often capped at 260; use the actual texture when available.
export function assetMaskSize(asset){return maskSize(asset.source?.width??asset.width,asset.source?.height??asset.height);}

export function createMask(w, h, fill = 255) {
  if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1) throw new TypeError('Invalid mask size');
  if (w > MAX_MASK || h > MAX_MASK) throw new RangeError('Mask too large');
  const data = new Uint8Array(w * h).fill(fill);
  return {w, h, data: encodeBytes(data)};
}

export function maskBytes(mask) {
  if (!mask) return null;
  let bytes = cache.get(mask);
  if (!bytes) {
    bytes = decodeBytes(mask.data);
    if (bytes.length !== mask.w * mask.h) throw new TypeError('Mask payload does not match its size');
    cache.set(mask, bytes);
  }
  return bytes;
}

export function maskFromBytes(w, h, bytes) {
  if (bytes.length !== w * h) throw new TypeError('Mask payload does not match its size');
  const copy=Uint8Array.from(bytes),mask={w,h,data:encodeBytes(copy)};cache.set(mask,copy);return mask;
}

// Sample a mask with normalised coordinates (0..1), nearest neighbour.
export function maskAt(mask, u, v) {
  if (!mask) return 255;
  const x = Math.min(mask.w - 1, Math.max(0, Math.floor(u * mask.w)));
  const y = Math.min(mask.h - 1, Math.max(0, Math.floor(v * mask.h)));
  return maskBytes(mask)[y * mask.w + x];
}

export const maskEmpty = mask => !mask || !maskBytes(mask).some(v => v > 0);

// Grow a hole so the piece that leaves and the matter it leaves behind overlap
// instead of merely touching: their dissolved borders interleave and the seam
// reads as a living suture rather than a cut line.
export function dilateMask(mask, radius = 0) {
  if (!mask || radius <= 0) return mask;
  const {w,h}=mask,source=maskBytes(mask),r=Math.max(1,Math.round(radius));
  // Sliding maximum: linear in the mask area, independent of seam width.
  const horizontal=new Uint8Array(source.length),out=new Uint8Array(source.length);
  const queue=new Int32Array(Math.max(w,h));
  function line(input,target,offset,stride,n){
    let head=0,tail=0,next=0;
    for(let i=0;i<n;i++){
      while(next<Math.min(n,i+r+1)){
        const value=input[offset+next*stride];
        while(tail>head&&input[offset+queue[tail-1]*stride]<=value)tail--;
        queue[tail++]=next++;
      }
      while(tail>head&&queue[head]<i-r)head++;
      target[offset+i*stride]=input[offset+queue[head]*stride];
    }
  }
  for(let y=0;y<h;y++)line(source,horizontal,y*w,1,w);
  for(let x=0;x<w;x++)line(horizontal,out,x,w,h);
  return maskFromBytes(w, h, out);
}

export const seamRadius = mask => Math.max(1, Math.round(Math.max(mask.w, mask.h) / 64));

export function sameMaskSize(a, b) {
  return a && b && a.w === b.w && a.h === b.h;
}

// Legacy documents keep their encoded masks. When editing/composing with a new
// higher-resolution contour, resample coverage in the same UV space.
export function resampleMask(mask,w,h){
  if(!mask||mask.w===w&&mask.h===h)return mask;
  const source=maskBytes(mask),out=new Uint8Array(w*h);
  for(let y=0;y<h;y++){
    const sy=Math.max(0,Math.min(mask.h-1,(y+.5)*mask.h/h-.5)),y0=Math.floor(sy),y1=Math.min(mask.h-1,y0+1),fy=sy-y0;
    for(let x=0;x<w;x++){
      const sx=Math.max(0,Math.min(mask.w-1,(x+.5)*mask.w/w-.5)),x0=Math.floor(sx),x1=Math.min(mask.w-1,x0+1),fx=sx-x0;
      const a=source[y0*mask.w+x0]*(1-fx)+source[y0*mask.w+x1]*fx;
      const b=source[y1*mask.w+x0]*(1-fx)+source[y1*mask.w+x1]*fx;
      out[y*w+x]=Math.round(a*(1-fy)+b*fy);
    }
  }
  return maskFromBytes(w,h,out);
}
function combine(a,b,op){
  if(!a)return b;
  if(!b)return a;
  if(!sameMaskSize(a,b)){
    const w=Math.max(a.w,b.w),h=Math.max(a.h,b.h);
    a=resampleMask(a,w,h);b=resampleMask(b,w,h);
  }
  const x=maskBytes(a),y=maskBytes(b),out=new Uint8Array(x.length);
  for(let i=0;i<out.length;i++)out[i]=op(x[i],y[i]);
  return maskFromBytes(a.w,a.h,out);
}

// Non-destructive erasing paints dabs into the mask bytes in place. The
// encoded payload is refreshed by flushMask at the end of a stroke, so a drag
// never pays for base64 encoding on every pointer move.
export function paintMask(mask, dabs) {
  if (!mask) throw new TypeError('Mask required');
  const bytes = maskBytes(mask);
  for (const dab of dabs) {
    // Coordinates and radius are expressed in mask pixels, so a brush stays
    // round whatever the aspect ratio of the photograph.
    const radius = Math.max(.5, dab.r);
    const x0 = Math.max(0, Math.floor(dab.x - radius));
    const x1 = Math.min(mask.w - 1, Math.ceil(dab.x + radius));
    const y0 = Math.max(0, Math.floor(dab.y - radius));
    const y1 = Math.min(mask.h - 1, Math.ceil(dab.y + radius));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + .5 - dab.x, dy = y + .5 - dab.y;
        if (dx * dx + dy * dy <= radius * radius) bytes[y * mask.w + x] = 255;
      }
    }
  }
  mask.version = (mask.version ?? 0) + 1;
  return mask;
}

export function flushMask(mask) {
  if (!mask) return mask;
  mask.data = encodeBytes(maskBytes(mask));
  return mask;
}

// Visible matter is the intersection of two masks.
export const composeMasks = (a, b) => combine(a, b, (x, y) => Math.min(x, y));
// Holes accumulate: a pixel removed by either mask stays removed.
export const unionMasks = (a, b) => combine(a, b, (x, y) => Math.max(x, y));
// A hole cancels visibility: a * (1 - hole).
export const invertMask = mask => {
  if (!mask) return null;
  const bytes = maskBytes(mask), out = new Uint8Array(bytes.length);
  for (let i = 0; i < out.length; i++) out[i] = 255 - bytes[i];
  return maskFromBytes(mask.w, mask.h, out);
};
// Without an explicit mask everything is visible, so a hole means its inverse.
export const subtractMasks = (a, b) => a
  ? combine(a, b, (x, y) => Math.round(x * (255 - y) / 255))
  : invertMask(b);

// Scanline fill with four vertical subpixel samples and exact horizontal
// coverage. Avoids a polygon test for every pixel, including on mobile.
export function maskPolygon(w,h,points){
  if(!Array.isArray(points)||points.length<3)throw new TypeError('Polygon required');
  if(w<1||h<1||w>MAX_MASK||h>MAX_MASK)throw new RangeError('Invalid mask dimensions');
  const bytes=new Uint8Array(w*h),row=new Float32Array(w);
  const px=points.map(p=>({x:(p.x+.5)*w,y:(p.y+.5)*h}));
  const edges=px.map((a,i)=>[a,px[(i+1)%px.length]]).filter(([a,b])=>a.y!==b.y);
  const minY=Math.max(0,Math.floor(Math.min(...px.map(p=>p.y)))),maxY=Math.min(h,Math.ceil(Math.max(...px.map(p=>p.y))));
  for(let y=minY;y<maxY;y++){
    row.fill(0);
    for(let sub=0;sub<4;sub++){
      const cy=y+(sub+.5)/4,intersections=[];
      for(const [a,b] of edges)if((a.y>cy)!==(b.y>cy))intersections.push(a.x+(cy-a.y)*(b.x-a.x)/(b.y-a.y));
      intersections.sort((a,b)=>a-b);
      for(let i=0;i+1<intersections.length;i+=2){
        const left=Math.max(0,intersections[i]),right=Math.min(w,intersections[i+1]);
        for(let x=Math.floor(left);x<Math.ceil(right);x++)if(x>=0&&x<w)row[x]+=Math.max(0,Math.min(x+1,right)-Math.max(x,left));
      }
    }
    for(let x=0;x<w;x++)bytes[y*w+x]=Math.round(Math.min(4,row[x])*255/4);
  }
  return maskFromBytes(w,h,bytes);
}

export function createActor({
  id, name = id, assetId = null, pivot = {}, transform = {}, tracks = [],
  children = [], phase = 0, sourceId = null, sourceMode = 'extract',
  mask = null, holes = null, erase = null, matter = null, originId = null, flow = null,
} = {}) {
  const clip = createClip({id, name, assetId, pivot, transform, tracks, children});
  const actor = {...clip, phase: wrap(phase)};
  if (sourceId) actor.sourceId = sourceId;
  if (sourceId || sourceMode !== 'extract') actor.sourceMode = sourceMode;
  if (mask) actor.mask = mask;
  if (holes) actor.holes = holes;
  if (erase) actor.erase = erase;
  if (matter) actor.matter = matter;
  if (originId) actor.originId = originId;
  if (flow) actor.flow = flow;
  return actor;
}

// Local animation clock. A clone can run a shifted copy of the same loop.
export const actorPhase = (actor, phase) => wrap(phase * (actor.speed ?? 1) + (actor.phase ?? 0));

// What an actor really shows: its own mask, minus cut holes, minus erasures.
export function effectiveMask(actor) {
  let mask = actor.mask ?? null;
  if (actor.holes) mask = subtractMasks(mask, actor.holes);
  if (actor.erase) mask = subtractMasks(mask, actor.erase);
  return mask;
}

// LiveCut without copying pixels: the child keeps the same photographic
// resource and receives a composed mask. Extract also removes the region from
// the parent; duplicate leaves the parent untouched.
export function cutActor(parent, {id, name, mask, mode = 'extract', phase = 0} = {}) {
  if (!parent) throw new TypeError('Parent actor required');
  if (!mask) throw new TypeError('Cut mask required');
  if (!SOURCE_MODES.includes(mode)) throw new TypeError('Invalid cut mode');
  const visible = effectiveMask(parent);
  const childMask = visible ? composeMasks(visible, mask) : mask;
  const child = createActor({
    id, name: name ?? (parent.name + ' · prélèvement'), assetId: parent.assetId,
    sourceId: parent.id, sourceMode: mode, mask: childMask, phase,
  });
  if (mode === 'extract') parent.holes = unionMasks(parent.holes, dilateMask(mask, seamRadius(mask)));
  return child;
}

export function eraseActor(actor, mask) {
  if (!mask) throw new TypeError('Erase mask required');
  actor.erase = unionMasks(actor.erase, mask);
  return actor;
}

// Cut a container without rendering it: the region is projected into each
// leaf's own space, so every leaf keeps sharing its photograph. Nothing is
// copied, no intermediate texture is needed, and the pieces stay stable while
// the group animates because the masks travel with the matter they cut.
export function cutGroup(group, {points, mode = 'extract', newId, dims, unmap} = {}) {
  if (!group || !Array.isArray(group.children) || !group.children.length) throw new TypeError('Group required');
  if (!Array.isArray(points) || points.length < 3) throw new TypeError('Contour required');
  if (!SOURCE_MODES.includes(mode)) throw new TypeError('Invalid cut mode');
  if (typeof dims !== 'function') throw new TypeError('Asset dimensions required');

  const leaves = [];
  const ancestry = (node, matrix) => {
    if (node.assetId && (!node.mask || !maskEmpty(node.mask))) leaves.push({actor: node, matrix});
    for (const child of node.children) ancestry(child, multiply(matrix, localMatrix(child.transform, child.pivot)));
  };
  // A photographic actor can itself be a composition. Its own pixels are
  // in the group's local coordinates, exactly like an identity child.
  ancestry(group, identity());

  const masks = new Map();
  for (const leaf of leaves) {
    const size = dims(leaf.actor.assetId);
    if (!size || !(size.width > 0) || !(size.height > 0)) continue;
    const {w, h} = assetMaskSize(size);
    let inverse;
    try { inverse = invertMatrix(leaf.matrix); } catch { continue; }
    const normalized = points.map(p => {
      const q = unmap ? unmap(leaf.actor,p) : transformPoint(inverse, p);
      if(!q)return null;
      return {x: q.x / size.width, y: q.y / size.height};
    });
    if(normalized.some(p=>!p))continue;
    const visible=effectiveMask(leaf.actor);
    const raw=maskPolygon(w,h,normalized);
    const cut=visible?composeMasks(visible,raw):raw;
    // A contour that misses this leaf must not create a useless mask nor a hole.
    if (!maskEmpty(cut)) masks.set(leaf.actor, cut);
  }
  if (!masks.size) throw new Error('Aucune matière photographique dans ce contour.');

  // Only the matter the contour touches is cloned; untouched leaves would only
  // add empty masks and cost memory.
  const mapping=new Map();
  const copyOf = node => {
    const children=node.children.map(copyOf).filter(Boolean);
    const cut=masks.get(node);
    if(!cut&&!children.length)return null;
    const copy=structuredClone({...node,children:[]});
    copy.id=newId();copy.originId=node.id;copy.children=children;
    mapping.set(node.id,copy.id);
    if(node.assetId){
      copy.mask=cut??createMask(1,1,0);
      delete copy.holes;delete copy.erase;
      if(cut&&mode==='extract')node.holes=unionMasks(node.holes,dilateMask(cut,seamRadius(cut)));
    }
    return copy;
  };
  const copies=group.children.map(copyOf).filter(Boolean);
  const ownCut=masks.get(group);
  if(ownCut){
    // Inherit the root's pose and geometric deformation through the parent
    // chain, rather than copying its transform or shape a second time.
    const own=createActor({id:newId(),name:group.name+' · matière',assetId:group.assetId,
      sourceId:group.id,sourceMode:mode,mask:ownCut,phase:group.phase,flow:group.flow?structuredClone(group.flow):null});
    if(group.speed!==undefined)own.speed=group.speed;
    if(mode==='extract')group.holes=unionMasks(group.holes,dilateMask(ownCut,seamRadius(ownCut)));
    copies.unshift(own);
  }
  if(!copies.length)throw new Error('Aucune matière photographique dans ce contour.');
  const relink=node=>{if(node.sourceId&&mapping.has(node.sourceId))node.sourceId=mapping.get(node.sourceId);node.children.forEach(relink);};
  copies.forEach(relink);
  const container = createActor({id: newId(), name: (group.name ?? 'Groupe') + ' · prélevé', children: copies});
  group.children.push(container);
  return container;
}

// Bake a group's static transform into its children, then fold its tracks into
// theirs. Translation adds, rotation adds, scale multiplies; the group's phase
// becomes an offset on every child.
export function ungroupActor(group, {newId} = {}) {
  if (!Array.isArray(group.children) || !group.children.length) throw new TypeError('Empty group');
  const folded = group.tracks;
  const children = group.children.map(child => {
    const composed = multiply(localMatrix(group.transform, {x: 0, y: 0}), localMatrix(child.transform, {x: 0, y: 0}));
    const scaleX = Math.hypot(composed[0], composed[1]);
    const flip = composed[0] * composed[3] - composed[1] * composed[2] < 0 ? -1 : 1;
    child.transform = {
      x: composed[4], y: composed[5],
      rotation: Math.atan2(composed[1], composed[0]),
      scaleX, scaleY: flip * Math.hypot(composed[2], composed[3]),
    };
    child.phase = wrap((child.phase ?? 0) + (group.phase ?? 0));
    for (const track of folded) {
      const own = child.tracks.find(t => t.channel === track.channel);
      const isScale = track.channel === 'scaleX' || track.channel === 'scaleY';
      if (own) {
        const base = [...own.keys];
        own.keys = base.map(key => ({...key, value: isScale
          ? key.value * sampleTrack(track, key.phase)
          : key.value + sampleTrack(track, key.phase)}));
        own.cycles = Math.max(own.cycles ?? 1, track.cycles ?? 1);
      } else {
        child.tracks.push({
          channel: track.channel,
          cycles: track.cycles ?? 1,
          offset: track.offset ?? 0,
          easing: track.easing ?? 'linear',
          keys: track.keys.map(key => ({...key, value: isScale
            ? child.transform[track.channel] * key.value
            : child.transform[track.channel] + key.value})),
        });
      }
    }
    // The group disappears: a cut that sampled it keeps its own pixels.
    if (child.sourceId === group.id) { delete child.sourceId; delete child.sourceMode; }
    if (newId) child.id = newId(child.id);
    return child;
  });
  return children;
}

// A clone keeps its photographic resource, gets fresh identifiers and stays
// independent; an internal source reference follows the clone, an external one
// is dropped so the clone cannot depend on a scene it no longer belongs to.
export function cloneActor(actor, newId, map = new Map()) {
  const copy = structuredClone(actor);
  const rename = node => {
    const next = newId();
    map.set(node.id, next);
    node.id = next;
    for (const child of node.children) rename(child);
  };
  rename(copy);
  const fix = node => {
    if (node.sourceId) node.sourceId = map.get(node.sourceId) ?? null;
    if (!node.sourceId) delete node.sourceMode;
    for (const child of node.children) fix(child);
  };
  fix(copy);
  return copy;
}

function walkActors(roots, visit, ancestors = []) {
  for (const actor of roots) {
    visit(actor, ancestors);
    walkActors(actor.children, visit, [...ancestors, actor.id]);
  }
}

export function validateActorTree(roots) {
  if (!Array.isArray(roots)) throw new TypeError('Invalid actor roots');
  const ids = new Set();
  walkActors(roots, (actor, ancestors) => {
    if (!actor || typeof actor.id !== 'string' || !actor.id.trim() || ids.has(actor.id)) {
      throw new TypeError('Invalid, duplicate or cyclic actor id');
    }
    ids.add(actor.id);
    if (actor.phase !== undefined && !(Number.isFinite(actor.phase) && actor.phase >= 0 && actor.phase < 1)) {
      throw new TypeError('Invalid actor phase');
    }
    if (actor.sourceId !== undefined && actor.sourceId !== null) {
      if (typeof actor.sourceId !== 'string' || !ancestors.includes(actor.sourceId)) {
        throw new TypeError('A cut may only reference one of its ancestors');
      }
      if (!SOURCE_MODES.includes(actor.sourceMode ?? 'extract')) throw new TypeError('Invalid cut mode');
    }
    for (const key of ['mask', 'holes', 'erase']) validateMaskField(actor[key], key);
    validateFlowField(actor.flow);
    if (actor.originId !== undefined && (typeof actor.originId !== 'string' || !actor.originId.trim())) {
      throw new TypeError('Invalid origin id');
    }
    if (actor.matter !== undefined) {
      const m = actor.matter;
      if (!m || typeof m !== 'object' || Array.isArray(m)) throw new TypeError('Invalid actor matter');
      for (const value of Object.values(m)) if (!Number.isFinite(value)) throw new TypeError('Invalid matter value');
    }
  });
  return roots;
}

export function validateMaskField(mask, label = 'mask') {
  if (mask === undefined || mask === null) return;
  if (!mask || typeof mask !== 'object' || Array.isArray(mask)) throw new TypeError('Invalid ' + label);
  if (!Number.isSafeInteger(mask.w) || !Number.isSafeInteger(mask.h) || mask.w < 1 || mask.h < 1
    || mask.w > MAX_MASK || mask.h > MAX_MASK) throw new TypeError('Invalid ' + label + ' size');
  if (typeof mask.data !== 'string' || !mask.data.length) throw new TypeError('Invalid ' + label + ' data');
  if (maskBytes(mask).length !== mask.w * mask.h) throw new TypeError('Invalid ' + label + ' payload');
}
