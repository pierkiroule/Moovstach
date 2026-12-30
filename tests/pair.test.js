import test from 'node:test';
import assert from 'node:assert/strict';
import {splitMatter,pairedPlacement} from '../src/cutter/pair.js';
import {assignPair,instantiate,initialPlacement,snapCenter} from '../src/composition/reserve.js';

test('positive and negative preserve all source alpha, including translucent edges and original RGB',()=>{
  const rgba=Uint8ClampedArray.from([12,34,56,255,90,80,70,128,40,50,60,255,1,2,3,0]);
  const source=rgba.slice(),mask=Uint8Array.from([0,127,255,255]);
  const p=splitMatter(rgba,4,1,mask,4,1);
  assert.equal(p.x,1);assert.equal(p.width,2);assert.equal(p.height,1);
  for(let i=0;i<4;i++){
    const j=i-p.x,a=j>=0&&j<p.width?p.positive[j*4+3]:0;
    assert.equal(a+p.negative[i*4+3],rgba[i*4+3]);
    assert.deepEqual([...p.negative.slice(i*4,i*4+3)],[...rgba.slice(i*4,i*4+3)]);
  }
  assert.deepEqual(rgba,source);
});
test('empty and total cuts are rejected instead of making invalid pairs',()=>{
  const rgba=new Uint8ClampedArray(16).fill(255);
  assert.throws(()=>splitMatter(rgba,2,2,new Uint8Array(4),2,2),/Aucune/);
  assert.throws(()=>splitMatter(rgba,2,2,new Uint8Array(4).fill(255),2,2),/complémentaire/);
});
test('paired pieces align in their source coordinates and can be instantiated repeatedly',()=>{
  const source={id:'s',name:'photo',width:200,height:100,source:{width:400,height:200}};
  const p={id:'p',width:50,height:25,name:'+'},n={id:'n',width:200,height:100,name:'-'};
  const crop={x:100,y:50,width:100,height:50},place=pairedPlacement(source,crop);
  assignPair(source,p,n,place);
  assert.equal(p.matter.complementId,'n');assert.equal(n.matter.complementId,'p');
  const a=initialPlacement(p),b=initialPlacement(n);assert.equal(a.scaleX,b.scaleX);assert.ok(Math.abs(a.x-b.x-place.x*a.scaleX)<1e-9);
  assert.notEqual(instantiate(p,'a').id,instantiate(p,'b').id);
  assert.equal(instantiate(p,'a').assetId,instantiate(p,'b').assetId);
});
test('magnet only snaps to close composition centers',()=>{
  assert.equal(snapCenter({x:179,y:101},[{x:100,y:100}],3).x,180);
  assert.equal(snapCenter({x:179,y:101},[{x:100,y:100}],3).y,100);
  assert.equal(snapCenter({x:295,y:150},[],3).x,295);
});
