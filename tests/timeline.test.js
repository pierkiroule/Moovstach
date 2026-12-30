import test from 'node:test';
import assert from 'node:assert/strict';
import {createClip} from '../src/core/index.js';
import {timelineRows} from '../src/editor/timeline.js';
import {workbenchState} from '../src/editor/workbench.js';

test('timeline shows independent collages in painter order, including nested loops',()=>{
  const inner=createClip({id:'piece',tracks:[{channel:'x',keys:[{phase:0,value:0},{phase:.5,value:10}]}]});
  const first=createClip({id:'collage1',name:'Collage A',children:[inner]});
  const second=createClip({id:'collage2',name:'Collage B'});
  assert.deepEqual(timelineRows([first,second]),[
    {id:'collage2',name:'Collage B',animated:false,children:0},
    {id:'collage1',name:'Collage A',animated:true,children:1}
  ]);
});
test('a saved geometric loop also lights the corresponding collage row',()=>{
  const child=createClip({id:'child'}),root=createClip({id:'root',children:[child]});
  assert.equal(timelineRows([root],new Map([['child',{keys:[{}]}]]))[0].animated,true);
});
test('cut workspace has a dedicated instruction and no collage or recording actions',()=>{
  const empty=workbenchState({phase:'cut',workshop:'cut',empty:true,selected:true});
  assert.match(empty.hint,/Importez/);assert.equal(empty.canStash,false);assert.equal(empty.canRecord,false);
});
