import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('index.html'),theme=read('src/editor/neo-paper.css'),welcome=read('src/editor/welcome.js');
test('the scissors have two articulated blades and cut the same actual moustache path',()=>{
  const svg=html.match(/<svg class="welcome-logo"[\s\S]*?<\/svg>/)[0];
  assert.match(svg,/id="dalicut-mark-moustache"/);
  assert.match(svg,/clipPath id="dalicut-mark-main"/);
  assert.match(svg,/clipPath id="dalicut-mark-tip"/);
  assert.match(svg,/class="mark-fragment"><use href="#dalicut-mark-moustache"/);
  assert.equal([...svg.matchAll(/href="#dalicut-mark-blade"/g)].length,2);
  assert.match(svg,/class="mark-blade mark-blade-a"/);
  assert.match(svg,/class="mark-blade mark-blade-b"/);
});
test('logo cuts after the closure, restores itself, and plays only on demand',()=>{
  assert.match(theme,/@keyframes mark-jaw-a[\s\S]*?39%,46%/);
  assert.match(theme,/@keyframes mark-paper-fall[\s\S]*?0%,43%[\s\S]*?91%,100%/);
  assert.match(theme,/\.mark-playing \.mark-fragment \{animation:mark-paper-fall 3\.4s/);
  assert.doesNotMatch(theme,/animation:mark-[^;}]*infinite/);
  assert.match(welcome,/logo\?\.addEventListener\('click',replayLogo\)/);
  assert.match(welcome,/dialog.showModal\(\);replayLogo\(\)/);
  assert.match(html,/<button id="logo-replay" type="button" aria-label="Replay logo animation"/);
});
test('the animated identity has a static reduced-motion alternative and matching local favicon',()=>{
  assert.match(theme,/@media\(prefers-reduced-motion:reduce\)[\s\S]*animation:none!important/);
  assert.match(welcome,/logo\.disabled=reducedMotion\.matches/);
  assert.match(html,/rel="icon" type="image\/svg\+xml" href="\.\/mark\.svg"/);
  assert.match(read('public/mark.svg'),/id="dalicut-mark-moustache"/);
});
test('the editorial collage reuses three bundled public-domain library assets',()=>{
  const collage=html.match(/<div class="welcome-collage"[\s\S]*?<\/div>/)[0];
  const photos=[...collage.matchAll(/src="\.\/materials\/([^"]+)"/g)].map(x=>x[1]);
  const catalog=JSON.parse(read('src/materials/catalog.json'));
  assert.equal(photos.length,3);
  for(const name of photos){
    assert.ok(existsSync(new URL('../public/materials/'+name,import.meta.url)));
    assert.equal(catalog.find(e=>e.file===name)?.license,'CC0-1.0');
  }
});
test('Neo Paper preserves five phase destinations with a non-color selected outline',()=>{
  assert.match(html,/href="\.\/src\/editor\/neo-paper.css"/);
  for(const id of ['phase-cut','phase-compose','phase-animate','phase-mount','top-library'])assert.match(theme,new RegExp('#'+id+'\\s*\\{'));
  assert.match(theme,/#phase-tabs button\[aria-pressed=true\][\s\S]*?inset 0 0 0 2px/);
  assert.match(theme,/min-width:44px/);
  assert.match(html,/id="learn-open"/);
  assert.match(html,/id="welcome-start"/);
});
