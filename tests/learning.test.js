import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LESSONS,TIPS,readLearning,writeLearning,nextLesson,resumeLesson,chooseTip,Learning} from '../src/editor/learning.js';
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
test('guided workflow progresses only for the expected successful action',()=>{
  let step=LESSONS[0].id;
  for(const s of LESSONS){assert.equal(step,s.id);assert.equal(nextLesson(step,'unrelated'),step);step=nextLesson(step,s.event);}
  assert.equal(step,null);
  assert.equal(LESSONS.length,11);
});
test('both languages and real control targets exist for every lesson and tip',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  for(const s of [...LESSONS,...TIPS]){
    assert.ok(s.en&&s.fr);
    if(s.target?.startsWith('#'))assert.ok(html.includes('id="'+s.target.slice(1)+'"'),s.id);
  }
  assert.equal(new Set(LESSONS.map(s=>s.id)).size,LESSONS.length);
});
test('saved learning preferences are independent and tolerate malformed state',()=>{
  const store=storage();
  assert.deepEqual(readLearning(store),{tips:true,seen:[],practice:null});
  const state={tips:false,seen:['cut-combine'],practice:{step:'record',fragment:'fragment-1',scene:'practice-1'}};
  writeLearning(store,state);assert.deepEqual(readLearning(store),state);
  store.setItem('dalicut:learning:v1','broken');assert.equal(readLearning(store).practice,null);
  store.setItem('dalicut:learning:v1',JSON.stringify({seen:['bogus','cut-combine'],practice:{step:'unknown'}}));
  assert.deepEqual(readLearning(store),{tips:true,seen:['cut-combine'],practice:null});
});
test('reload recovers only durable exercise checkpoints, not unsaved masks',()=>{
  assert.equal(resumeLesson({step:'keep',fragment:null,scene:null}),'select');
  assert.equal(resumeLesson({step:'copy',fragment:'f',scene:null}),'stick');
  assert.equal(resumeLesson({step:'record',fragment:'f',scene:'s'}),'record');
  assert.equal(resumeLesson({step:'film',fragment:'f',scene:'s'}),'film');
});
test('tips are contextual, dismissible, and advanced tips are expert-only',()=>{
  assert.equal(chooseTip({phase:'cut',hasSource:false}),null);
  assert.equal(chooseTip({phase:'cut',method:'brush'}).id,'cut-brush');
  assert.equal(chooseTip({phase:'cut',method:'lasso',seen:['cut-combine']}).id,'cut-undo');
  assert.equal(chooseTip({phase:'mount',expert:false,seen:['film-play']}),null);
  assert.equal(chooseTip({phase:'mount',expert:true,seen:['film-play']}).id,'film-morph');
  assert.equal(chooseTip({phase:'library'}).id,'library-save');
});
test('guide controller uses successful gestures, remembers scene after pause, and honors fragment identity',async()=>{
  const nodes=new Map();
  const element=()=>({hidden:false,disabled:false,open:true,dataset:{},classList:{add(){},remove(){}},textContent:'',close(){this.open=false;}});
  const old=globalThis.document;globalThis.document={getElementById(id){if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);},querySelector(){return null;},querySelectorAll(){return [];},addEventListener(){}};
  try{
    const store=storage();const ctx={phase:'cut',method:'lasso',hasSource:true,hasObject:false};
    const c=new Learning({storage:store,context:()=>ctx,prepare:async()=>({step:'select',fragment:null,scene:null}),action:async()=>{}});
    c.setReady();await c.start();assert.equal(c.active,true);
    c.event('cut-add');assert.equal(c.state.practice.step,'subtract');
    // Done is a valid shortcut even if the optional subtraction was skipped.
    c.event('cut-saved',{id:'f'});assert.equal(c.state.practice.step,'stick');
    c.event('phase-compose');c.event('fragment-inserted',{id:'unrelated'});assert.equal(c.state.practice.step,'insert');
    c.event('fragment-inserted',{id:'f'});assert.equal(c.state.practice.step,'copy');
    c.pause();c.checkpointScene('practice');assert.equal(readLearning(store).practice.scene,'practice');
    assert.equal(c.active,false);
    c.active=true;c.event('object-copied');c.event('object-moved');c.event('phase-animate');c.event('loop-recorded');c.event('phase-mount');c.event('film-exported');
    assert.equal(c.complete,true);assert.equal(readLearning(store).practice,null);
  }finally{globalThis.document=old;}
});
test('practice is prepared through normal scene and material paths and never seeds the film automatically',()=>{
  const main=readFileSync(new URL('../src/editor/main.js',import.meta.url),'utf8');
  const film=readFileSync(new URL('../src/editor/film-studio.js',import.meta.url),'utf8');
  assert.match(main,/if\(!await newScene\(\)\)throw/);
  assert.match(main,/if\(!await flushBeforeChange\(\)\)return false;\s*leavePractice\(\);clearCurrentScene/);
  assert.match(main,/film\.enter\(currentId,reference,\{seed:!practiceSession\}\)/);
  assert.match(film,/const seed=allowSeed\?initialScene\(/);
});
