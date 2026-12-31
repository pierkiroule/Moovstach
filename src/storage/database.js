import {mediaIdsOf} from './codec.js';

// Local-first persistence: one IndexedDB database holds scene documents and
// their media blobs, so photographs never leave the device.
const NAME = 'daliloop';
const VERSION = 1;
let connection = null;

function open() {
  if (connection) return connection;
  connection = new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) { reject(new Error('Stockage local indisponible dans ce navigateur.')); return; }
    const request = indexedDB.open(NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('documents')) db.createObjectStore('documents', {keyPath: 'id'});
      if (!db.objectStoreNames.contains('media')) db.createObjectStore('media', {keyPath: 'id'});
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Stockage local indisponible.'));
    request.onblocked = () => reject(new Error('Mise à jour du stockage bloquée par un autre onglet.'));
  });
  return connection;
}

function transaction(store, mode, action) {
  return open().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    let value;
    const request = action(tx.objectStore(store));
    if (request) request.onsuccess = () => { value = request.result; };
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => reject(tx.error ?? new Error('Lecture locale impossible.'));
    tx.onabort = () => reject(tx.error ?? new Error('Écriture locale interrompue.'));
  }));
}

export const mediaStore = {
  async put(blob) {
    const id = crypto.randomUUID();
    await transaction('media', 'readwrite', store => store.put({id, blob}));
    return id;
  },
  get(id) {
    return transaction('media', 'readonly', store => store.get(id)).then(entry => entry?.blob ?? null);
  },
  remove(id) {
    return transaction('media', 'readwrite', store => store.delete(id));
  },
};

export const projectStore = {
  async list() {
    const records = await transaction('documents', 'readonly', store => store.getAll());
    return (records ?? []).filter(record=>!record.deletedAt)
      .map(({id, name, updatedAt, document,kind,thumbnail}) => ({
        id, name, updatedAt, kind, thumbnail,
        clipCount: document?.project?.roots?.length ?? 0,
        durationMs: document?.project?.durationMs ?? 4000,
        hasAudio: !!document?.audio,
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  },
  get(id) {
    return transaction('documents', 'readonly', store => store.get(id));
  },
  // Soft deletion keeps the existing media intact until explicitly purged.
  async trash(id) {
    const record = await this.get(id);
    if (!record || record.deletedAt) return;
    await transaction('documents', 'readwrite', store => store.put({...record, deletedAt: Date.now()}));
    window.dispatchEvent(new CustomEvent('daliloop:library'));
  },
  async listTrash() {
    const records = await transaction('documents', 'readonly', store => store.getAll());
    return (records ?? []).filter(r=>r.deletedAt).sort((a,b)=>b.deletedAt-a.deletedAt)
      .map(({id,name,kind,deletedAt})=>({id,name,kind,deletedAt}));
  },
  async restoreTrash(id) {
    const record = await this.get(id);
    if (!record?.deletedAt) return;
    const {deletedAt, ...restored} = record;
    await transaction('documents', 'readwrite', store => store.put(restored));
    window.dispatchEvent(new CustomEvent('daliloop:library'));
  },
  async rename(id,name) {
    const record = await this.get(id);
    if (!record || record.deletedAt) return;
    await transaction('documents', 'readwrite', store => store.put({...record,name}));
    window.dispatchEvent(new CustomEvent('daliloop:library'));
  },
  async save({id, name, document,kind='scene',thumbnail=null}) {
    const previous = await this.get(id);
    const record = {id, name, document, kind, thumbnail, updatedAt: Date.now()};
    await transaction('documents', 'readwrite', store => store.put(record));
    const kept = new Set(mediaIdsOf(document));
    for (const old of mediaIdsOf(previous?.document ?? {})) if (!kept.has(old)) await mediaStore.remove(old).catch(() => {});
    window.dispatchEvent(new CustomEvent('daliloop:library'));
    return record;
  },
  async remove(id) {
    const previous = await this.get(id);
    await transaction('documents', 'readwrite', store => store.delete(id));
    for (const mediaId of mediaIdsOf(previous?.document ?? {})) await mediaStore.remove(mediaId);
    window.dispatchEvent(new CustomEvent('daliloop:library'));
  },
};
