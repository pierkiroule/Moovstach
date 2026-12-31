import test from 'node:test';
import assert from 'node:assert/strict';
import {appendScenes,initialScene,availableFormat,pickerScenes,filmCamera} from '../src/editor/film-workflow.js';
import {filmDuration,MAX_FILM_MS} from '../src/core/film.js';
const scenes=[{id:'a',durationMs:4000},{id:'b',durationMs:7000},{id:'c',durationMs:2000}];
const ids=()=>{let i=0;return()=>String(++i);};
test('first Export uses the current saved scene but never appends on later entries',()=>{
  assert.equal(initialScene([],scenes,'b',false),'b');
  assert.equal(initialScene([],scenes,'missing',false),null);
  assert.equal(initialScene([],scenes,'b',true),null);
  assert.equal(initialScene([{id:'1',sceneId:'a',durationMs:4000}],scenes,'b',false),null);
});
test('multi-select adds chosen scenes in tap order and allows independent repeated clips',()=>{
  const {shots,added}=appendScenes([],scenes,['c','a','c','missing','b'],ids());
  assert.deepEqual(shots.map(s=>s.sceneId),['c','a','c','b']);
  assert.equal(new Set(added.map(s=>s.id)).size,4);
  assert.equal(filmDuration(shots),15000);
  assert.equal(scenes[0].durationMs,4000);
});
test('append honours the film limit without mutating the old sequence',()=>{
  const old=[{id:'old',sceneId:'a',durationMs:MAX_FILM_MS-1500}];
  const {shots,added}=appendScenes(old,scenes,['b','a'],ids());
  assert.equal(old.length,1);assert.equal(added.length,1);
  assert.equal(added[0].durationMs,1500);assert.equal(filmDuration(shots),MAX_FILM_MS);
});
test('picker prioritises the live scene without changing library order',()=>{
  assert.deepEqual(pickerScenes(scenes,'b').map(s=>s.id),['b','a','c']);
  assert.equal(scenes[0].id,'a');
});
test('single export action uses MP4 when supported and honest WebM fallback',()=>{
  assert.equal(availableFormat(true,true),'mp4');
  assert.equal(availableFormat(false,true),'webm');
  assert.equal(availableFormat(false,false),null);
});

test('camera framing remains the same in smaller previews and full-window exports',()=>{
  const camera={scale:2,x:-240,y:-360},full={width:360,height:640},small={width:180,height:320};
  const a=filmCamera(camera,full,full),b=filmCamera(camera,small,full);
  assert.equal(b.scale,a.scale/2);assert.equal(b.x,a.x/2);assert.equal(b.y,a.y/2);
  assert.equal(filmCamera(null,small,full),null);
});
