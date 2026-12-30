// A film is an ordered list of saved scenes. All time is milliseconds;
// scene duration remains independent of its reusable loop.
export const MAX_FILM_MS=360000;
export const MIN_SHOT_MS=1000;
export const filmDuration=shots=>shots.reduce((total,shot)=>total+shot.durationMs,0);
export function validateFilm(shots){
  if(!Array.isArray(shots))throw new TypeError('Montage invalide.');
  const ids=new Set();
  for(const shot of shots){
    if(!shot||typeof shot.id!=='string'||!shot.id||ids.has(shot.id)||typeof shot.sceneId!=='string'||!shot.sceneId)
      throw new TypeError('Scène de montage invalide.');
    if(!Number.isInteger(shot.durationMs)||shot.durationMs<MIN_SHOT_MS)throw new RangeError('Durée minimale : 1 seconde.');
    ids.add(shot.id);
  }
  if(filmDuration(shots)>MAX_FILM_MS)throw new RangeError('Le film ne peut pas dépasser 6 minutes.');
  return shots;
}
export function addShot(shots,shot){return validateFilm([...shots,{...shot}]);}
export function setShotDuration(shots,id,durationMs){
  return validateFilm(shots.map(shot=>shot.id===id?{...shot,durationMs}:shot));
}
export function moveShot(shots,id,direction){
  const next=shots.slice(),i=next.findIndex(shot=>shot.id===id),j=i+direction;
  if(i>=0&&j>=0&&j<next.length)[next[i],next[j]]=[next[j],next[i]];
  return next;
}
export function shotAt(shots,timeMs){
  const total=filmDuration(shots);
  if(!total)return null;
  let time=Math.max(0,Math.min(total-1,Number.isFinite(timeMs)?timeMs:0)),startMs=0;
  for(const shot of shots){
    if(time<startMs+shot.durationMs)return {shot,startMs,localMs:time-startMs};
    startMs+=shot.durationMs;
  }
  return null;
}
export function filmTime(ms){
  const seconds=Math.floor(Math.max(0,ms)/1000);
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}
