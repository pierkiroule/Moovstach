import test from 'node:test';
import assert from 'node:assert/strict';
import {morphResolution,MORPH_FRAGMENT} from '../src/renderer/morph-pass.js';
import {readFileSync} from 'node:fs';

test('morph render targets respect their GPU pixel budget on phones and desktop',()=>{
  for(const [w,h,dpr] of [[390,844,2],[1920,1080,2],[3840,2160,2],[320,500,1]]){
    const res=morphResolution(w,h,dpr);
    assert.ok(res>0&&res<=dpr);
    assert.ok(Math.max(w,h)*res<=2048+.001);
    assert.ok(w*h*res*res<=2073600+.001);
  }
  assert.equal(morphResolution(390,844,2),2);
});
test('morph shader samples both live render textures and returns exact endpoint frames',()=>{
  assert.match(MORPH_FRAGMENT,/uProgress<=0\.\)\{finalColor=texture\(uFrom,vUV\);return;/);
  assert.match(MORPH_FRAGMENT,/uProgress>=1\.\)\{finalColor=texture\(uTo,vUV\);return;/);
  assert.match(MORPH_FRAGMENT,/mix\(texture\(uFrom,aUV\),texture\(uTo,bUV\),reveal\)/);
  assert.match(MORPH_FRAGMENT,/uFluidity/);
});
test('preview and export share the live scene renderer rather than a separate image path',()=>{
  const src=readFileSync(new URL('../src/renderer/pixi-renderer.js',import.meta.url),'utf8');
  assert.match(src,/renderTarget\(morph\.from,from,morph\.pass\.from\)/);
  assert.match(src,/renderTarget\(morph\.to,to,morph\.pass\.to\)/);
  assert.match(src,/if\(this\.#recording\)this\.#copyRecording\(\)/);
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.match(html,/value="morph">Morph/);
  assert.match(html,/id="film-morph-duration"/);
  assert.match(html,/id="film-morph-fluidity"/);
});

test('film studio dispatches both unrelated animated scenes at their own wrapped phase',async()=>{
  const {FilmStudio}=await import('../src/editor/film-studio.js');
  const studio=Object.create(FilmStudio.prototype);
  const a={id:'a',sceneId:'one',durationMs:4000,transition:'morph',morphDurationMs:3000,morphFluidity:.8},
    b={id:'b',sceneId:'two',durationMs:6000};
  const source=(id,durationMs)=>({assets:{id},doc:{project:{roots:[{id}],durationMs},cadence:30},shapes:new Map(),grade:{}});
  studio.cache=new Map([['one',source('red',4000)],['two',source('blue',3000)]]);
  studio.shots=[a,b];studio.time=3250;
  let call;
  studio.renderer={canvas:{clientWidth:390,clientHeight:844},renderMorph:(...args)=>{call=args;},render:()=>assert.fail('expected a live morph')};
  studio.draw();
  assert.equal(call[0].assets.id,'red');assert.equal(call[1].assets.id,'blue');
  assert.equal(call[0].phase,.8083333333333333);
  assert.equal(call[1].phase,.7444444444444445);
  assert.equal(call[2].progress,.25);assert.equal(call[2].fluidity,.8);
  studio.time=4750;studio.draw();
  assert.ok(call[0].phase>0&&call[0].phase<.2);
  assert.ok(call[1].phase>.24&&call[1].phase<=.25);
  assert.equal(call[2].progress,.75);
});
