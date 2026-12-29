import test from 'node:test';
import assert from 'node:assert/strict';
import {createClip,createProject,evaluateScene,localMatrix,transformPoint,multiply,identity,phaseAt,LoopClock,sampleTrack,serializeProject,deserializeProject} from '../src/core/index.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const point=(p,x,y)=>{near(p.x,x);near(p.y,y);};
const track=(channel,keys,extra={})=>({channel,keys:keys.map(([phase,value])=>({phase,value})),...extra});

test('loop handles exact boundaries, negative time and invalid duration',()=>{
  near(phaseAt(8000,8000),0);near(phaseAt(-2000,8000),.75);
  near(phaseAt(10000,8000),.25);assert.throws(()=>phaseAt(1,0));
});
test('clock pause/resume, seek and duration preserve phase',()=>{
  const c=new LoopClock(8000);c.play(100);near(c.phase(2100),.25);
  c.pause(2100);near(c.phase(9999),.25);c.play(10000);near(c.phase(12000),.5);
  c.setDuration(4000,12000);near(c.phase(12000),.5);near(c.phase(13000),.75);
  c.seek(.1,13000);near(c.phase(13000),.1);
});
test('linear interpolation crosses seam even if no key at zero',()=>{
  const t=track('x',[[.25,10],[.75,30]]);
  near(sampleTrack(t,0),20);near(sampleTrack(t,.5),20);
  near(sampleTrack(t,.25),10);near(sampleTrack(t,.75),30);
  near(sampleTrack(t,0),sampleTrack(t,1));
  assert.ok(Math.abs(sampleTrack(t,.999999)-sampleTrack(t,0))<.001);
});
test('track repetitions, phase shift, smoothing and empty keys',()=>{
  const t=track('x',[[0,0],[.5,100]],{cycles:2,offset:.25,easing:'smooth'});
  near(sampleTrack(t,0),50);near(sampleTrack(t,.125),100);
  near(sampleTrack(t,.5),50);near(sampleTrack(t,1),50);
  assert.equal(sampleTrack(track('x',[]),0),undefined);
  near(sampleTrack(track('x',[[.2,9]]),.7),9);
});
test('rotation follows shortest arc and a multi-key full turn closes',()=>{
  const rad=x=>x*Math.PI/180;
  near(Math.cos(sampleTrack(track('rotation',[[0,rad(350)],[.5,rad(10)]]),.25)),1);
  const spin=track('rotation',[[0,0],[.25,Math.PI/2],[.5,Math.PI],[.75,3*Math.PI/2]]);
  near(Math.sin(sampleTrack(spin,0)),Math.sin(sampleTrack(spin,1)));
  assert.ok(Math.abs(Math.sin(sampleTrack(spin,.999999)))<.001);
});
test('pivot is mapped exactly to parent position, even outside artwork',()=>{
  const pivot={x:22,y:-12}, transform={x:100,y:50,rotation:Math.PI/3,scaleX:2,scaleY:-1};
  const m=localMatrix(transform,pivot);
  point(transformPoint(m,pivot),100,50);
  assert.deepEqual(multiply(identity(),m),m);
});
test('recursive world matrices inherit rotation, scale and animated position',()=>{
  const leaf=createClip({id:'leaf',transform:{x:5}});
  const child=createClip({id:'child',transform:{x:10},children:[leaf]});
  const parent=createClip({id:'root',transform:{x:100,y:50,rotation:Math.PI/2,scaleX:2,scaleY:2},
    tracks:[track('x',[[0,100],[.5,120]])],children:[child]});
  const frames=evaluateScene([parent],.5);
  assert.deepEqual(frames.map(f=>[f.id,f.parentId,f.depth]),[['root',null,0],['child','root',1],['leaf','child',2]]);
  point(transformPoint(frames[2].world,{x:0,y:0}),120,80);
  assert.equal(parent.transform.x,100);
  assert.deepEqual(evaluateScene([parent],0).map(f=>f.world),evaluateScene([parent],1).map(f=>f.world));
});
test('JSON roundtrip retains hierarchy, pivots, tracks and asset references',()=>{
  const project=createProject([createClip({id:'root',children:[createClip({id:'child',assetId:'asset-1',pivot:{x:3},tracks:[track('x',[[0,2],[.5,4]])]})]})]);
  assert.deepEqual(deserializeProject(serializeProject(project)),project);
});
test('invalid JSON, versions, duplicate IDs, cycles, and tracks are rejected',()=>{
  assert.throws(()=>deserializeProject('{'));
  assert.throws(()=>deserializeProject('{"version":2}'));
  assert.throws(()=>createProject([createClip({id:'a'}),createClip({id:'a'})]));
  const c=createClip({id:'c'});c.children.push(c);
  assert.throws(()=>createProject([c]));assert.throws(()=>evaluateScene([c],0));
  assert.throws(()=>createProject([createClip({id:'a',tracks:[track('x',[[.5,1],[.2,2]])]})]));
  assert.throws(()=>createProject([createClip({id:'a',tracks:[track('x',[[0,1]],{cycles:1.5})]})]));
  assert.throws(()=>createProject([createClip({id:'a',transform:{x:NaN}})]));
  assert.throws(()=>createProject([],61000));
});
