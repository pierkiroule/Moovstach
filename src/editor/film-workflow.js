import {addShot,filmDuration,MAX_FILM_MS,MIN_SHOT_MS} from '../core/film.js';

// Only valid saved scenes can become independent shots. Preserve the user's
// selection order and never silently exceed the existing film length limit.
export function appendScenes(shots,scenes,ids,newId){
  let next=shots,added=[];
  for(const id of ids){
    const scene=scenes.find(s=>s.id===id);
    const remaining=MAX_FILM_MS-filmDuration(next);
    if(!scene||remaining<MIN_SHOT_MS)continue;
    const durationMs=Math.min(remaining,Math.max(MIN_SHOT_MS,Math.round(Number(scene.durationMs)||4000)));
    const shot={id:newId(),sceneId:scene.id,durationMs};
    next=addShot(next,shot);added.push(shot);
  }
  return {shots:next,added};
}
export function initialScene(shots,scenes,preferredId,hasSavedFilm){
  // Never resurrect a film the user intentionally emptied, or append to an
  // existing film every time they enter Export.
  return !hasSavedFilm&&!shots.length&&scenes.some(s=>s.id===preferredId)?preferredId:null;
}
export function availableFormat(mp4,webm){return mp4?'mp4':webm?'webm':null;}
export function pickerScenes(scenes,preferredId){return [...scenes].sort((a,b)=>Number(b.id===preferredId)-Number(a.id===preferredId));}

// Camera scale in the scene document was authored against the editor's full
// viewport. A small preview must not turn it into a closer zoom.
export function filmCamera(camera,viewport,reference){
  if(!camera)return null;
  const fit=v=>Math.min(v.width/360,v.height/640);
  const ratio=fit(viewport)/Math.max(.0001,fit(reference));
  return {scale:camera.scale*ratio,x:camera.x*ratio+viewport.width/2,y:camera.y*ratio+viewport.height/2};
}
