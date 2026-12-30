import test from 'node:test';
import assert from 'node:assert/strict';
import {featherMask} from '../src/mosh/feather.js';

test('photo rectangulaire : marge fondue, intérieur intact, source intacte',()=>{
  const src=new Uint8Array(100*60).fill(255),before=src.slice();
  const mask=featherMask(src,100,60);
  assert.ok(mask[30*100]<5);
  assert.ok(mask[30*100+4]>mask[30*100]&&mask[30*100+4]<255);
  assert.equal(mask[30*100+12],255);
  assert.equal(mask[30*100+50],255);
  assert.deepEqual(src,before);
});
test('découpe irrégulière : fondu interne sans agrandir la silhouette',()=>{
  const w=60,h=60,src=new Uint8Array(w*h);
  for(let y=10;y<50;y++)for(let x=10;x<50;x++)src[y*w+x]=255;
  const mask=featherMask(src,w,h,{outer:.04,inner:.08});
  assert.equal(mask[30*w+9],0);
  assert.ok(mask[30*w+10]>0&&mask[30*w+10]<255);
  assert.ok(mask[30*w+12]>mask[30*w+10]);
  assert.equal(mask[30*w+20],255);
});
test('masques minimaux et transparence totale',()=>{
  assert.equal(featherMask(new Uint8Array([255]),1,1)[0],255);
  assert.equal(featherMask(new Uint8Array([0]),1,1)[0],0);
  assert.throws(()=>featherMask(new Uint8Array(2),5,5));
});

test('deux distances : profondeur intérieure et portée extérieure',async()=>{
  const {matterField}=await import('../src/mosh/feather.js');
  const w=80,h=80,alpha=new Uint8Array(w*h);
  for(let y=20;y<60;y++)for(let x=20;x<60;x++)alpha[y*w+x]=255;
  const before=alpha.slice();
  const {inside,outside}=matterField(alpha,w,h,{inner:.05,outer:.1,band:.12});
  assert.equal(inside[40*w+40],255);
  assert.ok(inside[40*w+20]>0&&inside[40*w+20]<100,'bord intérieur atténué');
  assert.ok(inside[40*w+22]>inside[40*w+20]);
  assert.equal(outside[40*w+40],0,'le cœur ne reçoit pas de halo');
  assert.ok(outside[40*w+17]>0,'le halo existe juste dehors');
  assert.equal(outside[2*w+2],255,'la portée sature au loin');
  assert.deepEqual(alpha,before);
  assert.throws(()=>matterField(new Uint8Array(3),2,2));
});
