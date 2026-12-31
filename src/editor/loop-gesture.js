// The displayed stop-motion pose is the one the finger actually touched.
export function freezeDisplayedLoop(clock,displayedPhase,now){
  const wasPlaying=clock.playing;
  if(wasPlaying&&Number.isFinite(displayedPhase))clock.seek(displayedPhase,now);
  clock.pause(now);
  return wasPlaying;
}

export const LOOP_DRAG_THRESHOLD=7;
// Short taps (and touch jitter) never replace an existing loop. The recording
// clock starts with the first meaningful motion, not with time spent thinking.
export function startLoopMotion(gesture,id,point,now){
  if(gesture.moved)return true;
  const start=gesture.screenStarts.get(id);
  if(!start||Math.hypot(point.x-start.x,point.y-start.y)<=LOOP_DRAG_THRESHOLD)return false;
  gesture.moved=true;
  gesture.start=now-16;
  return true;
}
