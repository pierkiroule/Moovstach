import test from 'node:test';
import assert from 'node:assert/strict';
import {handleLayout,hitHandle,handleTransform} from '../src/editor/handles.js';
import {presetTracks,ANIMATION_PRESETS} from '../src/core/animation-presets.js';
import {sampleTransform} from '../src/core/motion.js';
import {createClip} from '../src/core/scene.js';
import {maskFromBytes} from '../src/core/actor.js';
const base={x:100,y:100,scaleX:-1,scaleY:1,rotation:0};

test('handles manipulate translation, scale (preserving mirror) and rotation from one point',()=>{
  const start={x:110,y:100};
  assert.deepEqual(handleTransform(base,start,{x:120,y:105},'move'),{...base,x:110,y:105});
  assert.deepEqual(handleTransform(base,start,{x:120,y:100},'scale'),{...base,scaleX:-2,scaleY:2});
  assert.equal(handleTransform(base,start,{x:100,y:110},'rotate').rotation,Math.PI/2);
});
test('handles include visible descendants of a group and use 44px touch targets',()=>{
  const root={id:'g',parentId:null,clip:{assetId:null},map:p=>p};
  const child={id:'c',parentId:'g',clip:{assetId:'a',mask:maskFromBytes(2,2,Uint8Array.of(0,255,0,255))},map:p=>({x:p.x+160,y:p.y+300})};
  const layout=handleLayout([root,child],'g',id=>id==='a'?{width:100,height:100}:null,{scale:1,x:0,y:0},360,640);
  assert.deepEqual(layout.bounds,{l:160,r:210,t:250,b:350});
  for(const handle of layout.handles)assert.equal(hitHandle(layout,{x:handle.x+4,y:handle.y+4}),handle.mode);
  assert.equal(hitHandle(layout,{x:0,y:0}),null);
});
test('automatic motions are standard cyclic tracks, retain mirror and begin at current pose',()=>{
  for(const id of Object.keys(ANIMATION_PRESETS)){
    const clip=createClip({id,transform:base,tracks:presetTracks(base,id,.25)});
    const start=sampleTransform(clip,.25);
    for(const k of Object.keys(base))assert.ok(Math.abs(start[k]-base[k])<1e-8);
    assert.ok(sampleTransform(clip,.5).scaleX<0);
    assert.equal(clip.tracks.length,5);
    assert.ok(clip.tracks.every(t=>t.keys.length===16&&t.keys.at(-1).phase<1));
  }
  assert.deepEqual(presetTracks(base,'unknown'),[]);
});
