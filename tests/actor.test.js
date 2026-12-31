import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createActor, createMask, maskAt, maskBytes, maskFromBytes, maskPolygon, maskSize,
  composeMasks, unionMasks, subtractMasks, invertMask, cutActor, eraseActor,
  effectiveMask, maskEmpty, ungroupActor, cloneActor, validateActorTree, actorPhase, MAX_MASK, cutGroup, dilateMask,assetMaskSize,resampleMask,
} from '../src/core/index.js';
import {encodeBytes, decodeBytes} from '../src/core/base64.js';
import {invertMatrix, multiply} from '../src/core/index.js';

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

test('mask size keeps the aspect ratio and the 768 ceiling', () => {
  assert.deepEqual(maskSize(600, 900), {w: 512, h: 768});
  assert.deepEqual(maskSize(900, 600), {w: 768, h: 512});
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
  assert.equal(maskAt(third.mask, .6, .5), 0);
  assert.ok(maskAt(third.mask, .4, .5)>0&&maskAt(third.mask, .4, .5)<255,'edge pixels retain partial coverage');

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
  assert.throws(() => validateActorTree([{...createActor({id: 'y', assetId: 'a'}), originId: 3}]), /origin/);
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

const box = (x0, y0, x1, y1) => [
  {x: x0, y: y0}, {x: x1, y: y0}, {x: x1, y: y1}, {x: x0, y: y1},
];

test('cutting a group projects the contour into every leaf and keeps textures shared', () => {
  const sizes = {a1: {width: 100, height: 100}, a2: {width: 100, height: 100}};
  const left = createActor({id: 'l', assetId: 'a1', transform: {x: -100, y: 0}});
  const right = createActor({id: 'r', assetId: 'a2', transform: {x: 100, y: 0}});
  const group = createActor({id: 'g', name: 'Duo', children: [left, right]});
  const sub = cutGroup(group, {points: box(-150, -50, -100, 50), newId: ids(), dims: id => sizes[id]});

  assert.ok(!['g','l','r'].includes(sub.id), 'the cut container gets a fresh id');
  assert.equal(sub.children.length, 1, 'untouched leaves are not cloned');
  assert.equal(sub.children[0].assetId, 'a1');
  assert.equal(sub.children[0].originId, 'l', 'lineage is kept without a cycle');
  assert.equal(sub.children[0].mask.w, 100);
  assert.equal(maskAt(sub.children[0].mask, .1, .5), 255, 'left leaf keeps the region');
  assert.equal(maskAt(sub.children[0].mask, .9, .5), 0, 'outside is gone');
  assert.ok(left.holes && maskAt(left.holes, .1, .5) === 255, 'extract punches the originals');
  assert.equal(right.holes, undefined);
  assert.equal(group.children.at(-1), sub);
  validateActorTree([group]);
});

test('group cut honours rotation and scale of the group and of its leaves', () => {
  const sizes = {a1: {width: 100, height: 100}};
  const leaf = createActor({id: 'l', assetId: 'a1', transform: {x: 40, y: 0}, pivot: {x: 10, y: 0}});
  const group = createActor({id: 'g', children: [leaf], transform: {x: 200, y: 100, rotation: Math.PI / 2, scaleX: 2, scaleY: 2}});
  // The pivot puts the leaf centre at (30,0) in group space.
  const sub = cutGroup(group, {points: box(20, -10, 40, 10), mode: 'duplicate', newId: ids(), dims: id => sizes[id]});
  assert.equal(maskAt(sub.children[0].mask, .5, .5), 255);
  assert.equal(leaf.holes, undefined, 'duplicate leaves the group untouched');
  validateActorTree([group]);
});

test('a group cut respects what its leaves still show and nests groups', () => {
  const sizes = {a1: {width: 80, height: 80}, a2: {width: 80, height: 80}};
  const inner = createActor({id: 'inner', children: [
    createActor({id: 'x', assetId: 'a1', transform: {x: -40, y: 0}}),
    createActor({id: 'y', assetId: 'a2', transform: {x: 40, y: 0}}),
  ]});
  const outer = createActor({id: 'outer', children: [inner]});
  const sub = cutGroup(outer, {points: box(-90, -40, 0, 40), newId: ids(), dims: id => sizes[id]});
  const leaves = [];
  const collect = node => { if (node.assetId) leaves.push(node); node.children.forEach(collect); };
  collect(sub);
  assert.equal(leaves.length, 1, 'the nested group keeps only the cut leaf');
  assert.equal(leaves[0].assetId, 'a1');
  assert.ok(maskAt(leaves[0].mask, .5, .5) === 255);
  validateActorTree([outer]);
});

test('invertMatrix undoes a composition and refuses degenerate matrices', () => {
  const m = multiply([2, 0, 0, 2, 10, 20], [0, 1, -1, 0, 5, 0]);
  const back = invertMatrix(m);
  const round = multiply(m, back);
  for (let i = 0; i < 6; i++) near(round[i], [1, 0, 0, 1, 0, 0][i]);
  assert.throws(() => invertMatrix([0, 0, 0, 0, 0, 0]));
});

test('the parent hole grows past the cut so the two borders overlap', () => {
  const cut = maskPolygon(16, 16, [{x: 0, y: -.5}, {x: .5, y: -.5}, {x: .5, y: .5}, {x: 0, y: .5}]);
  const wide = dilateMask(cut, 2);
  assert.equal(maskAt(cut, .5, .5), 255);
  assert.equal(maskAt(wide, .5, .5), 255);
  assert.equal(maskAt(wide, .45, .5), 255, 'the hole reaches beyond the piece');
  assert.equal(maskAt(cut, .45, .5), 0);
  assert.equal(maskBytes(dilateMask(cut, 0)).length, 256);
});

test('group cut recurses through an invisible photographic carrier without cloning uncut children',()=>{
  const carrier=createActor({id:'c',assetId:'a1',mask:createMask(1,1,0),children:[
    createActor({id:'a',assetId:'a1',sourceId:'c',transform:{x:-40,y:0}}),
    createActor({id:'b',assetId:'a1',sourceId:'c',transform:{x:40,y:0}})
  ]});
  const group=createActor({id:'g',children:[carrier]});
  const sub=cutGroup(group,{points:box(-80,-30,-12,30),newId:ids(),dims:()=>({width:60,height:60})});
  assert.equal(sub.children.length,1);
  const parent=sub.children[0];
  assert.ok(maskEmpty(parent.mask));
  assert.equal(parent.children.length,1);
  assert.equal(parent.children[0].sourceId,parent.id);
  assert.equal(parent.children[0].originId,'a');
  assert.equal(carrier.children[1].holes,undefined);
  validateActorTree([group]);
});

test('a photographic composition cuts its own pixels and its moving descendants',()=>{
  const moving=createActor({id:'m',assetId:'child',transform:{x:50,y:0},
    tracks:[{channel:'x',keys:[{phase:0,value:50},{phase:.5,value:60}]}]});
  const parent=createActor({id:'p',assetId:'parent',transform:{x:90,y:100},children:[moving]});
  const group=cutGroup(parent,{points:box(-25,-20,80,20),newId:ids(),dims:()=>({width:100,height:100})});
  assert.equal(group.children.length,2);
  const [own,child]=group.children;
  assert.equal(own.assetId,'parent');
  assert.equal(own.sourceId,'p');
  assert.equal(own.transform.x,0,'root transform inherited, not repeated');
  assert.deepEqual(own.tracks,[]);
  assert.equal(maskAt(own.mask,.5,.5),255);
  assert.equal(maskAt(effectiveMask(parent),.5,.5),0);
  assert.equal(child.assetId,'child');
  assert.deepEqual(child.tracks,moving.tracks);
  validateActorTree([parent]);
});

test('a missed composite contour does not change originals',()=>{
  const parent=createActor({id:'p',assetId:'a',children:[createActor({id:'c',assetId:'a'})]});
  const before=structuredClone(parent);
  assert.throws(()=>cutGroup(parent,{points:box(500,500,600,600),newId:ids(),dims:()=>({width:100,height:100})}),/Aucune matière/);
  assert.deepEqual(parent,before);
});

test('a duplicate cut of photographic composition leaves source and child intact',()=>{
  const parent=createActor({id:'p',assetId:'a',children:[createActor({id:'c',assetId:'a',sourceId:'p'})]});
  const sub=cutGroup(parent,{points:box(-30,-30,30,30),mode:'duplicate',newId:ids(),dims:()=>({width:100,height:100})});
  assert.equal(parent.holes,undefined);
  assert.equal(parent.children[0].holes,undefined);
  assert.equal(sub.children[0].sourceMode,'duplicate');
  validateActorTree([parent]);
});


test('mask resolution is based on actual photograph pixels, not the small logical stage coordinates',()=>{
  assert.deepEqual(assetMaskSize({width:260,height:130,source:{width:2048,height:1024}}),{w:768,h:384});
});
test('diagonal live cuts contain fractional antialiased edge pixels and solid interiors',()=>{
  const mask=maskPolygon(768,384,[{x:-.4,y:-.4},{x:.4,y:.4},{x:-.4,y:.4}]);
  assert.ok(maskBytes(mask).some(a=>a>0&&a<255));
  assert.equal(maskAt(mask,.2,.7),255);
  assert.equal(maskAt(mask,.8,.2),0);
});
test('recutting a legacy 192 mask with holes preserves old geometry and uses the new resolution',()=>{
  const parent=createActor({id:'p',assetId:'original',mask:maskPolygon(192,96,box(-.5,-.5,.4,.5))});
  eraseActor(parent,maskPolygon(192,96,box(-.5,-.5,-.25,.5)));
  const child=cutActor(parent,{id:'fresh',mask:maskPolygon(768,384,box(-.5,-.4,.5,.4))});
  assert.equal(child.assetId,'original');
  assert.equal(child.mask.w,768);
  assert.equal(maskAt(child.mask,.1,.5),0);
  assert.equal(maskAt(child.mask,.99,.5),0);
  assert.equal(maskAt(child.mask,.5,.5),255);
  assert.equal(parent.mask.w,192);
  assert.equal(parent.holes.w,768);
  assert.equal(maskAt(effectiveMask(parent),.5,.5),0);
  assert.equal(resampleMask(parent.mask,192,96),parent.mask);
  validateActorTree([parent]);
});
test('group recut uses each leaf native pixels and does not flatten independent images',()=>{
  const left=createActor({id:'left',assetId:'a',mask:createMask(192,96)});
  const group=createActor({id:'group',children:[left]});
  const sub=cutGroup(group,{points:box(-50,-25,50,25),dims:()=>({width:100,height:50,source:{width:1024,height:512}}),newId:ids()});
  assert.equal(sub.children[0].mask.w,768);
  assert.equal(sub.children[0].assetId,'a');
  assert.ok(left.holes);
  validateActorTree([group]);
});
