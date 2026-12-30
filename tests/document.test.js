import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createClip, createProject, createDocument, validateDocument, migrateDocument,
  serializeDocument, deserializeDocument, DOCUMENT_VERSION,
  createActor, createMask, cutActor, maskPolygon, maskAt, effectiveMask,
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

test('document v3 accepts actor masks, holes and cut lineage', () => {
  const root = createActor({id: 'root', assetId: 'a1', mask: createMask(16, 16, 255)});
  const cut = cutActor(root, {id: 'cut', mask: maskPolygon(16, 16, [{x: -.5, y: -.5}, {x: 0, y: -.5}, {x: 0, y: .5}, {x: -.5, y: .5}])});
  root.children.push(cut);
  const document = createDocument({project: createProject([root], 4000), assets: [asset('a1')], reserve: ['a1']});
  const round = deserializeDocument(serializeDocument(document));
  const restored = round.project.roots[0];
  assert.equal(restored.children[0].sourceId, 'root');
  assert.equal(maskAt(effectiveMask(restored), .1, .5), 0);
  assert.equal(maskAt(restored.children[0].mask, .1, .5), 255);
});

test('document v2 stays readable and is lifted to the current version without touching the scene', () => {
  const legacy = base();
  legacy.version = 2;
  const migrated = migrateDocument(structuredClone(legacy));
  assert.equal(migrated.version, DOCUMENT_VERSION);
  assert.equal(migrated.project.roots[0].id, 'c1');
  assert.equal(migrated.look, 'mirage');
});

test('document refuses a cut that does not belong to its tree', () => {
  const root = createActor({id: 'root', assetId: 'a1'});
  const stray = createActor({id: 'stray', assetId: 'a1'});
  const document = createDocument({project: createProject([root, stray], 4000), assets: [asset('a1')]});
  document.project.roots[1].sourceId = 'nowhere';
  assert.throws(() => validateDocument(document), /ancestor/);
});

test('document refuses an oversized or truncated mask payload', () => {
  const root = createActor({id: 'root', assetId: 'a1'});
  root.mask = {w: 500, h: 500, data: 'AAAA'};
  assert.throws(() => createDocument({project: createProject([root], 4000), assets: [asset('a1')]}), /size/);
  const truncated = createActor({id: 'root', assetId: 'a1'});
  truncated.mask = {w: 4, h: 4, data: 'AAAA'};
  assert.throws(() => createDocument({project: createProject([truncated], 4000), assets: [asset('a1')]}), /payload/);
});

test('a version 3 document without a dream migrates to the current version', () => {
  const doc = createDocument({project: {version: 1, durationMs: 4000, roots: []}});
  const legacy = {...structuredClone(doc), version: 3, dream: undefined};
  delete legacy.dream;
  const migrated = deserializeDocument(JSON.stringify(legacy));
  assert.equal(migrated.version, DOCUMENT_VERSION);
  assert.equal(migrated.dream ?? null, null);
  validateDocument(migrated);
});

test('a dream of ordered frames survives a round trip and is validated', () => {
  const dream = {frames: [
    {id: 'c1', transform: {x: 0, y: 0, scale: 1}, styleId: 'contempler'},
    {id: 'c2', transform: {x: 240, y: -60, scale: 2.4}, styleId: 'plonger'},
  ]};
  const doc = createDocument({project: {version: 1, durationMs: 9000, roots: []}, dream});
  const back = deserializeDocument(serializeDocument(doc));
  assert.deepEqual(back.dream, dream);
  assert.equal(back.project.durationMs, 9000);
  assert.throws(() => createDocument({dream: {frames: [{id: 'x', transform: {x: 0, y: 0, scale: 1}}]}}), /style/);
  assert.throws(() => createDocument({dream: {frames: [
    {id: 'x', transform: {x: 0, y: 0, scale: 1}, styleId: 'rever'},
    {id: 'x', transform: {x: 10, y: 0, scale: 1}, styleId: 'rever'},
  ]}}), /Duplicate/);
});
