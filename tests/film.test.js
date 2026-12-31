import test from 'node:test';
import assert from 'node:assert/strict';
import {MAX_FILM_MS,filmDuration,addShot,setShotDuration,moveShot,shotAt,validateFilm,filmTime} from '../src/core/film.js';
const shot=(id,durationMs=4000)=>({id,sceneId:'scene-'+id,durationMs});
test('film scenes can repeat independently, with a hard six-minute limit',()=>{
  let list=addShot([],shot('a',180000));
  list=addShot(list,{...shot('b',180000),sceneId:list[0].sceneId});
  assert.equal(filmDuration(list),MAX_FILM_MS);
  assert.throws(()=>addShot(list,shot('c')),/6 minutes/);
  assert.throws(()=>setShotDuration(list,'a',180001),/6 minutes/);
  assert.throws(()=>setShotDuration(list,'a',0),/1 seconde/);
  assert.throws(()=>validateFilm([shot('a'),shot('a')]),/invalide/);
});
test('linear time locates the correct scene and local playback position, including boundaries',()=>{
  const list=[shot('a',2000),shot('b',3000)];
  assert.equal(shotAt(list,1999).shot.id,'a');
  assert.deepEqual(shotAt(list,2000),{shot:list[1],startMs:2000,localMs:0});
  assert.equal(shotAt(list,99999).localMs,2999);
  assert.equal(shotAt([],100),null);
  assert.equal(filmTime(360000),'6:00');
});
test('moving an independent scene never mutates the original film',()=>{
  const list=[shot('a'),shot('b')];assert.deepEqual(moveShot(list,'b',-1).map(s=>s.id),['b','a']);
  assert.equal(list[0].id,'a');assert.deepEqual(moveShot(list,'a',-1),list);
});

test('MP4 support is never inferred from WebM support',async()=>{
  const {recordingSupport}=await import('../src/export/output.js');
  const recorder=globalThis.MediaRecorder,canvas=globalThis.HTMLCanvasElement;
  try{
    globalThis.MediaRecorder={isTypeSupported:type=>type.startsWith('video/webm')};
    globalThis.HTMLCanvasElement=class {captureStream(){}};
    assert.equal(recordingSupport('mp4'),null);
    assert.match(recordingSupport('webm'),/^video\/webm/);
    globalThis.MediaRecorder={isTypeSupported:type=>type==='video/mp4'};
    assert.equal(recordingSupport('mp4'),'video/mp4');
  }finally{if(recorder===undefined)delete globalThis.MediaRecorder;else globalThis.MediaRecorder=recorder;if(canvas===undefined)delete globalThis.HTMLCanvasElement;else globalThis.HTMLCanvasElement=canvas;}
});

test('film presentation persists on the shot, without altering duration or old films',async()=>{
  const {shotPresentation,updateShotPresentation,filmTransitionAt}=await import('../src/core/film.js');
  const list=[shot('a',1000),shot('b',2000)];
  assert.deepEqual(shotPresentation(list[0]),{title:'',titlePosition:'bottom',transition:'cut'});
  assert.equal(filmTransitionAt(list,1000),null);
  const edited=updateShotPresentation(list,'a',{title:'Le rêve',titlePosition:'top',transition:'white'});
  assert.equal(filmDuration(edited),3000);assert.equal(list[0].title,undefined);
  assert.equal(edited[0].title,'Le rêve');
  assert.equal(filmTransitionAt(edited,650),null);
  assert.equal(filmTransitionAt(edited,825).amount,.5);
  assert.deepEqual(filmTransitionAt(edited,1000),{type:'white',side:'in',amount:1});
  assert.equal(filmTransitionAt(edited,1350),null);
  assert.equal(filmTransitionAt(edited,2999),null);
});

test('Morph uses two independent live loop clocks across the boundary, with unchanged film length',async()=>{
  const {updateShotPresentation,filmTransitionAt,loopPhaseAt}=await import('../src/core/film.js');
  const list=updateShotPresentation([shot('a',4000),shot('b',6000)],'a',{transition:'morph',morphDurationMs:3000,morphFluidity:.8});
  assert.equal(filmDuration(list),10000);
  assert.equal(filmTransitionAt(list,2500),null);
  const out=filmTransitionAt(list,3250),mid=filmTransitionAt(list,4000),incoming=filmTransitionAt(list,4750);
  assert.equal(out.type,'morph');assert.equal(out.progress,.25);
  assert.equal(out.from.shot.sceneId,'scene-a');assert.equal(out.from.localMs,3250);
  assert.equal(out.to.shot.sceneId,'scene-b');assert.equal(out.to.localMs,-750);
  assert.equal(mid.progress,.5);assert.equal(mid.from.localMs,4000);assert.equal(mid.to.localMs,0);
  assert.equal(incoming.progress,.75);assert.equal(incoming.from.localMs,4750);assert.equal(incoming.to.localMs,750);
  assert.equal(incoming.fluidity,.8);
  assert.equal(loopPhaseAt(out.to.localMs,3000),.75);
  assert.equal(loopPhaseAt(incoming.from.localMs,4000),.1875);
  assert.equal(filmTransitionAt(list,5500),null);
});

test('Morph settings are backward-compatible, bounded, and shorter scenes cap the transition',async()=>{
  const {shotPresentation,updateShotPresentation,filmTransitionAt,transitionHalf}=await import('../src/core/film.js');
  const list=updateShotPresentation([shot('a',1000),shot('b',7000),shot('c',2000)],'a',{transition:'morph',morphDurationMs:9000,morphFluidity:-1});
  assert.equal(shotPresentation(list[0]).morphDurationMs,5000);
  assert.equal(shotPresentation(list[0]).morphFluidity,0);
  assert.equal(transitionHalf(list[0],list[1]),500);
  assert.equal(filmTransitionAt(list,500),null);
  assert.equal(filmTransitionAt(list,1000).progress,.5);
  assert.equal(filmTransitionAt(list,1500),null);
  assert.equal(shotPresentation({transition:'morph'}).morphDurationMs,3000);
  assert.equal(shotPresentation({transition:'morph'}).morphFluidity,.65);
  assert.equal(filmTransitionAt([{...list[0]}],999),null);
});
