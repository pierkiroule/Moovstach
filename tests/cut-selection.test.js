import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyProposal,combineProposals,correctProposal,hasSelection,proposalSize} from '../src/cutter/proposal.js';
import {actorMask} from '../src/cutter/symbols.js';
import {maskBytes} from '../src/core/actor.js';
import {EditHistory} from '../src/editor/history.js';
import {readFileSync} from 'node:fs';
const asset=(w,h)=>({width:w,height:h,source:{width:w,height:h}});
const raster=(w,h,bytes)=>({width:w,height:h,mask:Uint8Array.from(bytes)});
test('multiple disjoint lasso and shape areas are merged into one mask without modifying operands',()=>{
  const a=asset(5,3),left=raster(5,3,[255,255,0,0,0,255,255,0,0,0,0,0,0,0,0]),right=raster(5,3,[0,0,0,0,0,0,0,0,255,255,0,0,0,255,255]);
  const combined=combineProposals(a,left,right);
  assert.deepEqual([...combined.mask],[255,255,0,0,0,255,255,0,255,255,0,0,0,255,255]);
  assert.equal(left.mask[9],0);assert.equal(right.mask[0],0);
  assert.deepEqual(maskBytes(actorMask(a,combined)),combined.mask);
});
test('subtraction makes a hole and preserves soft edge coverage',()=>{
  const a=asset(3,3),base=raster(3,3,[255,255,255,255,255,255,255,255,255]),hole=raster(3,3,[0,0,0,0,255,128,0,0,0]);
  const cut=combineProposals(a,base,hole,'subtract');
  assert.deepEqual([...cut.mask],[255,255,255,255,0,127,255,255,255]);
  assert.deepEqual(combineProposals(a,cut,hole,'subtract').mask,cut.mask);
  assert.ok(!hasSelection(combineProposals(a,null,hole,'subtract')));
});
test('smart and AI masks use the canonical high resolution grid without reducing later lasso detail',()=>{
  const a=asset(1600,800),base=emptyProposal(a);
  assert.deepEqual(proposalSize(a),{width:768,height:384});
  base.mask[0]=255;
  const coarse=raster(2,1,[0,255]),combined=combineProposals(a,base,coarse);
  assert.equal(combined.width,768);assert.equal(combined.height,384);
  assert.equal(combined.mask[0],255);assert.equal(combined.mask[767],255);
  assert.ok(combined.mask[384]>0&&combined.mask[384]<255);
  assert.equal(base.mask[767],0);
});
test('paint and erase work without requiring an earlier lasso and preserve antialias coverage',()=>{
  const a=asset(40,40),p=emptyProposal(a);
  correctProposal(p,a,[{x:-10,y:0},{x:10,y:0}],true,.07);
  assert.ok(hasSelection(p));
  assert.equal(p.mask[20*40+20],255);
  assert.ok(p.mask.some(v=>v>0&&v<255));
  correctProposal(p,a,[{x:0,y:0}],false,.07);
  assert.equal(p.mask[20*40+20],0);
  assert.equal(p.mask[20*40+10],255);
});
test('selection undo and redo keep previous masks independently of later edits',()=>{
  const a=asset(3,1),h=new EditHistory(),one=raster(3,1,[255,0,0]),two=combineProposals(a,one,raster(3,1,[0,255,0]));
  h.commit({proposal:one});
  h.commit({proposal:two});
  const three=combineProposals(a,two,raster(3,1,[255,0,0]),'subtract');
  assert.deepEqual([...h.undo({proposal:three}).proposal.mask],[255,255,0]);
  assert.deepEqual([...h.undo({proposal:two}).proposal.mask],[255,0,0]);
  assert.deepEqual([...h.redo({proposal:one}).proposal.mask],[255,255,0]);
  assert.deepEqual([...h.redo({proposal:two}).proposal.mask],[0,255,0]);
});
test('all Cut tools share the same operation buttons and an explicit Done',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8'),main=readFileSync(new URL('../src/editor/main.js',import.meta.url),'utf8');
  for(const name of ['lasso','shape','brush','magnetic','ai'])assert.match(html,new RegExp('option value="'+name+'"'));
  assert.match(html,/data-correction="add"/);assert.match(html,/data-correction="subtract"/);
  assert.match(html,/id="shape-apply"/);assert.match(html,/id="cut-undo"/);assert.match(html,/id="validate-cut"/);
  assert.match(main,/correcting=method==='brush'/);
  assert.match(main,/cutAnalysisPending=false;pending=false;refresh\(\);render\(\);message\('Analysis stopped. Previous selection kept.'/);
});
