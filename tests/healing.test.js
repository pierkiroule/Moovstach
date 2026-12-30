import test from 'node:test';
import assert from 'node:assert/strict';
import {healingAlpha,buildHealingPixels,healingMotion} from '../src/mosh/healing.js';
import {stopMotionPhase} from '../src/mosh/cadence.js';
import {EditHistory} from '../src/editor/history.js';
import {correctProposal} from '../src/cutter/proposal.js';

test('repair alpha is confined to actual cut and restores translucent alpha behind retained matter',()=>{
  assert.equal(healingAlpha(255,255),0);assert.equal(healingAlpha(0,0),0);assert.equal(healingAlpha(140,200),0);
  assert.equal(healingAlpha(255,0),255);
  const a=healingAlpha(150,80);
  assert.ok(Math.abs((80/255+(1-80/255)*a/255)*255-150)<1);
});
test('donor never reconstructs from the removed object; outside transparency is preserved',()=>{
  const w=5,h=5,src=new Uint8ClampedArray(w*h*4);
  for(let i=0;i<w*h;i++)src.set([20,120,80,255],i*4);
  const hole=12*4;src.set([255,0,0,255],hole);src[3]=0;
  const negative=src.slice();negative[hole+3]=0;
  const before=src.slice(),data=buildHealingPixels(src,negative,w,h);
  assert.deepEqual(src,before);
  assert.equal(data.mask[hole+3],255);assert.equal(data.mask[3],0);
  assert.deepEqual([...data.donor.slice(hole,hole+4)],[20,120,80,255]);
  for(let i=0;i<w*h;i++)if(i!==12)assert.equal(data.mask[i*4+3],0);
  assert.equal(buildHealingPixels(src,src,w,h),null);
});
test('dynamic follows the actual nearest complementary positive, including aligned rest',()=>{
 const asset={width:100,height:80,origin:{x:0,y:0},matter:{complementId:'plus'}};
 const frame={unmap:p=>p,clip:{transform:{x:0,y:0}},transform:{x:0,y:0}};
 const complement={origin:{x:20,y:10}};
 const at=(x,y)=>({clip:{assetId:'plus'},map:()=>({x,y})});
 const get=()=>complement;
 assert.deepEqual(healingMotion('dynamic',0,frame,asset,[at(20,10)],get),{x:0,y:0});
 assert.deepEqual(healingMotion('dynamic',0,frame,asset,[at(90,90),at(40,2)],get),{x:.2,y:-.1});
 assert.deepEqual(healingMotion('natural',.4,frame,asset,[],get),{x:0,y:0});
 const a=healingMotion('dream',0,frame,asset,[],get),b=healingMotion('dream',1,frame,asset,[],get);
 assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1e-8);
});
test('artistic cadence is periodic and fixes an integer number of poses per scene',()=>{
  for(const fps of [4,8,12,30]){
    const count=fps*4;assert.equal(stopMotionPhase(0,4000,fps),0);assert.equal(stopMotionPhase(1,4000,fps),0);
    assert.equal(stopMotionPhase(.999999,4000,fps),(count-1)/count);
    assert.equal(stopMotionPhase(.01,4000,fps),Math.floor(.01*count)/count);
    assert.equal(stopMotionPhase(.345,4000,fps),stopMotionPhase(1.345,4000,fps));
  }
  assert.throws(()=>stopMotionPhase(.2,4000,5),/Cadence/);
});
test('bounded undo/redo history clears future after a new gesture',()=>{
 const h=new EditHistory(2);
 h.commit('a');h.commit('b');h.commit('c');assert.deepEqual(h.states(),['b','c']);
 assert.equal(h.undo('d'),'c');assert.equal(h.undo('c'),'b');assert.equal(h.undo('b'),null);
 assert.equal(h.redo('b'),'c');h.commit('c');assert.equal(h.canRedo,false);
});

test('corrective brush paints and erases in place without touching distant pixels',()=>{
 const proposal={width:20,height:20,mask:new Uint8Array(400)},asset={width:20,height:20};
 correctProposal(proposal,asset,[{x:0,y:0}],true);assert.equal(proposal.mask[10*20+10],255);assert.equal(proposal.mask[0],0);
 correctProposal(proposal,asset,[{x:0,y:0}],false);assert.equal(proposal.mask[10*20+10],0);
});
