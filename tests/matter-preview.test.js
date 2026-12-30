import test from 'node:test';
import assert from 'node:assert/strict';
import {createActor,cutActor,createMask,maskFromBytes,captureBranch,createClip} from '../src/core/index.js';
import {matterPreview} from '../src/editor/matter-preview.js';

const asset={width:100,height:100};
const getAsset=id=>id?asset:null;
test('a saved cut shows only the cut bounds, never its original photo or siblings',()=>{
  const root=createActor({id:'photo',assetId:'source',transform:{x:80,y:110}});
  const child=cutActor(root,{id:'piece',mask:maskFromBytes(4,4,[0,0,0,0,0,0,255,255,0,0,255,255,0,0,0,0])});
  root.children.push(child,createClip({id:'other',assetId:'other'}));
  const branch=captureBranch([root],'piece');
  const preview=matterPreview([branch],getAsset);
  assert.deepEqual(preview.parts.map(p=>p.frame.id),['piece']);
  assert.deepEqual(preview.bounds,{left:80,top:85,right:130,bottom:135});
  assert.equal(branch.children.length,1);
});
test('fully transparent carriers and fully erased pieces do not generate thumbnails',()=>{
  const root=createActor({id:'carrier',assetId:'s',mask:createMask(1,1,0),children:[
    createActor({id:'erased',assetId:'s',mask:createMask(2,2),erase:createMask(2,2)})]});
  assert.deepEqual(matterPreview([root],getAsset),{parts:[],bounds:null});
});
