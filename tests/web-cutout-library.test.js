import test from 'node:test';
import assert from 'node:assert/strict';
import {webFragmentId,keepWebCutout} from '../src/editor/web-cutout-library.js';
const entry={original:'https://mint.gg/free-3d-models/png/bird.png',title:'Bird',source:'Mint',license:'CC0',page:'https://mint.gg/free-3d-models/bird'};
function harness(previous=null){
  const asset={id:'asset1'},calls=[];
  return {calls,asset,opts:{entry,file:{type:'image/png'},
    assets:{import:async()=>{calls.push('import');return asset;},remove:id=>calls.push('remove:'+id)},
    projectStore:{get:async id=>{calls.push('get:'+id);return previous;},restoreTrash:async id=>calls.push('restore:'+id)},
    makeDocument:a=>({document:{assets:[structuredClone(a)]},clip:{name:a.name}}),
    makeThumbnail:()=> 'preview',saveRecord:async record=>calls.push(record)}};
}
test('web cutouts are persistent matter records rather than temporary photo sources',async()=>{
  const {opts,calls}=harness();
  const result=await keepWebCutout(opts);
  assert.deepEqual(result,{id:webFragmentId(entry.original),added:true});
  const record=calls.find(x=>typeof x==='object');assert.equal(record.kind,'matter');
  assert.equal(record.document.assets[0].matter.webSource.original,entry.original);
  assert.equal(record.document.assets[0].matter.webSource.license,'CC0');
  assert.equal(calls.at(-1),'remove:asset1');
});
test('existing and trashed web fragments do not duplicate pixels',async()=>{
  const existing=harness({id:webFragmentId(entry.original)});
  assert.equal((await keepWebCutout(existing.opts)).added,false);assert.equal(existing.calls.length,1);
  const trashed=harness({id:webFragmentId(entry.original),deletedAt:1});
  assert.equal((await keepWebCutout(trashed.opts)).added,true);assert.match(trashed.calls.at(-1),/^restore:/);
});
test('failed fragment writes release the temporary asset',async()=>{
  const {opts,calls}=harness();opts.saveRecord=async()=>{throw Error('Storage full');};
  await assert.rejects(keepWebCutout(opts),/Storage full/);assert.equal(calls.at(-1),'remove:asset1');
});
