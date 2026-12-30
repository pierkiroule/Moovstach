import test from 'node:test';
import assert from 'node:assert/strict';
import {kitDocument} from '../src/editor/reserve-kit.js';
test('a prepared reserve contains only sources, symbols and style, not previous collages',()=>{
  const records=new Map(['photo','symbol','fragment'].map(kind=>[kind,{id:kind,name:kind,width:10,height:10,matter:{kind:kind==='fragment'?'positive':kind},source:{width:10,height:10}}]));
  const doc=kitDocument({ids:[...records.keys()],assets:records,materialStyle:{mode:'pop',intensity:.4},symbols:['moon']});
  assert.equal(doc.project.roots.length,0);assert.deepEqual(doc.reserve,['photo','symbol']);assert.deepEqual(doc.assets.map(x=>x.id),doc.reserve);
  assert.equal(doc.audio,null);assert.equal(doc.dream,null);assert.deepEqual(doc.symbols,['moon']);assert.equal(doc.materialStyle.mode,'pop');
});
