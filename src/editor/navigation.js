const phases=['cut','compose','animate','mount'];
export function swipeDirection(dx,dy,axis='x'){
  const [major,minor]=axis==='x'?[dx,dy]:[dy,dx];
  return Math.abs(major)>=40&&Math.abs(major)>1.4*Math.abs(minor)?Math.sign(major):0;
}
export function adjacentPhase(phase,direction){return phases[phases.indexOf(phase)-direction]??phase;}
export function doubleTap(previous,next){return previous?.id===next.id&&next.time-previous.time<330&&Math.hypot(next.x-previous.x,next.y-previous.y)<40;}
export function radialCenter(point,width,height,margin=105){
  const clamp=(n,size)=>Math.max(Math.min(margin,size/2),Math.min(n,Math.max(size-margin,size/2)));
  return {x:clamp(point.x,width),y:clamp(point.y,height)};
}
export function bindSwipe(element,axis,onSwipe){
  let start=null,suppress=false;
  element.addEventListener('pointerdown',e=>{if(e.button!==0||!e.isPrimary)return;start={id:e.pointerId,x:e.clientX,y:e.clientY};suppress=false;});
  element.addEventListener('pointerup',e=>{if(start?.id!==e.pointerId)return;const direction=swipeDirection(e.clientX-start.x,e.clientY-start.y,axis);start=null;if(direction){suppress=true;onSwipe(direction);}});
  element.addEventListener('pointercancel',()=>{start=null;});
  element.addEventListener('click',e=>{if(suppress&&e.detail!==0){suppress=false;e.preventDefault();e.stopImmediatePropagation();}},true);
}
// Each document owns its blobs: copying must not share media IDs with the original.
export async function copyMediaDocument(document,store){
  const copy=structuredClone(document),ids=new Map();
  async function duplicate(id){
    if(!id)return id;
    if(!ids.has(id)){const blob=await store.get(id);if(!blob)throw new Error('Missing media in the original scene.');ids.set(id,await store.put(blob));}
    return ids.get(id);
  }
  try{
    for(const asset of copy.assets??[]){asset.mediaId=await duplicate(asset.mediaId);if(asset.donorId)asset.donorId=await duplicate(asset.donorId);}
    if(copy.audio?.mediaId)copy.audio.mediaId=await duplicate(copy.audio.mediaId);
    return {document:copy,mediaIds:[...ids.values()]};
  }catch(error){await Promise.allSettled([...ids.values()].map(id=>store.remove(id)));throw error;}
}
