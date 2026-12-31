import {SCHEMA_VERSION, validateProject} from './project.js';
import {validateActorTree} from './actor.js';
import {MATERIAL_STYLES,normalizeMaterialStyle,normalizeSymbols,DEFAULT_SYMBOLS} from './materials.js';
import {validCreative,validGenerated} from './creative.js';
import {validateDream} from './director.js';

// The document wraps a validated project with everything the editor needs to
// reopen a session. Media pixels live outside this structure: the storage
// layer keeps them as blobs and refers to them by mediaId, so this module
// stays pure and testable in Node.
export const DOCUMENT_VERSION = 6;
export const DOCUMENT_APP = 'daliloop';
export const EDIT_CADENCES = Object.freeze([4, 8, 12, 30]);
export const HEALING_MODES = Object.freeze(['off', 'natural', 'dream', 'dynamic']);

const finite = Number.isFinite;
const record = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const require = (condition, message) => {if (!condition) throw new TypeError(message);};

function visitClips(roots, visit) {
  for (const clip of roots) { visit(clip); visitClips(clip.children, visit); }
}

function validateAssets(assets) {
  require(Array.isArray(assets), 'Invalid assets');
  const ids = new Set();
  for (const asset of assets) {
    require(record(asset) && typeof asset.id === 'string' && asset.id.trim() && !ids.has(asset.id), 'Invalid or duplicate asset id');
    ids.add(asset.id);
    require(typeof asset.name === 'string', 'Invalid asset name');
    require(finite(asset.width) && asset.width > 0 && finite(asset.height) && asset.height > 0, 'Invalid asset size');
    require(asset.mediaId === undefined || asset.mediaId === null || typeof asset.mediaId === 'string', 'Invalid asset media');
    if (asset.matter !== undefined) {
      require(record(asset.matter) && typeof asset.matter.kind === 'string' && validGenerated(asset.matter), 'Invalid asset matter');
    }
    if (asset.rest !== undefined) {
      require(record(asset.rest) && ['x','y','rotation','scaleX','scaleY'].every(k => finite(asset.rest[k])), 'Invalid asset rest pose');
    }
    if (asset.outline !== undefined) {
      require(Array.isArray(asset.outline) && asset.outline.every(p => record(p) && finite(p.x) && finite(p.y)), 'Invalid asset outline');
    }
  }
  return ids;
}

function validateEditState(document, clipIds) {
  require(Array.isArray(document.effects), 'Invalid effects');
  const edited = new Set();
  for (const entry of document.effects) {
    require(Array.isArray(entry) && entry.length === 2, 'Invalid effect entry');
    const [id, effect] = entry;
    require(clipIds.has(id) && !edited.has(id), 'Effect for an unknown clip');
    edited.add(id);
    require(record(effect) && Number.isInteger(effect.mode) && effect.mode >= 0 && effect.mode <= 3, 'Invalid effect mode');
    require(finite(effect.intensity) && effect.intensity >= 0 && effect.intensity <= 1, 'Invalid effect intensity');
    require(effect.creative===undefined||validCreative(effect.creative),'Invalid creative effect');
    require(effect.heal === undefined || HEALING_MODES.includes(effect.heal), 'Invalid healing mode');
  }
  require(Array.isArray(document.shapes), 'Invalid shapes');
  const shaped = new Set();
  for (const entry of document.shapes) {
    require(Array.isArray(entry) && entry.length === 2, 'Invalid shape entry');
    const [id, shape] = entry;
    require(clipIds.has(id) && !shaped.has(id), 'Shape for an unknown clip');
    shaped.add(id);
    require(record(shape) && Number.isSafeInteger(shape.cycles) && shape.cycles > 0 && finite(shape.offset), 'Invalid shape timing');
    require(Array.isArray(shape.keys) && shape.keys.length > 0, 'Invalid shape keys');
    let last = -1;
    for (const key of shape.keys) {
      require(record(key) && finite(key.phase) && key.phase >= 0 && key.phase < 1 && key.phase > last, 'Invalid or unsorted shape key');
      last = key.phase;
      require(Array.isArray(key.field) && key.field.length > 0 && key.field.length <= 512 && key.field.length % 2 === 0
        && key.field.every(finite), 'Invalid deformation field');
    }
  }
}

