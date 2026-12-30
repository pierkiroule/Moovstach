import test from 'node:test';
import assert from 'node:assert/strict';
import {PRESETS,DEFAULT_PRESET,preset,gradeOf} from '../src/mosh/presets.js';

test('five presets share one parameter space',()=>{
  const names=Object.keys(PRESETS);
  assert.equal(names.length,6);
  for(const name of names){
    const value=PRESETS[name];
    assert.ok(value.label.length>2);
    assert.equal(value.tint.length,3);
    assert.ok(value.saturation>0&&value.saturation<2);
    assert.ok(value.clarity>=0&&value.clarity<=.6,'clarté locale bornée');
    assert.ok(value.lift>=0&&value.lift<=.5,'noirs relevés modérés');
    assert.ok(value.warm>=-.6&&value.warm<=1,'dominante chaude/froide bornée');
    assert.ok(value.glow>=0&&value.glow<=.8,'halo borné');
    assert.ok(value.soft>=0&&value.soft<=.35,'mise au point douce bornée');
    assert.ok(value.grain>=0&&value.grain<=.12,'grain borné');
    assert.ok(value.roughness>=0&&value.roughness<=1);
    assert.ok(value.halo>0);
    assert.ok(['mosh','wake','watercolor','off'].includes(value.binder.mode));
    assert.ok(value.binder.intensity>=0&&value.binder.intensity<=1);
  }
});

test('unknown names fall back and grades are copies',()=>{
  assert.equal(preset('inconnu'),PRESETS[DEFAULT_PRESET]);
  const grade=gradeOf('liquide');
  grade.tint[0]=9;
  assert.notEqual(PRESETS.liquide.tint[0],9);
  assert.deepEqual(PRESETS[DEFAULT_PRESET].binder,{mode:'mosh',intensity:.55});
  assert.equal(preset('argentique').label,'Rêve argentique');
  assert.ok(preset('argentique').clarity>0,'le rendu par défaut a du contraste local');
  const none=preset('neutre');
  assert.deepEqual([...none.tint],[1,1,1]);
  assert.equal(none.saturation,1);assert.equal(none.clarity,0);
  assert.equal(none.lift,0);assert.equal(none.warm,0);assert.equal(none.glow,0);
  assert.equal(none.soft,0);assert.equal(none.grain,0);
});
