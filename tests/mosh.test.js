import test from 'node:test';
import assert from 'node:assert/strict';
import {donorField,motionFromRest,selectionPolygon} from '../src/mosh/material.js';
import {recordTracks,touchTransform} from '../src/mosh/loop-record.js';
import {createClip,createProject,evaluateScene,validateProject,sampleTrack} from '../src/core/index.js';

test('donor field uses only visible pixels outside the selection',()=>{
  const rgba=new Uint8ClampedArray(5*3*4).fill(255),mask=new Uint8Array(15);
  mask[6]=mask[7]=mask[8]=255;rgba[0*4+3]=0;
  const field=donorField(rgba,mask,5,3);
  assert.equal(field.length,15);
  for(const i of field){assert.ok(mask[i]<128);assert.ok(rgba[i*4+3]>16);}
  assert.equal(donorField(rgba,new Uint8Array(15).fill(255),5,3),null);
});
test('motion detects translation, rotation and scale, zero at original pose',()=>{
  const rest={x:20,y:12,rotation:0,scaleX:1,scaleY:1};
  const clip=createClip({id:'c',transform:rest});
  const read=()=>motionFromRest(evaluateScene([clip],0)[0],rest,80,40);
  assert.equal(read().magnitude,0);
  clip.transform.x+=20;assert.equal(read().x,.25);
  clip.transform={...rest,rotation:.5};assert.ok(read().magnitude>0);
  clip.transform={...rest,scaleX:1.5};assert.ok(read().magnitude>0);
});
test('tap makes a polygon around its center, lasso remains unchanged',()=>{
  const p={x:10,y:15};assert.equal(selectionPolygon([p],6).length,40);
  const points=[p,{x:40,y:20},{x:20,y:40}];assert.equal(selectionPolygon(points,6),points);
});
test('recorded tracks validate and close in phase across nested scene cycles',()=>{
  const clip=createClip({id:'c'}),start=clip.transform;
  clip.tracks=recordTracks([{time:0,transform:start},{time:450,transform:{...start,x:15}},{time:1000,transform:{...start,x:35}}],4000,.1);
  validateProject(createProject([clip],4000));
  for(const track of clip.tracks){
    assert.ok(track.keys.at(-1).phase<1);
    assert.ok(Math.abs(sampleTrack(track,.25)-sampleTrack(track,1.25))<1e-10);
  }
  assert.equal(sampleTrack(clip.tracks[0],.1),0);
});
test('two fingers rotate and scale around their midpoint, single finger translates',()=>{
  const base={x:0,y:0,rotation:0,scaleX:1,scaleY:1};
  const a=[{x:-1,y:0},{x:1,y:0}],b=[{x:3,y:2},{x:3,y:6}];
  const next=touchTransform(base,a,b);
  assert.equal(next.x,3);assert.equal(next.y,4);assert.equal(next.scaleX,2);assert.equal(next.rotation,Math.PI/2);
  assert.equal(touchTransform(base,[a[0]],[b[0]]).x,4);
  const stretch=touchTransform(base,a,b,true);assert.equal(stretch.scaleX,2);assert.equal(stretch.scaleY,1);
});

test('a mirrored fragment keeps its sign while pinching',()=>{
  const base={x:0,y:0,rotation:0,scaleX:-1,scaleY:1};
  const a=[{x:-10,y:0}],b=[{x:-10,y:0},{x:10,y:0}];
  const c=[{x:-20,y:0}],d=[{x:-20,y:0},{x:20,y:0}];
  const next=touchTransform(base,b,d);
  assert.equal(next.scaleX,-2);
  assert.equal(touchTransform(base,a,c).scaleX,-1);
  const clamped=touchTransform({...base,scaleX:-1},b,[{x:-10,y:0},{x:10000,y:0}]);
  assert.ok(clamped.scaleX<0&&Math.abs(clamped.scaleX)<=20);
});

test('les matières distinguent photo, positif, négatif et matériau',async()=>{
  const {matterKind,isCutMatter,wearsHalo}=await import('../src/mosh/material.js');
  assert.equal(matterKind({matter:{kind:'photo'}}),'photo');
  assert.equal(matterKind({matter:{kind:'positive'}}),'positive');
  assert.equal(matterKind({matter:{kind:'negative'}}),'negative');
  assert.equal(matterKind({material:{rest:{}}}),'material');
  assert.equal(matterKind({}),'photo');
  assert.equal(isCutMatter({matter:{kind:'photo'}}),false);
  assert.equal(isCutMatter({matter:{kind:'negative'}}),true);
  assert.equal(wearsHalo({matter:{kind:'positive'}}),true);
  assert.equal(wearsHalo({matter:{kind:'negative'}}),false);
  assert.equal(wearsHalo({matter:{kind:'photo'}}),false);
  assert.equal(wearsHalo({material:{rest:{}}}),true);
});
