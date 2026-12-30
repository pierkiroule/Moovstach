import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createClip, createProject, createDocument, validateDocument, migrateDocument,
  serializeDocument, deserializeDocument, DOCUMENT_VERSION,
} from '../src/core/index.js';

const clip = (id, extra = {}) => createClip({id, transform: {x: 12, y: 24}, assetId: 'a1', ...extra});
const asset = (id, extra = {}) => ({id, name: 'photo', width: 200, height: 300, ...extra});
const base = () => createDocument({
  project: createProject([clip('c1')], 6000),
  assets: [asset('a1')],
  reserve: ['a1'],
  effects: [['c1', {mode: 3, intensity: .6, heal: 'off'}]],
  shapes: [['c1', {cycles: 2, offset: .1, keys: [{phase: 0, field: [0, 0]}, {phase: .5, field: [1, 2]}]}]],
  binder: {mode: 'wake', intensity: .4},
  cadence: 12,
  selected: 'c1',
  look: 'mirage',
});

test('document wraps a project with its edition state', () => {
  const document = base();
  assert.equal(document.version, DOCUMENT_VERSION);
  assert.equal(document.app, 'daliloop');
  assert.equal(document.project.durationMs, 6000);
  assert.deepEqual(document.reserve, ['a1']);
  assert.equal(document.cadence, 12);
  assert.equal(document.binder.mode, 'wake');
  assert.equal(document.look, 'mirage');
});

test('document refuses dangling edition state', () => {
  const document = base();
  document.effects = [['ghost', {mode: 3, intensity: .5}]];
  assert.throws(() => validateDocument(document), /unknown clip/);
  const reserve = base();
  reserve.reserve = ['missing'];
  assert.throws(() => validateDocument(reserve), /without media/);
  const cadence = base();
  cadence.cadence = 7;
  assert.throws(() => validateDocument(cadence), /cadence/);
  const look = base();
  look.look = 42;
  assert.throws(() => validateDocument(look), /look/);
  const shape = base();
  shape.shapes[0][1].keys[1].phase = 0;
  assert.throws(() => validateDocument(shape), /unsorted/);
});

test('round trip keeps every value and rejects corrupt json', () => {
  const document = base();
  assert.deepEqual(deserializeDocument(serializeDocument(document)), document);
  assert.throws(() => deserializeDocument('{"version":99}'), /Unsupported/);
  assert.throws(() => deserializeDocument('null'), /Unsupported/);
});

test('a bare v1 project migrates without inventing media', () => {
  const legacy = createProject([clip('c1')], 4000);
  const document = migrateDocument(legacy);
  assert.equal(document.version, DOCUMENT_VERSION);
  assert.deepEqual(document.project.roots, legacy.roots);
  assert.deepEqual(document.assets, []);
  assert.deepEqual(document.reserve, []);
  assert.equal(document.cadence, 8);
  assert.equal(document.binder.mode, 'mosh');
  // Already-migrated documents pass through untouched.
  assert.deepEqual(migrateDocument(document), document);
});
