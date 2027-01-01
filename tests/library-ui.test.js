import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {libraryDestination} from '../src/editor/workbench.js';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/editor/main.js',import.meta.url),'utf8');
test('the universal library contains all categories and the film scene picker',()=>{
  const tray=html.match(/<aside id="reserve-tray"[\s\S]*?<\/aside>/)[0];
  assert.deepEqual([...tray.matchAll(/data-palette="([^"]+)"/g)].map(m=>m[1]),['sources','fragments','forms','scenes','film']);
  assert.match(tray,/id="film-picker"/);
  assert.doesNotMatch(html,/<dialog id="film-picker"/);
  assert.match(tray,/id="reserve-import"/);
  assert.match(tray,/id="library-new-scene"/);
  assert.match(tray,/id="project-file"/);
});
test('all phase defaults point to an existing library category',()=>{
  for(const phase of ['cut','compose','animate','mount'])assert.match(html,new RegExp('data-palette="'+libraryDestination(phase).tab+'"'));
});
test('there are five visible primary destinations and no manual save shortcuts',()=>{
  const nav=html.match(/<nav id="phase-tabs"[\s\S]*?<\/nav>/)[0];
  assert.equal([...nav.matchAll(/<button[^>]*>/g)].filter(m=>!m[0].includes(' hidden')&&!m[0].includes('id="phase-help"')).length,5);
  for(const id of ['add-photo','matter-stash','radial-keep','library-handle'])assert.match(html,new RegExp('<button[^>]*id="'+id+'"[^>]*hidden'));
  assert.match(main,/onOpenLibrary:\(\)=>openLibrary\('scenes'\)/);
});
test('Simple presents visual presets while the underlying selects remain intact',()=>{
  for(const id of ['motion-preset','creative-preset','motion-tiles','creative-tiles'])assert.match(html,new RegExp('id="'+id+'"'));
  assert.match(main,/renderEffectTiles\('motion-preset','motion-tiles'\)/);
});
test('the material picker keeps its only Import action next to search, outside either scrolling gallery',()=>{
  const dialog=html.match(/<dialog id="image-picker"[\s\S]*?<\/dialog>/)[0];
  const search=dialog.indexOf('id="dali-search-form"'),action=dialog.indexOf('id="picker-add"'),results=dialog.indexOf('id="dali-search-results"'),local=dialog.indexOf('id="picker-grid"');
  assert.ok(search>=0&&search<action&&action<results&&action<local);
  assert.equal((dialog.match(/id="picker-add"/g)||[]).length,1);
  const css=readFileSync(new URL('../src/editor/neo-paper.css',import.meta.url),'utf8');
  assert.match(css,/#dali-search,#picker-grid\{[^}]*overflow-y:auto/);
  assert.match(css,/#picker-add\{[^}]*min-height:44px/);
  const picker=readFileSync(new URL('../src/editor/material-picker.js',import.meta.url),'utf8');
  assert.match(picker,/grid\.hidden=searching/);
  assert.match(picker,/Import \('\+n\+'\)'/);
});
