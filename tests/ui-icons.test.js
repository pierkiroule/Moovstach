import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ICONS,GUIDE,iconMarkup,setControlIcon} from '../src/editor/ui-icons.js';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');

test('each of the six guide gestures has the same local icon in the studio',()=>{
  assert.deepEqual(GUIDE.map(x=>x.id),['cut','compose','animate','export','reserve','new']);
  for(const step of GUIDE){
    assert.ok(step.label&&step.text);
    assert.ok(ICONS[step.id]);
    assert.match(iconMarkup(step.id),/<svg.*viewBox="0 0 24 24".*aria-hidden="true"/);
    assert.ok(html.includes('data-icon="'+step.id+'"'));
  }
  assert.equal(iconMarkup('unknown'),'');
});
test('all icon buttons have defined SVGs and icon-only controls retain accessible names',()=>{
  for(const [tag] of html.matchAll(/<button[^>]*data-icon="[^"]+"[^>]*>/g)){
    const name=tag.match(/data-icon="([^"]+)"/)[1];
    assert.ok(ICONS[name],name);
    if(tag.includes('icon-only'))assert.match(tag,/aria-label="[^"]+"/);
  }
  assert.equal(new Set([...html.matchAll(/id="([^"]+)"/g)].map(x=>x[1])).size,[...html.matchAll(/id="([^"]+)"/g)].length);
});
test('dynamic control icons preserve the existing button and update the accessible name',()=>{
  const values=new Map(),attrs=new Map();
  const button={dataset:{},style:{setProperty:(k,v)=>values.set(k,v),getPropertyValue:k=>values.get(k)},getAttribute:k=>attrs.get(k),setAttribute:(k,v)=>attrs.set(k,v)};
  setControlIcon(button,'play','Lire');
  const first=values.get('--ui-icon');
  assert.equal(button.dataset.icon,'play');assert.equal(attrs.get('aria-label'),'Lire');
  assert.match(first,/data:image\/svg\+xml/);
  setControlIcon(button,'pause','Mettre en pause');
  assert.notEqual(values.get('--ui-icon'),first);
  assert.equal(button.dataset.icon,'pause');assert.equal(attrs.get('aria-label'),'Mettre en pause');
});

test('DaliCut exposes persistent icon navigation and bilingual tutorial',()=>{
  assert.match(html,/<html lang="en">/);
  assert.match(html,/<h1 id="welcome-name">DaliCut<\/h1>/);
  assert.doesNotMatch(html,/guide-ring|guide-orbit|logo-snip/);
  for(const id of ['phase-cut','phase-compose','phase-animate','phase-mount','top-library','top-keep','guide-en','guide-fr']){
    assert.ok(html.includes('id="'+id+'"'));
  }
  assert.ok(GUIDE.every(step=>step.text&&step.fr));
  assert.match(html,/accept="\.dalicut,\.daliloop,/);
});

test('Loop exposes play and the layer strip without a record button',()=>{
  assert.match(html,/id="loop-controls"/);
  assert.match(html,/id="loop-layers"/);
  assert.match(html,/id="play"/);
  assert.doesNotMatch(html,/id="matter-animate"/);
  assert.match(GUIDE.find(step=>step.id==='animate').text,/freeze/);
});
