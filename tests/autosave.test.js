import test from 'node:test';
import assert from 'node:assert/strict';
import {AutosaveQueue} from '../src/editor/autosave.js';

test('settled scene and palette edits coalesce, and a transition flushes both',async()=>{
  const batches=[];const queue=new AutosaveQueue({write:async batch=>batches.push(batch),delay:1000});
  queue.mark('scene');queue.mark('scene','palette');assert.equal(queue.dirty,true);
  assert.equal(await queue.flush(),true);assert.deepEqual(batches,[['scene','palette']]);assert.equal(queue.dirty,false);
  assert.equal(await queue.flush(),true);assert.equal(batches.length,1);
});
test('failed writes remain dirty and can be retried before switching scene',async()=>{
  let failed=true;const states=[];const queue=new AutosaveQueue({write:async()=>{if(failed)throw Error('quota');},onState:state=>states.push(state)});
  queue.mark('scene');assert.equal(await queue.flush(),false);assert.equal(queue.dirty,true);
  failed=false;assert.equal(await queue.flush(),true);assert.equal(queue.dirty,false);assert.ok(states.includes('error'));assert.equal(states.at(-1),'saved');
});
test('the queue never writes while a pointer gesture is active',async()=>{
  let busy=true,writes=0;const queue=new AutosaveQueue({canRun:()=>!busy,write:async()=>writes++,delay:1000});
  queue.mark('palette');assert.equal(await queue.flush(),false);assert.equal(writes,0);
  busy=false;assert.equal(await queue.flush(),true);assert.equal(writes,1);
});
test('concurrent flushes serialize and wait for an in-flight write',async()=>{
  let release;let writes=0;const queue=new AutosaveQueue({write:async()=>{writes++;if(writes===1)await new Promise(r=>release=r)},delay:1000});
  queue.mark('scene');const first=queue.flush();queue.mark('scene');const second=queue.flush();release();
  assert.equal(await first,true);assert.equal(await second,true);assert.equal(writes,2);
});
