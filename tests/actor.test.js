import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createActor, createMask, maskAt, maskBytes, maskFromBytes, maskPolygon, maskSize,
  composeMasks, unionMasks, subtractMasks, invertMask, cutActor, eraseActor,
  effectiveMask, ungroupActor, cloneActor, validateActorTree, actorPhase, MAX_MASK,
} from '../src/core/index.js';
import {encodeBytes, decodeBytes} from '../src/core/base64.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
const ids = () => { let n = 0; return () => 'id' + (++n); };
const full = (w = 8, h = 8) => createMask(w, h, 255);
const blank = (w = 8, h = 8) => createMask(w, h, 0);

test('base64 survives every padding case', () => {
  for (let length = 0; length < 9; length++) {
    const bytes = Uint8Array.from({length}, (_, i) => (i * 37 + 11) & 255);
    assert.deepEqual([...decodeBytes(encodeBytes(bytes))], [...bytes]);
  }
  assert.throws(() => decodeBytes('abc'));
  assert.throws(() => decodeBytes('!!!!'));
});

test('mask size keeps the aspect ratio and the 192 ceiling', () => {
  assert.deepEqual(maskSize(600, 900), {w: 128, h: 192});
  assert.deepEqual(maskSize(900, 600), {w: 192, h: 128});
  assert.deepEqual(maskSize(40, 40), {w: 40, h: 40});
  assert.throws(() => createMask(MAX_MASK + 1, 4));
});

test('polygon fill stays inside its contour and maskAt reads centred pixels', () => {
  const mask = maskPolygon(20, 20, [{x: -.4, y: -.4}, {x: .4, y: -.4}, {x: .4, y: .4}, {x: -.4, y: .4}]);
  assert.equal(maskAt(mask, .5, .5), 255);
  assert.equal(maskAt(mask, .05, .05), 0);
  assert.equal(maskAt(null, .5, .5), 255);
});

test('extract removes the region from the parent, duplicate leaves it intact', () => {
  const parent = createActor({id: 'p', assetId: 'a', mask: full()});
  const cut = maskPolygon(8, 8, [{x: -.5, y: -.5}, {x: 0, y: -.5}, {x: 0, y: .5}, {x: -.5, y: .5}]);
  const extracted = cutActor(parent, {id: 'c1', mask: cut});
  assert.equal(extracted.sourceId, 'p');
  assert.equal(extracted.sourceMode, 'extract');
  assert.ok(parent.holes);
  assert.equal(maskAt(effectiveMask(parent), .1, .5), 0);
  assert.equal(maskAt(effectiveMask(parent), .9, .5), 255);
  assert.equal(maskAt(extracted.mask, .1, .5), 255);
  assert.equal(maskAt(extracted.mask, .9, .5), 0);

  const other = createActor({id: 'q', assetId: 'a'});
  cutActor(other, {id: 'c2', mask: cut, mode: 'duplicate'});
  assert.equal(other.holes, undefined);
  assert.equal(maskAt(effectiveMask(other), .1, .5), 255);
});

test('a cut only sees what its parent still shows, erased pixels included', () => {
  const parent = createActor({id: 'p', assetId: 'a', mask: full()});
  const right = maskPolygon(8, 8, [{x: 0, y: -.5}, {x: .5, y: -.5}, {x: .5, y: .5}, {x: 0, y: .5}]);
  eraseActor(parent, right);
  const child = cutActor(parent, {id: 'c', mask: right});
  assert.equal(maskAt(child.mask, .1, .5), 0, 'erased matter cannot be cut back in');
  const left = maskPolygon(8, 8, [{x: -.5, y: -.5}, {x: 0, y: -.5}, {x: 0, y: .5}, {x: -.5, y: .5}]);
  const kept = cutActor(parent, {id: 'd', mask: left});
  assert.equal(maskAt(kept.mask, .1, .5), 255);
});

