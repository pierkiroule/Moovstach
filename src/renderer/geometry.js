import {transformPoint} from '../core/index.js';

// Story format at a light logical resolution (1080 × 1920 is exactly 3×).
export const SCENE = Object.freeze({width:360,height:640});
export const sceneFit=(width,height)=>.88*Math.min(SCENE.width/width,SCENE.height/height);
export const withinScene=({x,y})=>x>=0&&y>=0&&x<=SCENE.width&&y<=SCENE.height;

export function invertMatrix([a,b,c,d,e,f]) {
  const det=a*d-b*c;
  if (!Number.isFinite(det)||Math.abs(det)<1e-12) return null;
  return [d/det,-b/det,-c/det,a/det,(c*f-d*e)/det,(b*e-a*f)/det];
}

export function toLocal(matrix,point) {
  const inverse=invertMatrix(matrix);
  return inverse ? transformPoint(inverse,point) : null;
}

export function fitViewport(width,height) {
  const scale=Math.max(.001,Math.min(width/SCENE.width,height/SCENE.height)*.98);
  return {scale,x:(width-SCENE.width*scale)/2,y:(height-SCENE.height*scale)/2};
}

export function screenToScene({x,y},view) {
  return {x:(x-view.x)/view.scale,y:(y-view.y)/view.scale};
}

export function imageFit(width,height,limit=260) {
  if (!(width>0&&height>0)) throw new RangeError('Dimensions invalides');
  const scale=Math.min(1,limit/Math.max(width,height));
  return {width:width*scale,height:height*scale};
}

// Bounds in clip coordinates are centered on imported images.
// Reverse traversal matches painter's order (including nested clips).
export function pickFrame(frames,point,getBounds) {
  for(let i=frames.length-1;i>=0;i--){
    const frame=frames[i],bounds=getBounds(frame.clip.assetId);
    if(!bounds)continue;
    const local=toLocal(frame.world,point);
    if(local&&Math.abs(local.x)<=bounds.width/2&&Math.abs(local.y)<=bounds.height/2&&(!bounds.hitTest||bounds.hitTest(local)))return frame;
  }
  return null;
}

// Export frame is centered in the full-screen viewport, with no stretching.
export function portraitCrop(width,height){
  if(!(width>0&&height>0))throw new RangeError('Dimensions de cadrage invalides');
  const w=Math.min(width,height*SCENE.width/SCENE.height),h=w*SCENE.height/SCENE.width;
  return {x:(width-w)/2,y:(height-h)/2,width:w,height:h};
}
