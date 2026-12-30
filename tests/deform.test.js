import test from 'node:test';
import assert from 'node:assert/strict';
import {createClip,evaluateScene,localMatrix,transformPoint,sampleTransform} from '../src/core/index.js';
import {zeroField,pullField,fieldSlope,deformPoint,undeformPoint,materialFrames,meshGrid,fieldActive,bridgePoint} from '../src/mosh/deform.js';
import {recordTimeline,timelineTracks,sampleShape} from '../src/mosh/loop-record.js';

const near=(a,b,tol=.001)=>assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<tol,JSON.stringify({a,b}));
test('local pull moves the grabbed material, not every pixel equally',()=>{
  const base=zeroField(),grab={x:-20,y:10},delta={x:32,y:-14};
  const {field,applied}=pullField(base,grab,delta,100,80,.95);
  assert.ok(fieldActive(field));
  assert.ok(applied.x>3);
  const close=deformPoint(field,grab,100,80),far=deformPoint(field,{x:50,y:-40},100,80);
  assert.ok(close.x-grab.x>far.x-50);
  near(close,{x:grab.x+applied.x,y:grab.y+applied.y});
  assert.ok(!fieldActive(base),'base is not mutated');
});
test('repeated extreme pulls stay invertible without vertex foldover',()=>{
  let field=zeroField();const w=120,h=60;
  for(let i=0;i<20;i++){
    field=pullField(field,{x:i%2?40:-40,y:15},{x:i%2?-200:150,y:80},w,h,1).field;
    assert.ok(fieldSlope(field,w,h)<=.721);
  }
  for(const x of [-60,-25,0,45,75])for(const y of [-30,-5,20,40]){
    const p={x,y};near(undeformPoint(field,deformPoint(field,p,w,h),w,h),p,.015);
  }
  const grid=meshGrid(w,h);
  const p=[];for(let i=0;i<grid.positions.length;i+=2)p.push(deformPoint(field,{x:grid.positions[i],y:grid.positions[i+1]},w,h));
  for(let i=0;i<grid.indices.length;i+=3){
    const [a,b,c]=[...grid.indices.slice(i,i+3)].map(j=>p[j]);
    assert.ok((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)>0);
  }
});
test('nested child inherits its parent deformation and inverse mapping',()=>{
  const child=createClip({id:'c',assetId:'child',transform:{x:24,y:-8,rotation:.2}}),root=createClip({id:'r',assetId:'parent',transform:{x:100,y:80,scaleX:1.5,scaleY:1.5},children:[child]});
  const field=pullField(zeroField(),{x:20,y:0},{x:24,y:12},120,100,1).field;
  const [a,b]=materialFrames(evaluateScene([root],0),id=>id==='parent'?{width:120,height:100}:{width:30,height:30},id=>id==='r'?field:null);
  const p={x:4,y:3};
  near(b.map(p),a.map(transformPoint(localMatrix(child.transform,child.pivot),p)));
  near(b.unmap(b.map(p)),p);
});
test('recorded shape and affine channels share release phase and close continuously',()=>{
  const clip=createClip({id:'a'}),base=clip.transform,field=pullField(zeroField(),{x:0,y:0},{x:22,y:15},80,80,1).field;
  const t=recordTimeline([{time:0,transform:base,field:null},{time:150,transform:{...base,x:5},field},{time:650,transform:{...base,x:20},field}],4000);
  const offset=t.end,shape={cycles:t.cycles,offset,keys:t.keys};
  clip.tracks=timelineTracks(t,offset);
  assert.ok(Math.abs(sampleTransform(clip,0).x-20)<.001);
  assert.deepEqual([...sampleShape(shape,0)],[...field]);
  const a=sampleShape(shape,.999999),b=sampleShape(shape,1);
  assert.ok(a.every((v,i)=>Math.abs(v-b[i])<.001));
  assert.ok(t.keys.at(-1).phase<1&&t.keys.at(-1).phase>t.end);
  assert.ok(t.keys.every((k,i)=>!i||k.phase>t.keys[i-1].phase));
});

test('bridge stays anchored at the back and extends in the direction of the gesture',()=>{
  near(bridgePoint({x:-50,y:0},100,80,40,0,1),{x:-50,y:0});
  near(bridgePoint({x:50,y:0},100,80,40,0,1),{x:90,y:0});
  near(bridgePoint({x:10,y:15},100,80,0,0,1),{x:10,y:15});
});

test('audio pulse scales a clip about its origin and stays invertible',()=>{
  const parent=createClip({id:'p',assetId:'a',transform:{x:100,y:40}});
  const child=createClip({id:'c',assetId:'b',transform:{x:20,y:0}});
  parent.children.push(child);
  const roots=[parent];
  const flat=materialFrames(evaluateScene(roots,0),()=>({width:100,height:100}),()=>null);
  const pulsed=materialFrames(evaluateScene(roots,0),()=>({width:100,height:100}),()=>null,()=>1.2);
  const plain=flat[0].map({x:10,y:0}),grown=pulsed[0].map({x:10,y:0});
  near(grown,{x:100+1.2*10,y:40});
  near(plain,{x:110,y:40});
  near(pulsed[0].unmap(grown),{x:10,y:0});
  // The child inherits the parent's breath through the transform chain.
  const childGrown=pulsed[1].map({x:0,y:0}),childPlain=flat[1].map({x:0,y:0});
  assert.ok(Math.abs(childGrown.x-childPlain.x)>1);
});
