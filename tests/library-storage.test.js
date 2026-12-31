import test from 'node:test';
import assert from 'node:assert/strict';
import {projectStore,mediaStore} from '../src/storage/database.js';

// Minimal IndexedDB protocol double: check record/media operations without
// pretending this replaces a real browser's IndexedDB implementation.
const stores={documents:new Map(),media:new Map()};
const database={
  transaction(name){
    const map=stores[name],tx={};
    const request=fn=>{
      const req={};
      queueMicrotask(()=>{req.result=fn();req.onsuccess?.();tx.oncomplete?.();});
      return req;
    };
    tx.objectStore=()=>({
      get:id=>request(()=>structuredClone(map.get(id))),
      getAll:()=>request(()=>[...map.values()].map(v=>structuredClone(v))),
      put:record=>request(()=>{map.set(record.id,structuredClone(record));return record.id;}),
      delete:id=>request(()=>map.delete(id))
    });
    return tx;
  }
};
globalThis.indexedDB={open(){const req={result:database};queueMicrotask(()=>req.onsuccess());return req;}};
globalThis.window={dispatchEvent(){}};
if(!globalThis.CustomEvent)globalThis.CustomEvent=class extends Event {};
test('trash hides scene records, restores names and media, and purges only explicitly',async()=>{
  const mediaId=await mediaStore.put(new Blob(['original']));
  const id='scene-a';
  await projectStore.save({id,name:'Original',kind:'scene',document:{assets:[{mediaId}],project:{roots:[{}],durationMs:4000}}});
  await projectStore.rename(id,'Renamed');
  assert.equal((await projectStore.list())[0].name,'Renamed');
  await projectStore.trash(id);
  assert.deepEqual(await projectStore.list(),[]);
  assert.equal((await projectStore.listTrash())[0].id,id);
  assert.equal(await (await mediaStore.get(mediaId)).text(),'original');
  await projectStore.restoreTrash(id);
  assert.equal((await projectStore.list())[0].name,'Renamed');
  assert.deepEqual(await projectStore.listTrash(),[]);
  await projectStore.trash(id);
  await projectStore.remove(id);
  assert.equal(await mediaStore.get(mediaId),null);
  assert.deepEqual(await projectStore.listTrash(),[]);
});
