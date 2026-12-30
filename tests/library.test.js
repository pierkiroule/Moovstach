import test from 'node:test';
import assert from 'node:assert/strict';
import {createClip, cloneClip, groupClips, offsetRoots, evaluateScene} from '../src/core/index.js';

const ids = () => { let n = 0; return () => 'id' + (++n); };
const sample = () => createClip({
  id: 'root', name: 'Racine', assetId: 'a1',
  transform: {x: 40, y: 10},
  tracks: [{channel: 'x', keys: [{phase: 0, value: 30}, {phase: .5, value: 50}]}],
  children: [createClip({id: 'child', name: 'Enfant', assetId: 'a2'})],
});

test('cloneClip renews ids at every depth and preserves geometry', () => {
  const map = new Map();
  const copy = cloneClip(sample(), ids(), map);
  assert.notEqual(copy.id, 'root');
  assert.notEqual(copy.children[0].id, 'child');
  assert.equal(map.get('root'), copy.id);
  assert.equal(map.get('child'), copy.children[0].id);
  assert.deepEqual({...copy.transform}, {x: 40, y: 10, rotation: 0, scaleX: 1, scaleY: 1});
  assert.deepEqual(copy.tracks[0].keys.map(k => k.value), [30, 50]);
  assert.equal(copy.children[0].children.length, 0);
});

test('cloneClip never shares mutable arrays with its source', () => {
  const source = sample();
  const copy = cloneClip(source, ids());
  copy.tracks[0].keys.push({phase: .75, value: 0});
  copy.children[0].name = 'autre';
  assert.equal(source.tracks[0].keys.length, 2);
  assert.equal(source.children[0].name, 'Enfant');
});

test('a composition groups its roots without moving them', () => {
  const first = createClip({id: 'one', name: 'Un', assetId: 'a1', transform: {x: 90, y: 120}});
  const second = createClip({id: 'two', name: 'Deux', assetId: 'a2', transform: {x: 30, y: 20}});
  const {clip, map} = groupClips([first, second], {id: 'group', name: 'Scène', newId: ids()});
  assert.equal(clip.assetId, null);
  assert.equal(clip.children.length, 2);
  assert.equal(map.size, 2);
  const frames = evaluateScene([clip], 0);
  assert.deepEqual(frames.map(f => f.id), ['group', 'id1', 'id2']);
  assert.deepEqual({x: frames[1].world[4], y: frames[1].world[5]}, {x: 90, y: 120});
  assert.deepEqual({x: frames[2].world[4], y: frames[2].world[5]}, {x: 30, y: 20});
});

test('offsetRoots shifts static position and recorded translation together', () => {
  const roots = offsetRoots([sample()], 12);
  assert.equal(roots[0].transform.x, 52);
  assert.deepEqual(roots[0].tracks[0].keys.map(k => k.value), [42, 62]);
  assert.throws(() => groupClips([]), /vide/);
});

test('capturing a living branch preserves ancestor motion and drops siblings', async () => {
  const {captureBranch,validateActorTree,maskEmpty,createProject}=await import('../src/core/index.js');
  const root=sample();
  root.children[0].sourceId=root.id;
  root.children.push(createClip({id:'sibling',assetId:'a3'}));
  const branch=captureBranch([root],'child');
  assert.equal(branch.children.length,1);
  assert.equal(branch.children[0].sourceId,root.id);
  assert.equal(maskEmpty(branch.mask),true);
  assert.equal(branch.assetId,root.assetId);
  assert.equal(root.mask,undefined);
  validateActorTree([branch]);createProject([branch]);
  for(const phase of [0,.25,.5,.75]){
    const before=evaluateScene([root],phase).find(f=>f.id==='child');
    const after=evaluateScene([branch],phase).find(f=>f.id==='child');
    assert.deepEqual(after.world,before.world);
  }
  const {clip}=groupClips([branch],{newId:ids()});
  validateActorTree([clip]);
  assert.throws(()=>captureBranch([root],'missing'),/introuvable/);
});
