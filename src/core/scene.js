import {identity, localMatrix, multiply} from './math.js';
import {sampleTransform} from './motion.js';

export const defaultTransform = () => ({x:0,y:0,rotation:0,scaleX:1,scaleY:1});

/**
 * @typedef {{x:number,y:number}} Point
 * @typedef {{x:number,y:number,rotation:number,scaleX:number,scaleY:number}} Transform
 * @typedef {{channel:keyof Transform,keys:{phase:number,value:number}[],cycles?:number,offset?:number,easing?:'linear'|'smooth'}} Track
 * @typedef {{id:string,name:string,assetId:string|null,pivot:Point,transform:Transform,tracks:Track[],children:MoovClip[]}} MoovClip
 */

/** @returns {MoovClip} */
export function createClip({id, name = id, assetId = null, pivot = {}, transform = {}, tracks = [], children = []}) {
  if (typeof id !== 'string' || !id.trim()) throw new TypeError('Clip id required');
  return {id,name,assetId,pivot:{x:0,y:0,...pivot},transform:{...defaultTransform(),...transform},tracks,children};
}

// Ordered depth-first traversal: children inherit the exact affine transform,
// including parent scale, rotation and pivot. No renderer or DOM dependency.
export function evaluateScene(roots, phase) {
  if (!Number.isFinite(phase)) throw new RangeError('Invalid phase');
  const frames = [], ids = new Set();
  function visit(clip, parentMatrix, parentId, depth) {
    if (ids.has(clip.id)) throw new Error('Duplicate or cyclic clip: ' + clip.id);
    ids.add(clip.id);
    const transform = sampleTransform(clip, phase);
    const local = localMatrix(transform, clip.pivot);
    const world = multiply(parentMatrix, local);
    frames.push({id:clip.id,parentId,depth,clip,transform,local,world});
    for (const child of clip.children) visit(child,world,clip.id,depth+1);
  }
  for (const root of roots) visit(root,identity(),null,0);
  return frames;
}
