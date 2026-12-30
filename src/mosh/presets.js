// One engine, five coherent moods. A preset only recombines the same
// uniforms; it never switches on a separate pipeline. `clarity` is local
// contrast, `lift` raises the blacks, `warm` splits highlights and shadows.
export const PRESETS=Object.freeze({
  argentique:Object.freeze({label:'Rêve argentique',tint:Object.freeze([1.02,1.,.955]),saturation:1.06,clarity:.3,lift:.2,warm:.6,roughness:.55,halo:.9,binder:Object.freeze({mode:'mosh',intensity:.55})}),
  liquide:Object.freeze({label:'Songe liquide',tint:Object.freeze([.97,1.,1.05]),saturation:1.12,clarity:.16,lift:.1,warm:-.35,roughness:.62,halo:1,binder:Object.freeze({mode:'watercolor',intensity:.55})}),
  vegetale:Object.freeze({label:'Mémoire végétale',tint:Object.freeze([.97,1.03,.94]),saturation:.98,clarity:.22,lift:.14,warm:-.15,roughness:.5,halo:.85,binder:Object.freeze({mode:'wake',intensity:.5})}),
  mirage:Object.freeze({label:'Mirage',tint:Object.freeze([1.06,1.01,.93]),saturation:1.1,clarity:.34,lift:.22,warm:.85,roughness:.6,halo:1,binder:Object.freeze({mode:'mosh',intensity:.62})}),
  poussiere:Object.freeze({label:'Poussière de rêve',tint:Object.freeze([1.03,1.,.98]),saturation:.82,clarity:.12,lift:.3,warm:.2,roughness:.7,halo:1.1,binder:Object.freeze({mode:'wake',intensity:.45})}),
});
export const DEFAULT_PRESET='argentique';
export function preset(name){return PRESETS[name]??PRESETS[DEFAULT_PRESET];}
export function gradeOf(name){
  const value=preset(name);
  return {tint:[...value.tint],saturation:value.saturation,clarity:value.clarity,
    lift:value.lift,warm:value.warm,roughness:value.roughness,halo:value.halo};
}
