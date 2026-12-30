import test from 'node:test';
import assert from 'node:assert/strict';
import {workbenchState} from '../src/editor/workbench.js';

test('composition offers cutting and keeping, not recording',()=>{
  const state=workbenchState({phase:'compose',selected:true,children:true});
  assert.equal(state.canCut,true);assert.equal(state.canStash,true);
  assert.equal(state.canRecord,false);assert.equal(state.canEnter,true);
});
test('animation offers recording on the selected piece and keeps reusable loops, but no cut',()=>{
  const state=workbenchState({phase:'animate',selected:true});
  assert.equal(state.canCut,false);assert.equal(state.canStash,true);
  assert.equal(state.canRecord,true);assert.equal(state.canEnter,false);
});
test('each active tool replaces the idle actions and shows one instruction',()=>{
  for(const tool of ['record','subclip','erase','flow','typo','frames']){
    const state=workbenchState({phase:tool==='record'?'animate':'compose',workshop:'animate',tool,selected:true,children:true});
    assert.equal(state.active,tool);assert.equal(state.idle,false);
    assert.ok(state.hint);assert.equal(state.canCut,false);
    assert.equal(state.canRecord,false);assert.equal(state.canEnter,false);
  }
});
test('an empty collage or no selection has no matter actions',()=>{
  for(const phase of ['compose','animate']){
    const state=workbenchState({phase,empty:true});
    assert.equal(state.canMore,false);assert.equal(state.canRecord,false);
    assert.equal(state.canCut,false);assert.equal(state.canStash,false);
    assert.match(state.hint,/photo/);
  }
});
