import test from 'node:test';
import assert from 'node:assert/strict';
import {LoopClock} from '../src/core/index.js';
import {freezeDisplayedLoop,startLoopMotion} from '../src/editor/loop-gesture.js';

test('freeze holds the exact displayed frame instead of advancing the moving target',()=>{
  const clock=new LoopClock(4000);clock.play(1000);
  assert.equal(freezeDisplayedLoop(clock,.25,2100),true);
  assert.equal(clock.playing,false);assert.equal(clock.phase(9000),.25);
  assert.equal(freezeDisplayedLoop(clock,.5,10000),false);
  assert.equal(clock.phase(12000),.25);
});
test('a tap and small jitter never start recording, regardless of hold duration',()=>{
  const g={moved:false,start:0,screenStarts:new Map([[1,{x:10,y:10}]])};
  assert.equal(startLoopMotion(g,1,{x:10,y:10},5000),false);
  assert.equal(startLoopMotion(g,1,{x:12,y:14},8000),false);
  assert.equal(g.moved,false);assert.equal(g.start,0);
});
test('first meaningful movement starts a fresh recording, not the preceding hold',()=>{
  const g={moved:false,start:0,screenStarts:new Map([[1,{x:10,y:10}],[2,{x:100,y:100}]])};
  assert.equal(startLoopMotion(g,2,{x:100,y:100},8000),false);
  assert.equal(startLoopMotion(g,2,{x:111,y:100},8100),true);
  assert.equal(g.start,8084);assert.equal(g.moved,true);
  assert.equal(startLoopMotion(g,1,{x:10,y:10},8500),true);
  assert.equal(g.start,8084);
});
