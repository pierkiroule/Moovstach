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

// Outgoing transition belongs to the selected shot. Old films omit it and
// retain their original hard cuts. No overlaps: the six-minute limit is intact.
export const FILM_TRANSITIONS=Object.freeze({cut:'Coupe franche',black:'Fondu noir',white:'Fondu blanc',wipe:'Volet',morph:'Morph'});
export const TITLE_POSITIONS=Object.freeze(['top','center','bottom']);
export const MORPH_DEFAULT_MS=3000;
export const MORPH_DEFAULT_FLUIDITY=.65;
const bounded=(value,min,max,fallback)=>Number.isFinite(value)?Math.max(min,Math.min(max,value)):fallback;
export function morphSettings(shot){
  return {
    morphDurationMs:Math.round(bounded(shot?.morphDurationMs,500,5000,MORPH_DEFAULT_MS)),
    morphFluidity:bounded(shot?.morphFluidity,0,1,MORPH_DEFAULT_FLUIDITY)
  };
}
export function transitionHalf(from,to){
  if(!from||!to)return 0;
  const requested=shotPresentation(from).transition==='morph'?morphSettings(from).morphDurationMs/2:350;
  return Math.min(requested,from.durationMs/2,to.durationMs/2);
}
export function loopPhaseAt(localMs,durationMs){
  return ((localMs%durationMs)+durationMs)%durationMs/durationMs;
}
export function shotPresentation(shot){
  return {
    title:typeof shot?.title==='string'?shot.title.slice(0,140).split(/\r?\n/).slice(0,3).join('\n'):'',
    titlePosition:TITLE_POSITIONS.includes(shot?.titlePosition)?shot.titlePosition:'bottom',
    transition:Object.hasOwn(FILM_TRANSITIONS,shot?.transition)?shot.transition:'cut',
    ...(shot?.transition==='morph'?morphSettings(shot):{})
  };
}
export function updateShotPresentation(shots,id,changes){
  return validateFilm(shots.map(shot=>shot.id===id?{...shot,...shotPresentation({...shot,...changes})}:shot));
}
// Morph occupies the end of A and beginning of B without increasing the
// film duration. Both loop clocks are evaluated through the whole interval:
// B begins before its cut (negative local time wraps), A continues after it.
function morphAt(from,to,relativeMs,half){
  const progress=Math.max(0,Math.min(1,(relativeMs+half)/(2*half)));
  return {type:'morph',progress,fluidity:morphSettings(from).morphFluidity,
    from:{shot:from,localMs:from.durationMs+relativeMs},
    to:{shot:to,localMs:relativeMs}};
}
export function filmTransitionAt(shots,timeMs){
  const pos=shotAt(shots,timeMs);if(!pos)return null;
  const i=shots.indexOf(pos.shot),previous=shots[i-1],next=shots[i+1];
  if(previous){
    const type=shotPresentation(previous).transition,d=transitionHalf(previous,pos.shot);
    if(type!=='cut'&&pos.localMs<d){
      if(type==='morph')return morphAt(previous,pos.shot,pos.localMs,d);
      return {type,side:'in',amount:1-pos.localMs/d};
    }
  }
  if(next){
    const type=shotPresentation(pos.shot).transition,d=transitionHalf(pos.shot,next),remaining=pos.shot.durationMs-pos.localMs;
    if(type!=='cut'&&remaining<d){
      if(type==='morph')return morphAt(pos.shot,next,-remaining,d);
      return {type,side:'out',amount:1-remaining/d};
    }
  }
  return null;
}