test('three nested cuts keep a stable lineage and avoid cycles', () => {
  const root = createActor({id: 'root', assetId: 'a'});
  const first = cutActor(root, {id: 'a1', mask: maskPolygon(8, 8, [{x: -.5, y: -.5}, {x: .5, y: 0}, {x: -.5, y: .5}])});
  root.children.push(first);
  const second = cutActor(first, {id: 'a2', mask: maskPolygon(8, 8, [{x: -.4, y: -.3}, {x: 0, y: -.3}, {x: 0, y: .2}])});
  first.children.push(second);
  const third = cutActor(second, {id: 'a3', mask: maskPolygon(8, 8, [{x: -.3, y: -.2}, {x: -.1, y: -.2}, {x: -.1, y: .1}])});
  second.children.push(third);
  validateActorTree([root]);
  assert.equal(third.sourceId, 'a2');
  assert.equal(maskAt(third.mask, .4, .5), 0);

  for (const parent of [root, first, second]) {
    assert.ok(maskBytes(parent.holes).some(v => v > 0), 'each cut leaves a hole in its parent');
  }
  assert.equal(third.holes, undefined, 'the last cut is the current tip');
});

test('validation rejects a reference that is not an ancestor and bad masks', () => {
  const root = createActor({id: 'root', assetId: 'a'});
  const orphan = createActor({id: 'o', assetId: 'a', sourceId: 'root'});
  root.children.push(createActor({id: 'x', assetId: 'a', sourceId: 'o'}));
  assert.throws(() => validateActorTree([root]), /ancestor/);
  assert.throws(() => validateActorTree([createActor({id: 'z', assetId: 'a', mask: {w: 4, h: 4, data: 'AA=='}})]), /payload|size/);
  assert.throws(() => validateActorTree([{...createActor({id: 'y', assetId: 'a'}), phase: 1}]), /phase/);
});

test('cloneActor renames every actor, remaps internal sources and stays independent', () => {
  const root = createActor({id: 'root', assetId: 'a'});
  const child = cutActor(root, {id: 'child', mask: bottomHalf()});
  root.children.push(child);
  const copy = cloneActor(root, ids());
  assert.equal(copy.children[0].sourceId, copy.id);
  copy.children[0].mask = invertMask(copy.children[0].mask);
  assert.equal(maskAt(root.children[0].mask, .5, .9), 255);
  assert.equal(maskAt(copy.children[0].mask, .5, .9), 0);
  validateActorTree([copy]);
});

test('ungroup bakes the group transform, folds its loop and drops the group source', () => {
  const child = createActor({id: 'c', assetId: 'a', transform: {x: 10, y: 0}, sourceId: 'g'});
  const group = createActor({
    id: 'g', name: 'Groupe', transform: {x: 5, y: 7, rotation: Math.PI / 2, scaleX: 2, scaleY: 2},
    tracks: [{channel: 'x', keys: [{phase: 0, value: 100}, {phase: .5, value: 120}], cycles: 1, offset: 0}],
    children: [child],
  });
  const [baked] = ungroupActor(group, {newId: () => 'n'});
  near(baked.transform.x, 5);
  near(baked.transform.y, 7 + 20);
  near(baked.transform.scaleX, 2);
  const x = baked.tracks.find(t => t.channel === 'x');
  assert.ok(x);
  assert.equal(x.keys[0].value, 105);
  assert.equal(baked.sourceId, undefined);
});

test('a clone keeps its own phase so loops can drift apart', () => {
  const actor = createActor({id: 'a', assetId: 'x', phase: .25});
  near(actorPhase(actor, .5), .75);
  near(actorPhase(actor, .9), .15);
  actor.phase = .25; actor.speed = 2;
  near(actorPhase(actor, .4), .05);
});

function bottomHalf() {
  return maskPolygon(8, 8, [{x: -.5, y: 0}, {x: .5, y: 0}, {x: .5, y: .5}, {x: -.5, y: .5}]);
}
