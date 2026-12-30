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
