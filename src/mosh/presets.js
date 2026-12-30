// One engine, five coherent moods. A preset only recombines the same
// uniforms; it never switches on a separate pipeline.
export const PRESETS=Object.freeze({
  argentique:Object.freeze({label:'Rêve argentique',tint:Object.freeze([1.02,1.,.96]),saturation:.9,roughness:.55,halo:.9,binder:Object.freeze({mode:'mosh',intensity:.55})}),
  liquide:Object.freeze({label:'Songe liquide',tint:Object.freeze([.97,1.,1.05]),saturation:1.08,roughness:.62,halo:1,binder:Object.freeze({mode:'watercolor',intensity:.55})}),
  vegetale:Object.freeze({label:'Mémoire végétale',tint:Object.freeze([.97,1.03,.94]),saturation:.86,roughness:.5,halo:.85,binder:Object.freeze({mode:'wake',intensity:.5})}),
  mirage:Object.freeze({label:'Mirage',tint:Object.freeze([1.06,1.01,.93]),saturation:1.02,roughness:.6,halo:1,binder:Object.freeze({mode:'mosh',intensity:.62})}),
  poussiere:Object.freeze({label:'Poussière de rêve',tint:Object.freeze([1.03,1.,.98]),saturation:.72,roughness:.7,halo:1.1,binder:Object.freeze({mode:'wake',intensity:.45})}),
});
export const DEFAULT_PRESET='argentique';
export function preset(name){return PRESETS[name]??PRESETS[DEFAULT_PRESET];}
export function gradeOf(name){
  const value=preset(name);
  return {tint:[...value.tint],saturation:value.saturation,roughness:value.roughness,halo:value.halo};
}
