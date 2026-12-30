import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {MATERIAL_STYLES,DEFAULT_SYMBOLS,SYMBOLS,normalizeMaterialStyle,normalizeSymbols} from '../src/core/materials.js';
import {stylePixels} from '../src/renderer/material-style.js';
import {actorMask,symbolSVG} from '../src/cutter/symbols.js';
import {createDocument,deserializeDocument,createProject,maskBytes,createClip,DOCUMENT_VERSION} from '../src/core/index.js';

test('36 genuinely CC0 local WebP resources, grouped six by six with provenance',()=>{
  const catalog=JSON.parse(readFileSync(new URL('../src/materials/catalog.json',import.meta.url)));
  assert.equal(catalog.length,36);assert.equal(new Set(catalog.map(x=>x.id)).size,36);
  const families=new Map();
  for(const entry of catalog){
    families.set(entry.family,(families.get(entry.family)||0)+1);
    assert.equal(entry.license,'CC0-1.0');assert.match(entry.verifiedVia,/LicenseShortName=CC0/);
    assert.match(entry.source,/^https:\/\/commons\.wikimedia\.org\//);
    assert.match(entry.original,/^https:\/\//);assert.match(entry.file,/\.webp$/);
    const file=new URL('../public/materials/'+entry.file,import.meta.url),b=readFileSync(file);
    assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');assert.equal(statSync(file).size,entry.bytes);
  }
  assert.equal(families.size,6);assert.ok([...families.values()].every(n=>n===6));
  assert.ok(catalog.reduce((sum,e)=>sum+e.bytes,0)<3_000_000);
});

test('symbol collection is small, unique and uses closed normalized SVG paths',()=>{
  assert.equal(SYMBOLS.length,12);assert.equal(new Set(DEFAULT_SYMBOLS).size,12);
  for(const s of SYMBOLS){assert.match(s.path,/^M/);assert.match(s.path,/Z$/);assert.match(symbolSVG(s.id),/viewBox="0 0 100 100"/);}
  assert.deepEqual(normalizeSymbols(['circle','circle','bad','star']),['circle','star']);
});
test('all artistic modes are deterministic, non-destructive and alpha preserving',()=>{
  const w=24,h=20,a=new Uint8ClampedArray(w*h*4);
  for(let i=0;i<a.length;i+=4){a[i]=(i*7)%256;a[i+1]=(i*3)%256;a[i+2]=(i*11)%256;a[i+3]=i%13===0?0:100+i%156;}
  const original=a.slice(),outputs=new Set();
  for(const mode of MATERIAL_STYLES){
    const full=stylePixels(a,w,h,{mode,intensity:1});
    assert.deepEqual(stylePixels(a,w,h,{mode,intensity:0}),original);
    assert.deepEqual(stylePixels(a,w,h,{mode,intensity:1}),full);
    assert.deepEqual(a,original);
    for(let i=3;i<a.length;i+=4)assert.equal(full[i],a[i]);
    outputs.add(Buffer.from(full).toString('base64'));
  }
  assert.equal(outputs.size,6);
});
test('contour proposal becomes independent serializable mask on the same original asset',()=>{
  const asset={id:'photo',name:'Original',width:200,height:100,sourceWidth:400,sourceHeight:200};
  const proposed={width:4,height:2,mask:Uint8Array.from([255,255,0,0,255,255,0,0])};
  const mask=actorMask(asset,proposed);
  assert.ok(maskBytes(mask).some(x=>x===255));assert.ok(maskBytes(mask).some(x=>x===0));
  const first=createClip({id:'c1',assetId:asset.id});first.mask=mask;
  const second=createClip({id:'c2',assetId:asset.id});second.mask=structuredClone(mask);
  const doc=createDocument({project:createProject([first,second],4000),assets:[asset],reserve:[asset.id],materialStyle:{mode:'engraving',intensity:.7},symbols:['circle','star']});
  const restored=deserializeDocument(JSON.stringify(doc));
  assert.equal(restored.assets.length,1);assert.equal(restored.project.roots[1].assetId,'photo');
  assert.deepEqual(restored.materialStyle,{mode:'engraving',intensity:.7});assert.deepEqual(restored.symbols,['circle','star']);
  assert.deepEqual(maskBytes(restored.project.roots[0].mask),maskBytes(mask));
});
test('v4 documents remain editable with default style and symbols',()=>{
  const legacy=createDocument({project:createProject([],4000)});
  legacy.version=4;delete legacy.materialStyle;delete legacy.symbols;
  const migrated=deserializeDocument(JSON.stringify(legacy));
  assert.equal(migrated.version,DOCUMENT_VERSION);assert.deepEqual(migrated.materialStyle,normalizeMaterialStyle());
  assert.deepEqual(migrated.symbols,DEFAULT_SYMBOLS);
  assert.throws(()=>createDocument({materialStyle:{mode:'bad',intensity:1}}),/material style/);
});
