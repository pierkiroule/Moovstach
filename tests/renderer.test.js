import test from 'node:test';
import assert from 'node:assert/strict';
import {identity,localMatrix,transformPoint,createClip,evaluateScene} from '../src/core/index.js';
import {fitViewport,screenToScene,imageFit,pickFrame,invertMatrix,toLocal,SCENE} from '../src/renderer/geometry.js';
import {movePivot,beginTransform,updateTransform} from '../src/editor/transforms.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const point=(p,x,y)=>{near(p.x,x);near(p.y,y);};
const matrixNear=(a,b)=>a.forEach((v,i)=>near(v,b[i]));

test('renderer maps screen coordinates to scene despite mobile aspect ratio',()=>{
  const view=fitViewport(390,300);
  point(screenToScene({x:view.x+SCENE.width*view.scale/2,y:view.y+SCENE.height*view.scale/2},view),320,210);
  assert.ok(view.x>=0&&view.y>=0);
});
test('affine inversion preserves coordinates with nonuniform and reflected scale',()=>{
  const m=localMatrix({x:31,y:9,rotation:.7,scaleX:-2,scaleY:3},{x:-9,y:2});
  const p={x:22,y:-40};
  point(toLocal(m,transformPoint(m,p)),p.x,p.y);
  assert.equal(invertMatrix([0,0,0,0,0,0]),null);
});
test('asset sizing fits the original ratio without enlarging tiny pictures',()=>{
  assert.deepEqual(imageFit(1000,500),{width:260,height:130});
  assert.deepEqual(imageFit(40,20),{width:40,height:20});
  assert.throws(()=>imageFit(0,200));
});
test('hit test uses painter order and nested affine transformations',()=>{
  const root=createClip({id:'root',assetId:'a',transform:{x:80,y:60,rotation:Math.PI/2},
    children:[createClip({id:'child',assetId:'b',transform:{x:10}})]});
  const frames=evaluateScene([root],0);
  const bounds=id=>id?{width:40,height:40}:null;
  assert.equal(pickFrame(frames,{x:80,y:70},bounds).id,'child');
  assert.equal(pickFrame(frames,{x:80,y:41},bounds).id,'root');
  assert.equal(pickFrame(frames,{x:400,y:400},bounds),null);
});
test('pivot edits preserve entire local matrix, including off-image pivot',()=>{
  const clip=createClip({id:'a',transform:{x:60,y:40,rotation:.7,scaleX:-1.6,scaleY:2},pivot:{x:2,y:4}});
  const before=localMatrix(clip.transform,clip.pivot);
  const next=movePivot(clip,{x:150,y:-90});
  matrixNear(before,localMatrix(next.transform,next.pivot));
  point(next.pivot,150,-90);
});
test('nested drag translates in parent space instead of screen axes',()=>{
  const parent=createClip({id:'p',transform:{rotation:Math.PI/2,scaleX:2,scaleY:2},
    children:[createClip({id:'c',transform:{x:10,y:15}})]});
  const [p,c]=evaluateScene([parent],0);
  const start=transformPoint(c.world,{x:5,y:2});
  const session=beginTransform(c,p.world,start,'move');
  const next=updateTransform(session,{x:start.x,y:start.y+40});
  point(next.transform,30,15);
});
test('rotation and uniform sizing operate around pivot',()=>{
  const [frame]=evaluateScene([createClip({id:'a',transform:{x:10,y:10}})],0);
  const rotate=beginTransform(frame,identity(),{x:20,y:10},'rotate');
  near(updateTransform(rotate,{x:10,y:20}).transform.rotation,Math.PI/2);
  const scale=beginTransform(frame,identity(),{x:20,y:10},'scale');
  const resized=updateTransform(scale,{x:30,y:10});
  near(resized.transform.scaleX,2);near(resized.transform.scaleY,2);
  point(resized.transform,10,10);
});
test('pivot tool resolves a screen point through nested matrix with no jump',()=>{
  const parent=createClip({id:'p',transform:{x:20,y:50,rotation:.4},
    children:[createClip({id:'c',transform:{x:10,rotation:-.8}})]});
  const [p,c]=evaluateScene([parent],0);
  const target=transformPoint(c.world,{x:90,y:75});
  const session=beginTransform(c,p.world,target,'pivot');
  const result=updateTransform(session,target);
  point(result.pivot,90,75);
  matrixNear(localMatrix(result.transform,result.pivot),c.local);
});
