import test from 'node:test';
import assert from 'node:assert/strict';
import {mintCandidates,isMintPNG} from '../src/editor/dali-mint.js';
import {normalizeSerper,discoveryQuery} from '../api/dali-discovery.js';
import {canConfirmCC0,confirmedCC0,indexedDiscovery,normalizeCommons,normalizeOpenverse,openverseCommonsRef,hasRealAlpha,dedupe,searchDali,discoveryURL} from '../src/editor/dali-search.js';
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
  const fetcher=async address=>{calls++;if(address.includes('openverse')||address.includes('mint.gg'))return {ok:false,status:503};return {ok:true,json:async()=>({query:{pages:{1:page}}})};};
  const r=await searchDali('bird-test',{fetcher});assert.equal(r.items.length,1);assert.equal(r.errors.length,2);
  await searchDali('bird-test',{fetcher});assert.equal(calls,3);
});

const mintCatalog={license:{url:'https://creativecommons.org/publicdomain/zero/1.0/',commercialUse:true,attributionRequired:false},models:[
  {slug:'blue-butterfly',name:'Blue butterfly',url:'https://mint.gg/free-3d-models/blue-butterfly',style:'realistic'},
  {slug:'cartoon-butterfly',name:'Cartoon Butterfly',url:'https://mint.gg/free-3d-models/cartoon-butterfly',style:'cartoon'},
  {slug:'not-valid/evil',name:'Butterfly',url:'https://mint.gg/free-3d-models/not-valid/evil'},
  {slug:'chair',name:'Chair',url:'https://mint.gg/free-3d-models/chair'}]};
test('Mint public CC0 catalog produces actual path candidates, ranked by style',()=>{
  const results=mintCandidates(mintCatalog,'butterfly');
  assert.equal(results.length,2);assert.equal(results[0].id,'mint:blue-butterfly');
  assert.equal(results[0].preview,'https://mint.gg/free-3d-models/blue-butterfly-transparent.webp');
  assert.ok(isMintPNG(results[0]));assert.equal(isMintPNG({...results[0],original:'https://evil.test/image.png'}),false);
  assert.deepEqual(mintCandidates({...mintCatalog,license:{...mintCatalog.license,commercialUse:false}},'butterfly'),[]);
});
test('indexed external images retain thumbnails but never become verified imports',()=>{
  const item={id:'123',source:'rawpixel',title:'Bird',foreign_landing_url:'https://www.rawpixel.com/image/123',url:'https://images.rawpixel.com/bird.png',thumbnail:'https://api.openverse.org/v1/images/123/thumb/',license:'cc0'};
  assert.equal(indexedDiscovery(item).discovery,true);assert.equal(normalizeOpenverse(item),null);
  assert.equal(indexedDiscovery({...item,thumbnail:'javascript:alert(1)'}),null);
});
test('Serper candidate links only point to listed sources; no result is an import authorization',()=>{
  const item={title:'Bird',link:'https://purepng.com/image/bird',imageUrl:'https://static.purepng.com/bird.png',thumbnailUrl:'https://example.test/thumbnail.jpg'};
  const results=normalizeSerper([item,item,{...item,link:'https://purepng.com.evil.test/bird',imageUrl:'https://example.test/other.png'}]);
  assert.equal(results.length,1);assert.equal(results[0].source,'PurePNG');
  assert.equal(results[0].discovery,true);assert.match(discoveryQuery('bird'),/site:purepng.com/);
});

test('manual CC0 attestation only applies to same-bank URLs, excludes Pixabay',()=>{
  const item={discovery:true,page:'https://purepng.com/image/bird',original:'https://static.purepng.com/bird.png'};
  assert.equal(canConfirmCC0(item),true);assert.equal(confirmedCC0(item).verification,'user-confirmed');
  assert.equal(confirmedCC0({...item,original:'https://example.test/a.png'}),null);
  assert.equal(confirmedCC0({...item,page:'https://pixabay.com/image/a',original:'https://pixabay.com/a.png'}),null);
});
