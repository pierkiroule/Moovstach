import test from 'node:test';
import assert from 'node:assert/strict';
import {gestureHidesChrome,canQuietChrome,contextVisible} from '../src/editor/chrome.js';

test('a selection tap leaves chrome visible; purposeful movement hides it',()=>{
  assert.equal(gestureHidesChrome(null),false);
  assert.equal(gestureHidesChrome({kind:'compose',moved:false}),false);
  assert.equal(gestureHidesChrome({kind:'compose',moved:true}),true);
  assert.equal(gestureHidesChrome({kind:'record',moved:false}),false);
  assert.equal(gestureHidesChrome({kind:'record',moved:true}),true);
  for(const kind of ['lasso','nav','erase','dream-frame'])
    assert.equal(gestureHidesChrome({kind}),true);
});

test('quiet mode never makes validation, a busy operation or an open drawer fade',()=>{
  assert.equal(canQuietChrome(),true);
  for(const key of ['gesture','pending','proposal','busy','drawer','dialog','activeTool'])
    assert.equal(canQuietChrome({[key]:true}),false);
});

test('contextual actions work independently of the tool drawer',()=>{
  assert.equal(contextVisible({selection:true}),true);
  assert.equal(contextVisible({activeTool:true}),true);
  assert.equal(contextVisible({source:true,toolsOpen:false}),true);
  assert.equal(contextVisible({source:true,toolsOpen:true}),false);
  assert.equal(contextVisible({montage:true,selection:true}),false);
  assert.equal(contextVisible(),false);
});
