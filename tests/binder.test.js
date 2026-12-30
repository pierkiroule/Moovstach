import test from 'node:test';
import assert from 'node:assert/strict';
import {binderParameters,binderHistory,binderPyramidScales,BINDER_MODES,DEFAULT_BINDER} from '../src/mosh/binder.js';

test('liant activable, amplitude bornée et mode inconnu désactivé',()=>{
  assert.equal(binderParameters(DEFAULT_BINDER).enabled,true);
  for(const mode of Object.keys(BINDER_MODES))assert.equal(binderParameters({mode,intensity:0}).enabled,mode!=='off');
  assert.equal(binderParameters({mode:'off',intensity:1}).enabled,false);
  assert.equal(binderParameters({mode:'constructor',intensity:1}).enabled,false);
  assert.equal(binderParameters({mode:'mosh',intensity:2}).intensity,1);
  assert.equal(binderParameters({mode:'mosh',intensity:NaN}).intensity,0);
});
test('les styles utilisent un moteur identique avec des paramètres distincts',()=>{
  const m=binderParameters({mode:'mosh',intensity:1}),w=binderParameters({mode:'wake',intensity:1}),a=binderParameters({mode:'watercolor',intensity:1});
  assert.ok(w.memory>m.memory&&m.memory>a.memory);
  assert.ok(m.warp>a.warp);
  assert.ok([m,w,a].every(x=>x.warp>=0&&x.warp<=1));
});
test('mémoire finie, chronologie et continuité cyclique indépendantes du rendu',()=>{
  for(const duration of [1000,4000,60000])for(const phase of [0,.001,.2,.99]){
    const a=binderHistory(phase,duration,.82),b=binderHistory(phase+1,duration,.82);
    assert.equal(a.length,3);
    for(let i=0;i<a.length;i++){
      assert.ok(Math.abs(a[i].phase-b[i].phase)<1e-12);
      assert.ok(a[i].phase>=0&&a[i].phase<1);
      const age=(phase-a[i].phase+1)%1;
      assert.ok(age<=.24&&age*duration<=620);
    }
    assert.ok(a[0].opacity<a[1].opacity&&a[1].opacity<a[2].opacity);
  }
  assert.deepEqual(binderHistory(0,4000,0),[]);
});

test('pyramide globale, coût borné et diminution de résolution',()=>{
  const levels=binderPyramidScales(360,640);
  assert.deepEqual(levels,[.125,.0625,.03125,.015625,.0078125,.00390625]);
  assert.ok(levels.reduce((sum,s)=>sum+s*s,0)<.25*.25/3);
  assert.throws(()=>binderPyramidScales(0,640));
});
