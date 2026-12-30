// One engine, five coherent moods. A preset only recombines the same
// uniforms; it never switches on a separate pipeline. `clarity` is local
// contrast, `lift` raises the blacks, `warm` splits highlights and shadows.
export const PRESETS=Object.freeze({
  argentique:Object.freeze({label:'Rêve argentique',tint:Object.freeze([1.03,1.,.94]),saturation:1.18,clarity:.5,lift:.34,warm:1,glow:.38,soft:.14,grain:.055,roughness:.55,halo:.9,binder:Object.freeze({mode:'mosh',intensity:.55})}),
  liquide:Object.freeze({label:'Songe liquide',tint:Object.freeze([.97,1.,1.05]),saturation:1.15,clarity:.24,lift:.16,warm:-.5,glow:.22,soft:.1,grain:.04,roughness:.62,halo:1,binder:Object.freeze({mode:'watercolor',intensity:.55})}),
  vegetale:Object.freeze({label:'Mémoire végétale',tint:Object.freeze([.97,1.03,.94]),saturation:1.,clarity:.3,lift:.2,warm:-.3,glow:.18,soft:.08,grain:.04,roughness:.5,halo:.85,binder:Object.freeze({mode:'wake',intensity:.5})}),
  mirage:Object.freeze({label:'Mirage',tint:Object.freeze([1.06,1.01,.93]),saturation:1.14,clarity:.52,lift:.3,warm:1,glow:.5,soft:.2,grain:.06,roughness:.6,halo:1,binder:Object.freeze({mode:'mosh',intensity:.62})}),
  poussiere:Object.freeze({label:'Poussière de rêve',tint:Object.freeze([1.03,1.,.98]),saturation:.86,clarity:.18,lift:.42,warm:.3,glow:.26,soft:.12,grain:.075,roughness:.7,halo:1.1,binder:Object.freeze({mode:'wake',intensity:.45})}),
  neutre:Object.freeze({label:'Sans filtre',tint:Object.freeze([1,1,1]),saturation:1,clarity:0,lift:0,warm:0,glow:0,soft:0,grain:0,roughness:.55,halo:.9,binder:Object.freeze({mode:'mosh',intensity:.55})}),
});
export const DEFAULT_PRESET='argentique';
export function preset(name){return PRESETS[name]??PRESETS[DEFAULT_PRESET];}
export function gradeOf(name){
  const value=preset(name);
  return {tint:[...value.tint],saturation:value.saturation,clarity:value.clarity,
    lift:value.lift,warm:value.warm,glow:value.glow,soft:value.soft,grain:value.grain,
    roughness:value.roughness,halo:value.halo};
}
