import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCommons,normalizeOpenverse,openverseCommonsRef,hasRealAlpha,dedupe,searchDali,discoveryURL} from '../src/editor/dali-search.js';
const page={pageid:1,title:'File:Bird.png',imageinfo:[{mime:'image/png',url:'https://upload.wikimedia.org/wikipedia/commons/a/a1/Bird.png',descriptionurl:'https://commons.wikimedia.org/wiki/File:Bird.png',width:1000,height:800,sha1:'abc',extmetadata:{LicenseShortName:{value:'CC0'},LicenseUrl:{value:'https://creativecommons.org/publicdomain/zero/1.0/'}}}]};
test('only explicit free licenses and original PNG hosts pass',()=>{
  assert.equal(normalizeCommons(page).license,'CC0');
  for(const label of ['CC BY 4.0','Personal use','Unknown']){
    const copy=structuredClone(page);copy.imageinfo[0].extmetadata.LicenseShortName.value=label;assert.equal(normalizeCommons(copy),null);
  }
  const wrong=structuredClone(page);wrong.imageinfo[0].url='https://upload.wikimedia.org.evil.test/a.png';assert.equal(normalizeCommons(wrong),null);
});
test('transparent and solid pixels are both required',()=>{
  assert.equal(hasRealAlpha(Uint8Array.from([0,0,0,0,10,20,30,255])),true);
  assert.equal(hasRealAlpha(Uint8Array.from([0,0,0,255,255,255,255,255])),false);
  assert.equal(hasRealAlpha(Uint8Array.from([0,0,0,0,255,255,255,0])),false);
});
test('Openverse Commons landing pages extracted only from trusted domains',()=>{
  assert.deepEqual(openverseCommonsRef({license:'cc0',foreign_landing_url:'https://commons.wikimedia.org/w/index.php?curid=123'}),{id:'123'});
  assert.equal(openverseCommonsRef({license:'cc0',foreign_landing_url:'https://commons.wikimedia.org.evil.test/?curid=123'}),null);
  assert.equal(normalizeOpenverse({source:'rawpixel',license:'cc0'}),null);
});
test('duplicates eliminated, photograph prioritized, targeted search safely encoded',()=>{
  const a=normalizeCommons(page);
  assert.equal(dedupe([a,{...a,id:'b'}]).length,1);
  assert.equal(dedupe([{...a,title:'Bird emoji',id:'b',hash:'b',original:a.original+'?b'}, {...a,title:'Bird photograph'}])[0].title,'Bird photograph');
  assert.match(discoveryURL('purepng.com','a & b'),/q=site%3Apurepng.com\+a\+%26\+b/);
});
test('federated failure does not hide verified results and repeat requests use cache',async()=>{
  let calls=0;
  const fetcher=async address=>{calls++;if(address.includes('openverse'))return {ok:false,status:503};return {ok:true,json:async()=>({query:{pages:{1:page}}})};};
  const r=await searchDali('bird-test',{fetcher});assert.equal(r.items.length,1);assert.equal(r.errors.length,1);
  await searchDali('bird-test',{fetcher});assert.equal(calls,2);
});
