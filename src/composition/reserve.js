import {createClip} from '../core/index.js';
import {SCENE,sceneFit} from '../renderer/geometry.js';

// Asset entries describe matter, scene clips are independent instances.
export function initialPlacement(asset){
  const origin=asset.origin??{width:asset.width,height:asset.height,x:0,y:0};
  const scale=sceneFit(origin.width,origin.height);
  return {x:SCENE.width/2+origin.x*scale,y:SCENE.height/2+origin.y*scale,scaleX:scale,scaleY:scale};
}
export function instantiate(asset,id,transform=initialPlacement(asset)){
  return createClip({id,assetId:asset.id,name:asset.name,transform});
}
export function assignPair(source,positive,negative,placement){
  const origin=source.origin??{width:source.width,height:source.height,x:0,y:0};
  positive.origin={...origin,x:origin.x+placement.x,y:origin.y+placement.y};
  negative.origin={...origin};
  positive.matter={kind:'positive',sourceId:source.id,complementId:negative.id};
  negative.matter={kind:'negative',sourceId:source.id,complementId:positive.id};
}
// Conservative magnetic alignment of root centers; only when close.
export function snapCenter(transform,others,tolerance=7){
  const nearest=(v,targets)=>targets.reduce((best,n)=>Math.abs(n-v)<Math.abs(best-v)?n:best,Infinity);
  const x=nearest(transform.x,[SCENE.width/2,...others.map(t=>t.x)]),y=nearest(transform.y,[SCENE.height/2,...others.map(t=>t.y)]);
  return {...transform,x:Math.abs(x-transform.x)<=tolerance?x:transform.x,y:Math.abs(y-transform.y)<=tolerance?y:transform.y};
}
export function snapRotation(rotation,tolerance=5*Math.PI/180){
  const step=Math.PI/4,nearest=Math.round(rotation/step)*step;
  return Math.abs(nearest-rotation)<=tolerance?nearest:rotation;
}
