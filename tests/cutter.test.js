import test from 'node:test';
import assert from 'node:assert/strict';
import {facilitate,segmentImage,paintStroke,selectMask} from '../src/cutter/segmentation.js';
import {upscaleMask,inpaint,extractCut} from '../src/cutter/pixels.js';
import {cutPlacement} from '../src/cutter/placement.js';
import {createClip,localMatrix,transformPoint} from '../src/core/index.js';
import {pickFrame} from '../src/renderer/geometry.js';

function picture(w,h,pixel){
  const data=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set(pixel(x,y),(y*w+x)*4);
  return data;
}
const rgb=(r,g,b,a=255)=>[r,g,b,a];
const at=(rgba,w,x,y)=>Array.from(rgba.slice((y*w+x)*4,(y*w+x)*4+4));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);

test('analysis filter preserves high contrast boundaries without modifying source',()=>{
  const data=picture(4,4,x=>x<2?rgb(5,5,5):rgb(250,250,250));
  const result=facilitate(data,4,4);
  assert.deepEqual(result,data);
  assert.notStrictEqual(result,data);
});
test('SLIC labels cover image and magnetic growth follows a contrasting surface',()=>{
  const w=48,h=24,data=picture(w,h,x=>x<24?rgb(200,20,20):rgb(20,30,200));
  const seg=segmentImage(data,w,h,{step:6});
  assert.equal(seg.labels.length,w*h);assert.equal(seg.sizes.reduce((a,b)=>a+b,0),w*h);
  const brush=paintStroke(new Uint8Array(w*h),w,h,[{x:7,y:8}],2);
  const selected=selectMask(seg,brush,55);
  assert.equal(selected[18+18*w],255);
  assert.equal(selected[40+12*w],0);
  assert.ok(selected.filter(Boolean).length>brush.filter(Boolean).length);
});
test('brush creates a continuous stroke and zero magnetism is exact mask',()=>{
  const w=24,h=12,data=picture(w,h,()=>rgb(100,100,100));
  const seg=segmentImage(data,w,h,{step:5});
  const mask=paintStroke(new Uint8Array(w*h),w,h,[{x:2,y:6},{x:20,y:6}],1.5);
  for(let x=2;x<=20;x++)assert.equal(mask[6*w+x],255);
  assert.deepEqual(selectMask(seg,mask,0),mask);
});
test('magnetic selection does not jump across an unrelated region',()=>{
  const w=60,h=20,data=picture(w,h,x=>x<20||x>=40?rgb(220,20,20):rgb(20,20,220));
  const seg=segmentImage(data,w,h,{step:5});
  const selected=selectMask(seg,paintStroke(new Uint8Array(w*h),w,h,[{x:8,y:10}],1),60);
  assert.equal(selected[10*w+10],255);assert.equal(selected[10*w+50],0);
});
test('soft mask resampling remains bounded and preserves endpoints',()=>{
  const m=upscaleMask(Uint8Array.from([0,255]),2,1,6,1);
  assert.equal(m[0],0);assert.equal(m[5],255);assert.ok(m[2]>0&&m[2]<255);
});
test('extraction preserves the source and transparently crops selected area',()=>{
  const w=5,h=5,data=picture(w,h,()=>rgb(5,8,11)),before=data.slice(),mask=new Uint8Array(w*h);
  mask[1*w+1]=255;mask[3*w+3]=255;
  const res=extractCut(data,w,h,mask,w,h);
  assert.deepEqual([res.x,res.y,res.width,res.height],[1,1,3,3]);
  assert.deepEqual(at(res.fragment,3,0,0),rgb(5,8,11));
  assert.equal(at(res.fragment,3,1,1)[3],0);
  assert.deepEqual(data,before);assert.equal(res.background,null);
});
test('background reconstruction fills a uniform missing region without touching other pixels',()=>{
  const w=9,h=9,mask=new Uint8Array(w*h);
  const rgba=picture(w,h,(x,y)=>{if(x>=3&&x<=5&&y>=3&&y<=5){mask[y*w+x]=255;return rgb(200,10,10);}return rgb(12,80,40);});
  const result=inpaint(rgba,mask,w,h);
  assert.ok(result.complete);
  assert.deepEqual(at(result.rgba,w,4,4),rgb(12,80,40));
  for(let i=0;i<mask.length;i++)if(!mask[i])assert.deepEqual(result.rgba.slice(i*4,i*4+4),rgba.slice(i*4,i*4+4));
});
test('full-image cuts return transparent background instead of inventing details',()=>{
  const data=picture(3,3,()=>rgb(1,2,3));
  const result=extractCut(data,3,3,new Uint8Array(9).fill(255),3,3,{reconstruct:true});
  assert.equal(result.background.complete,false);assert.ok(result.background.rgba.every(v=>v===0));
  assert.throws(()=>extractCut(data,3,3,new Uint8Array(9),3,3));
});
test('cut placement preserves source mapping for a rotated reflected fragment and first-point pivot',()=>{
  const clip=createClip({id:'c',pivot:{x:5,y:-3},transform:{x:200,y:90,rotation:.4,scaleX:-1.3,scaleY:.8}});
  const asset={source:{width:200,height:100},width:100,height:50},crop={x:20,y:10,width:60,height:40},first={x:.2,y:.3};
  const p=cutPlacement(clip,asset,crop,first);
  const old=transformPoint(localMatrix(clip.transform,clip.pivot),{x:(20+30)*.5-50,y:(10+20)*.5-25});
  const now=transformPoint(localMatrix(p.transform,p.pivot),{x:0,y:0});
  near(old.x,now.x);near(old.y,now.y);
  const pivot=transformPoint(localMatrix(p.transform,p.pivot),p.pivot);
  near(pivot.x,p.transform.x);near(pivot.y,p.transform.y);
});
test('transparent cutout pixels do not block selection behind them',()=>{
  const frames=[{id:'rear',clip:{assetId:'rear'},world:[1,0,0,1,0,0]},{id:'front',clip:{assetId:'front'},world:[1,0,0,1,0,0]}];
  const found=pickFrame(frames,{x:0,y:0},id=>({width:30,height:30,hitTest:()=>id==='rear'}));
  assert.equal(found.id,'rear');
});
