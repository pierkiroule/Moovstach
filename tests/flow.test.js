import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createFlow, paintFlow, flushFlow, flowAt, flowOffset, flowEmpty, validateFlowField,
  createActor, validateActorTree, MAX_FLOW,
} from '../src/core/index.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('a fresh field is inert everywhere', () => {
  const flow = createFlow(8, 8);
  assert.deepEqual(flowAt(flow, .5, .5), {x: 0, y: 0});
  assert.ok(flowEmpty(flow));
  assert.equal(flowOffset(flow, .5, .5, .25).x, 0);
  assert.throws(() => createFlow(MAX_FLOW + 1, 4));
});

test('painting points the field towards the gesture and stays local', () => {
  const flow = createFlow(32, 32);
  paintFlow(flow, [{x: .5, y: .5, r: .15, dx: 1, dy: 0, amount: 1}]);
  const centre = flowAt(flow, .5, .5);
  assert.ok(centre.x > .9, 'centre follows the stroke');
  near(centre.y, 0, 1e-6);
  const far = flowAt(flow, .05, .05);
  near(far.x, 0);
  assert.ok(!flowEmpty(flow));
  assert.equal(flow.version, 1);
});

test('the vector is bounded no matter how long the stroke is', () => {
  const flow = createFlow(16, 16);
  for (let i = 0; i < 20; i++) paintFlow(flow, [{x: .5, y: .5, r: .5, dx: 4, dy: -4, amount: 1}]);
  const vector = flowAt(flow, .5, .5);
  assert.ok(vector.x <= 1 + 1e-9 && vector.x >= -1 - 1e-9);
  assert.ok(vector.y <= 1 + 1e-9 && vector.y >= -1 - 1e-9);
});

test('the offset closes the loop exactly at phase 0 and 1', () => {
  const flow = createFlow(16, 16);
  paintFlow(flow, [{x: .5, y: .5, r: .4, dx: 1, dy: .5, amount: 1}]);
  assert.equal(flowOffset(flow, .5, .5, 0).x, 0);
  assert.equal(flowOffset(flow, .5, .5, 1).x, 0);
  const peak = flowOffset(flow, .5, .5, .25, .05);
  assert.ok(Math.abs(peak.x) > 0, 'the field moves at quarter phase');
  near(flowOffset(flow, .5, .5, .75, .05).x, -peak.x, 1e-6);
});

test('flush keeps the painted field across a serialisation round trip', () => {
  const flow = createFlow(16, 16);
  paintFlow(flow, [{x: .3, y: .7, r: .2, dx: -1, dy: 1, amount: .8}]);
  flushFlow(flow);
  const restored = {...structuredClone(flow)};
  const before = flowAt(flow, .3, .7), after = flowAt(restored, .3, .7);
  near(before.x, after.x, 1e-6);
  near(before.y, after.y, 1e-6);
  assert.equal(restored.data.length, Math.ceil(16 * 16 * 2 / 3) * 4);
  assert.ok(Math.abs(after.y) > .1);
});

test('validation refuses oversized or truncated fields on actors', () => {
  const flow = createFlow(8, 8);
  validateFlowField(flow);
  const actor = createActor({id: 'a', assetId: 'x', flow});
  validateActorTree([actor]);
  assert.throws(() => validateActorTree([createActor({id: 'b', assetId: 'x', flow: {w: 200, h: 200, data: 'AAAA'}})]), /size/);
  assert.throws(() => validateActorTree([createActor({id: 'c', assetId: 'x', flow: {w: 4, h: 4, data: 'AAAA'}})]), /payload/);
});