const ACCEPTED = Object.freeze([2, 3, 4, 5, DOCUMENT_VERSION]);

export function validateDocument(document) {
  require(record(document) && ACCEPTED.includes(document.version) && document.app === DOCUMENT_APP, 'Unsupported document version');
  validateProject(document.project);
  validateActorTree(document.project.roots);
  require(EDIT_CADENCES.includes(document.cadence), 'Invalid cadence');
  require(record(document.binder) && typeof document.binder.mode === 'string' && document.binder.mode.trim(), 'Invalid binder mode');
  require(finite(document.binder.intensity) && document.binder.intensity >= 0 && document.binder.intensity <= 1, 'Invalid binder intensity');
  const assets = validateAssets(document.assets);
  require(Array.isArray(document.reserve), 'Invalid reserve');
  for (const id of document.reserve) require(assets.has(id), 'Reserve entry without media');
  const clipIds = new Set();
  visitClips(document.project.roots, clip => clipIds.add(clip.id));
  validateEditState(document, clipIds);
  require(document.selected === null || document.selected === undefined || clipIds.has(document.selected), 'Invalid selection');
  require(document.look === undefined || document.look === null || (typeof document.look === 'string' && document.look.trim()), 'Invalid look');
  if(document.materialStyle!==undefined)require(record(document.materialStyle)&&MATERIAL_STYLES.includes(document.materialStyle.mode)&&finite(document.materialStyle.intensity)&&document.materialStyle.intensity>=0&&document.materialStyle.intensity<=1,'Invalid material style');
  if(document.symbols!==undefined)require(Array.isArray(document.symbols)&&normalizeSymbols(document.symbols).length===document.symbols.length,'Invalid symbols');
  validateDream(document.dream);
  require(document.audio === null || document.audio === undefined
    || (record(document.audio) && typeof document.audio.mediaId === 'string'
      && finite(document.audio.volume) && document.audio.volume >= 0 && document.audio.volume <= 1
      && finite(document.audio.reactivity) && document.audio.reactivity >= 0 && document.audio.reactivity <= 1), 'Invalid audio');
  return document;
}

export function createDocument({
  project,
  assets = [],
  reserve = [],
  effects = [],
  shapes = [],
  binder = {mode: 'mosh', intensity: .7},
  cadence = 8,
  selected = null,
  audio = null,
  look = null,
  dream = null,
  materialStyle = normalizeMaterialStyle(),
  symbols = [...DEFAULT_SYMBOLS],
} = {}) {
  return validateDocument({
    version: DOCUMENT_VERSION,
    app: DOCUMENT_APP,
    project: project ?? {version: SCHEMA_VERSION, durationMs: 4000, roots: []},
    assets, reserve, effects, shapes, binder, cadence, selected, audio, look, dream, materialStyle, symbols,
  });
}

// A bare MoovCore project (version 1) carries no media, so parsing it keeps
// the scene and asks the artist to re-import photographs.
export function migrateDocument(value) {
  const parsed = typeof value === 'string' ? JSON.parse(value) : value;
  if (record(parsed) && ACCEPTED.includes(parsed.version) && parsed.app === DOCUMENT_APP) {
    return validateDocument({...parsed, version: DOCUMENT_VERSION, dream: parsed.dream ?? null,materialStyle:parsed.materialStyle??normalizeMaterialStyle(),symbols:parsed.symbols??[...DEFAULT_SYMBOLS]});
  }
  const legacy = record(parsed) && parsed.version === 1 && parsed.project === undefined ? parsed : parsed?.project;
  if (record(legacy) && legacy.version === SCHEMA_VERSION) {
    validateProject(legacy);
    return createDocument({project: legacy});
  }
  throw new TypeError('Unsupported document version');
}

export function serializeDocument(document) {
  return JSON.stringify(validateDocument(document), null, 2);
}

export function deserializeDocument(json) {
  return migrateDocument(json);
}
