import test from 'node:test';
import assert from 'node:assert/strict';
import {samDimensions,samInput,gesturePrompt,samPoints,decodeSamMask,insidePolygon} from '../src/cutter/ai/sam-math.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} vs ${b}`);
test('SAM dimensions preserve ratio with longest side 1024',()=>{
  assert.deepEqual(samDimensions(200,100),{width:1024,height:512});
  assert.deepEqual(samDimensions(50,200),{width:256,height:1024});
  assert.throws(()=>samDimensions(0,200));
});
test('SAM preprocessing is RGB CHW and zero-padded',()=>{
  const input=samInput(new Uint8ClampedArray([255,0,128,255]),1,1),p=1024**2;
  near(input[0],(255-123.675)/58.395);
  near(input[p],(0-116.28)/57.12);
  near(input[p*2],(128-103.53)/57.375);
  assert.equal(input[1],0);
});
test('tap produces one prompt and exactly one padding point',()=>{
  const prompt=gesturePrompt([{x:.5,y:.25}]);
  assert.equal(prompt.points.length,1);assert.equal(prompt.closed,false);
  const pts=samPoints(prompt,1024,512);
  assert.deepEqual([...pts],[511.5,127.75,1,0,0,-1]);
});
test('rough closed contour yields interior positive points and exterior negatives',()=>{
  const polygon=[{x:.2,y:.2},{x:.8,y:.2},{x:.8,y:.6},{x:.2,y:.6},{x:.2,y:.2}];
  const prompt=gesturePrompt(polygon);
  assert.equal(prompt.closed,true);
  assert.ok(prompt.points.some(p=>p.label===0));assert.ok(prompt.points.some(p=>p.label===1));
  assert.ok(prompt.points.every(p=>insidePolygon(p,polygon)===Boolean(p.label)));
});
test('open stroke remains positive-only and closed contour bounds are respected',()=>{
  const prompt=gesturePrompt([{x:.1,y:.1},{x:.3,y:.1},{x:.5,y:.15}]);
  assert.equal(prompt.closed,false);assert.ok(prompt.points.length>1);assert.ok(prompt.points.every(p=>p.label===1));
  const closed=gesturePrompt([{x:.2,y:.2},{x:.5,y:.2},{x:.5,y:.6},{x:.2,y:.6},{x:.2,y:.2}]);
  const data=new Float32Array(4*256*256+4).fill(2);
  const out=decodeSamMask(data,closed,1024,1024,100,100);
  assert.equal(out.mask[0],0);assert.equal(out.mask[40*100+35],255);
});
test('single point decoder chooses best IoU mask and crops padded dimensions',()=>{
  const p=256**2,data=new Float32Array(4*p+4).fill(-1);
  data[4*p+1]=.1;data[4*p+2]=.9;data[4*p+3]=.2;
  // Only top half of a 2:1 image is valid in model coordinates.
  data.fill(2,2*p,2*p+p/2);
  const result=decodeSamMask(data,gesturePrompt([{x:.5,y:.5}]),1024,512,80,40);
  near(result.score,.9);assert.ok(result.mask.every(v=>v===255));
  assert.throws(()=>decodeSamMask(new Float32Array(12),gesturePrompt([{x:.5,y:.5}]),1024,512,80,40));
});
