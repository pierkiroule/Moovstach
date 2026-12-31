import test from 'node:test';
import assert from 'node:assert/strict';
import {creativePose,normalizeCreative,validGenerated,validCreative,createEnvelope,sampleEnvelope,effectChoices,SOUND_BINS} from '../src/core/creative.js';
import {createDocument,deserializeDocument} from '../src/core/document.js';
import {createProject} from '../src/core/project.js';
import {createClip} from '../src/core/scene.js';

test('drawing reveal preserves recorded timing within the loop and static view is fully visible',()=>{
  const c=normalizeCreative({kind:'draw'});
  const args={kind:'drawing',durationMs:4000,inkDurationMs:2000};
  assert.equal(creativePose(c,0,args).reveal,0);
  assert.equal(creativePose(c,.25,args).reveal,.5);
  assert.equal(creativePose(c,.5,args).reveal,1);
  assert.equal(creativePose(c,1,args).reveal,0);
  assert.equal(creativePose(c,.1,{...args,staticView:true}).reveal,1);
});
test('audio envelope is bounded, replayable and wraps at the loop boundary',()=>{
  const raw=Array(SOUND_BINS).fill(null);raw[0]=.2;raw[32]=.8;
  const envelope=createEnvelope(raw),c=normalizeCreative({kind:'liveInk',reactive:true,envelope,amount:1});
  assert.equal(envelope.length,SOUND_BINS);
  assert.equal(sampleEnvelope(envelope,1),.2);
  assert.ok(creativePose(c,.5).wobble>creativePose(c,0).wobble);
  assert.equal(creativePose(c,.5).wobble,creativePose(c,1.5).wobble);
  assert.equal(creativePose(c,0,{sample:{level:0,bass:0,treble:0}}).wobble,0);
  assert.equal(creativePose(c,.5,{staticView:true}).wobble,0);
});
test('typed and drawn fragments are validated and serialized with per-object effects',()=>{
  const clip=createClip({id:'c',assetId:'a'});
  const matter={kind:'drawing',durationMs:1000,strokes:[{color:'#123456',width:.03,points:[{x:0,y:0,t:0},{x:1,y:1,t:1}]}]};
  assert.equal(validGenerated(matter),true);
  assert.equal(validGenerated({...matter,strokes:[null]}),false);
  assert.equal(validGenerated({kind:'text',text:'Hi',letters:[0,.5]}),true);
  assert.equal(validCreative(normalizeCreative({kind:'draw',reactive:true})),true);
  const doc=createDocument({project:createProject([clip],4000),assets:[{id:'a',name:'Ink',width:100,height:100,matter}],effects:[['c',{mode:0,intensity:.65,creative:normalizeCreative({kind:'draw'})}]]});
  const reopened=deserializeDocument(JSON.stringify(doc));
  assert.deepEqual(reopened,doc);
  const legacy={...doc,version:5,effects:[]};
  assert.equal(deserializeDocument(JSON.stringify(legacy)).version,6);
  assert.throws(()=>createDocument({...doc,effects:[['c',{mode:0,intensity:.65,creative:{kind:'unknown'}}]]}),/creative/);
});
test('effect menus are contextual, expert extends rather than replaces simple',()=>{
  assert.ok(effectChoices('drawing').includes('draw'));
  assert.ok(!effectChoices('text').includes('draw'));
  assert.ok(effectChoices('text').includes('typewriter'));
  assert.ok(effectChoices('drawing').every(k=>effectChoices('drawing',true).includes(k)));
  assert.deepEqual(effectChoices('group',true),['none','breathe','pulse','bloom']);
});
