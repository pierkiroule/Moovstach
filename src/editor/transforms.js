import {localMatrix,transformPoint} from '../core/index.js';
import {toLocal} from '../renderer/geometry.js';

// Edits operate in the parent coordinate system, not the screen.
// Preserve the clip's affine matrix when repositioning its pivot.
export function movePivot(clip,newPivot) {
  const position=transformPoint(localMatrix(clip.transform,clip.pivot),newPivot);
  return {...clip,pivot:{...newPivot},transform:{...clip.transform,...position}};
}

export function beginTransform(frame,parentWorld,point,mode) {
  const start=toLocal(parentWorld,point);
  if(!start)return null;
  const {transform,pivot}=frame.clip;
  return {mode,start,parentWorld,transform:{...transform},pivot:{...pivot},world:[...frame.world]};
}

export function updateTransform(session,point) {
  const {mode,start,parentWorld,transform,pivot,world}=session;
  const current=toLocal(parentWorld,point);
  if(!current)return null;
  const next={...transform};
  if(mode==='move'){
    next.x+=current.x-start.x;next.y+=current.y-start.y;
  }else if(mode==='pivot'){
    const target=toLocal(world,point);
    return target?movePivot({transform,pivot},target):null;
  }else if(mode==='rotate'||mode==='scale'){
    const a={x:start.x-transform.x,y:start.y-transform.y};
    const b={x:current.x-transform.x,y:current.y-transform.y};
    const length=Math.hypot(a.x,a.y);
    if(length<1e-6)return null;
    if(mode==='rotate')next.rotation+=Math.atan2(b.y,b.x)-Math.atan2(a.y,a.x);
    else{
      const ratio=Math.max(.02,Math.min(50,Math.hypot(b.x,b.y)/length));
      next.scaleX*=ratio;next.scaleY*=ratio;
    }
  }else return null;
  return {transform:next,pivot:{...pivot}};
}
