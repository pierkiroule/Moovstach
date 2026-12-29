import {CHANNELS} from './motion.js';

export const SCHEMA_VERSION = 1;
const finite = Number.isFinite;
const record = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonempty = v => typeof v === 'string' && v.trim().length > 0;
const require = (condition, message) => {if (!condition) throw new TypeError(message);};

export function validateProject(project) {
  require(record(project) && project.version === SCHEMA_VERSION, 'Unsupported project version');
  require(finite(project.durationMs) && project.durationMs > 0 && project.durationMs <= 60000, 'Invalid project duration');
  require(Array.isArray(project.roots), 'Invalid roots');
  const ids = new Set();
  function visit(c) {
    require(record(c) && nonempty(c.id) && !ids.has(c.id), 'Invalid, duplicate or cyclic clip id');
    ids.add(c.id);
    require(typeof c.name === 'string' && (c.assetId === null || nonempty(c.assetId)), 'Invalid clip metadata');
    require(record(c.pivot) && finite(c.pivot.x) && finite(c.pivot.y), 'Invalid pivot');
    require(record(c.transform) && CHANNELS.every(k => finite(c.transform[k])), 'Invalid transform');
    require(Array.isArray(c.tracks) && Array.isArray(c.children), 'Invalid clip arrays');
    const channels = new Set();
    for (const t of c.tracks) {
      require(record(t) && CHANNELS.includes(t.channel) && !channels.has(t.channel), 'Invalid or duplicate channel');
      channels.add(t.channel);
      const cycles = t.cycles ?? 1, offset = t.offset ?? 0;
      require(Number.isSafeInteger(cycles) && cycles > 0 && finite(offset), 'Invalid track timing');
      require(t.easing === undefined || ['linear','smooth'].includes(t.easing), 'Invalid easing');
      require(Array.isArray(t.keys), 'Invalid keys');
      let last = -1;
      for (const k of t.keys) {
        require(record(k) && finite(k.phase) && k.phase >= 0 && k.phase < 1 && k.phase > last && finite(k.value), 'Invalid or unsorted key');
        last = k.phase;
      }
    }
    for (const child of c.children) visit(child);
  }
  for (const root of project.roots) visit(root);
  return project;
}

export function createProject(roots = [], durationMs = 8000) {
  return validateProject({version:SCHEMA_VERSION,durationMs,roots});
}

export function serializeProject(project) {
  return JSON.stringify(validateProject(project), null, 2);
}

export function deserializeProject(json) {
  return validateProject(JSON.parse(json));
}
