import test from 'node:test';
import assert from 'node:assert/strict';
import {scopeFrame,scopeIds} from '../src/editor/scope.js';

const frames=[
  {id:'a',parentId:null},{id:'b',parentId:'a'},
  {id:'c',parentId:'b'},{id:'d',parentId:'a'},{id:'e',parentId:null}
];
test('a touched descendant selects only its direct ancestor at the current level',()=>{
  assert.equal(scopeFrame(frames,frames[2]).id,'a');
  assert.equal(scopeFrame(frames,frames[2],'a').id,'b');
  assert.equal(scopeFrame(frames,frames[2],'b').id,'c');
});
test('a focused composition cannot select its own backdrop or external actors',()=>{
  assert.equal(scopeFrame(frames,frames[0],'a'),null);
  assert.equal(scopeFrame(frames,frames[4],'a'),null);
  assert.deepEqual([...scopeIds(frames,'a')],['b','c','d']);
  assert.deepEqual([...scopeIds(frames,'b')],['c']);
  assert.equal(scopeIds(frames,null),null);
});
