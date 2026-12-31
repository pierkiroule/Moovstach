import {Mesh,MeshGeometry,Shader,Texture} from 'pixi.js';
import {meshGrid} from '../mosh/deform.js';
import {matterField} from '../mosh/feather.js';
import {isCutMatter,wearsHalo} from '../mosh/material.js';
import {donorCanvasOf} from './assets.js';
import {maskBytes, unionMasks} from '../core/actor.js';
import {timingCanvas} from './creative-matter.js';
import {flowBytes} from '../core/flow.js';

const vertex=`
in vec2 aPosition; in vec2 aUV;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
out vec2 vUV;
void main(){
  vUV=aUV;
  gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(aPosition,1.)).xy,0.,1.);
}`;

// The core keeps the photographic identity. The two-sided distance field
// erodes the border with procedural grain, then borrows the surrounding
// photograph as a particulate halo. Neighbouring fragments therefore
// interleave their own pigment where they meet: the seam is never drawn.
const fragment=`
in vec2 vUV;
uniform sampler2D uImage; uniform sampler2D uMatter; uniform sampler2D uDonor;
uniform sampler2D uMask; uniform sampler2D uHole; uniform sampler2D uTiming;
uniform float uCreativeAlpha; uniform float uReveal; uniform float uWobble; uniform float uInkPhase; uniform float uScatter; uniform float uTimingOn;
uniform float uMaskOn; uniform float uHoleOn;
uniform sampler2D uFlow;
uniform float uFlowOn; uniform float uFlowPhase; uniform float uFlowAmp;
uniform vec2 uPixels;
uniform float uClean; uniform float uSoftness; uniform float uHalo; uniform float uRoughness;
uniform float uSaturation; uniform vec3 uTint; uniform vec4 uColor;
uniform float uClarity; uniform float uLift; uniform float uWarm; uniform float uGlow;
uniform float uSoft; uniform float uGrain; uniform float uDissolve;
out vec4 finalColor;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float valueNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
}
float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
// Vintage collage grade: chroma, warm highlights over cool shadows, lifted
// blacks. Local contrast is added separately from a tiny luma difference, so
// the photograph gains presence without a generic global contrast push.
vec3 grade(vec3 c){
  float l=luma(c);
  vec3 g=mix(vec3(l),c,uSaturation)*uTint;
  g+=uWarm*mix(vec3(-.050,.010,.070),vec3(.070,.020,-.060),smoothstep(.2,.8,l));
  g=g*(1.-uLift*.12)+uLift*.12*vec3(.90,.93,.99);
  return clamp(g,0.,1.);
}
void main(){
  // Plain alpha compositing. No sampling outside the fragment, no noise,
  // diffusion, donor texture or flow. Color-only artistic filters are safe.
  if(uClean>.5){
    vec2 p=vUV;
    p.x+=uWobble*sin(p.y*18.+uInkPhase*6.283);
    p.y+=uWobble*.45*sin(p.x*24.+uInkPhase*6.283);
    p.y+=uScatter*sin(floor(p.x*12.)*7.13);
    if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.)))){finalColor=vec4(0.);return;}
    vec4 c=texture(uImage,p);
    float m=1.;
    if(uMaskOn>.5)m=texture(uMask,p).r;
    if(uHoleOn>.5)m*=1.-texture(uHole,p).r;
    if(uReveal<.999 && uTimingOn>.5)m*=step(texture(uTiming,p).r,uReveal);
    float a=c.a*m*uCreativeAlpha;
    vec3 rgb=grade(c.rgb/max(c.a,.001));
    finalColor=vec4(rgb*a*uColor.rgb,a*uColor.a);
    return;
  }
  // A tiny vector field, oscillating with the loop, bends the sampling of the
  // photograph. Nothing is simulated: matter breathes and comes back.
  vec2 uv=vUV;
  if(uFlowOn>.5){
    vec2 vector=texture(uFlow,vUV).rg*2.-1.;
    uv=clamp(vUV+vector*uFlowAmp*sin(6.2831853*uFlowPhase),vec2(0.),vec2(1.));
  }
  vec4 c=texture(uImage,uv);
  vec2 cells=uv*uPixels/2.6;
  float n=valueNoise(cells)*.62+valueNoise(cells*2.7+17.3)*.38;
  // Non-destructive actor mask: the photograph itself is never rewritten.
  float m=1.;
  if(uMaskOn>.5)m=texture(uMask,uv).r;
  if(uHoleOn>.5)m*=1.-texture(uHole,uv).r;
  // The threshold wanders only where the mask is mid-transition, so cores stay
  // solid while the border crumbles into grains of the photograph itself.
  float band=4.*m*(1.-m);
  m=smoothstep(.26,.74,m+(n-.5)*uDissolve*band*1.7);
  float vis=m;
  c.a*=vis;
  vec4 edge=texture(uMatter,uv);
  float core=smoothstep(0.,.55,edge.r+(n-.5)*uRoughness);
  float aCore=c.a*mix(1.,core,uSoftness);
  // Reversed smoothstep edges are undefined in GLSL: use 1 - smoothstep.
  float rim=1.-smoothstep(0.,1.,edge.g+(n-.5)*uRoughness*.9);
  float sparkle=smoothstep(.42,.8,valueNoise(cells*3.7+41.7));
  // A fragment quad is a rectangle: fade the halo before its edge, so the
  // periphery never ends on a straight crop line.
  float border=min(min(vUV.x,1.-vUV.x),min(vUV.y,1.-vUV.y));
  rim*=smoothstep(0.,.09,border);
  float aHalo=uSoftness*uHalo*rim*(1.-step(.02,c.a))*(.3+.7*sparkle)*.45;
  float aMatHalo=uDissolve*band*sparkle*.5;
  vec2 pixel=max(uPixels,vec2(1.));
  vec2 tap=1.5/pixel,wide=4.5/pixel;
  float blurred=.25*(luma(texture(uImage,uv+vec2(tap.x,0.)).rgb)
    +luma(texture(uImage,uv-vec2(tap.x,0.)).rgb)
    +luma(texture(uImage,uv+vec2(0.,tap.y)).rgb)
    +luma(texture(uImage,uv-vec2(0.,tap.y)).rgb));
  // Halation and soft focus share the same wide taps: highlights bleed a warm
  // glow, and a small part of the blurred image keeps edges photographic
  // instead of crisp-digital.
  vec3 wideAvg=.25*(texture(uImage,uv+vec2(wide.x,0.)).rgb
    +texture(uImage,uv-vec2(wide.x,0.)).rgb
    +texture(uImage,uv+vec2(0.,wide.y)).rgb
    +texture(uImage,uv-vec2(0.,wide.y)).rgb);
  float wideLuma=luma(wideAvg);
  vec3 glow=vec3(1.,.86,.72)*max(0.,wideLuma-.58)*uGlow;
  vec3 graded=grade(c.rgb);
  graded=clamp(graded+(luma(c.rgb)-blurred)*uClarity*c.a,0.,1.);
  graded=mix(graded,wideAvg,uSoft);
  graded=clamp(graded+glow,0.,1.);
  // Silver grain: static per pixel, strongest in midtones so blacks and
  // highlights stay clean.
  float fleck=fract(sin(dot(floor(vUV*pixel),vec2(12.9898,78.233)))*43758.5453)-.5;
  graded=clamp(graded+fleck*uGrain*(.5+.5*(1.-abs(2.*luma(graded)-1.))),0.,1.);
  vec4 donorSample=texture(uDonor,uv);
  vec3 donor=grade(donorSample.rgb);
  float a=min(1.,aCore+aHalo*(1.-aCore)+aMatHalo*(1.-aCore));
  vec3 rgb=a>.002?(graded*(aCore+aMatHalo)+donor*aHalo*(1.-aCore)*(donorSample.a))/a:c.rgb;
  // Pixi v8 blends premultiplied alpha, so the colour carries its own alpha.
  finalColor=vec4(rgb*a*uColor.rgb,a*uColor.a);
}`;

function prepareFeather(asset){
  if(asset.feather)return asset.feather;
  const scale=Math.min(1,192/Math.max(asset.source.width,asset.source.height));
  const w=Math.max(1,Math.round(asset.source.width*scale)),h=Math.max(1,Math.round(asset.source.height*scale));
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(asset.source,0,0,w,h);
  const rgba=g.getImageData(0,0,w,h),alpha=new Uint8Array(w*h);
  for(let i=0;i<alpha.length;i++)alpha[i]=rgba.data[i*4+3];
  const cut=isCutMatter(asset);
  const field=matterField(alpha,w,h,cut?{inner:.03,outer:.05,band:.06}:{inner:.055,outer:.14,band:.08});
  for(let i=0;i<alpha.length;i++){
    rgba.data[i*4]=field.inside[i];
    rgba.data[i*4+1]=field.outside[i];
    rgba.data[i*4+2]=255;
    // Alpha must stay opaque: the GPU premultiplies canvas textures, which
    // would multiply the distance field by itself.
    rgba.data[i*4+3]=255;
  }
  g.putImageData(rgba,0,0);
  asset.feather=Texture.from(c);return asset.feather;
}

// The halo needs straight photographic RGB. A canvas texture is uploaded
// premultiplied, so transparent pixels would turn black; this copy keeps
// alpha opaque and therefore the surrounding colours intact.
function prepareDonor(asset){
  const canvas=donorCanvasOf(asset);
  if(!canvas)return null;
  if(asset.donorTexture)return asset.donorTexture;
  asset.donorTexture=Texture.from(canvas);
  return asset.donorTexture;
}

export function createPhotoMesh(asset,{clean=false}={}){
  const grid=meshGrid(asset.width,asset.height),geometry=new MeshGeometry(grid);
  const shader=Shader.from({gl:{vertex,fragment},resources:{
    uImage:asset.texture.source,
    uMatter:(clean?Texture.WHITE:prepareFeather(asset)).source,
    uDonor:(clean?Texture.WHITE:prepareDonor(asset)??asset.texture).source,
    uMask:Texture.WHITE.source,uHole:Texture.WHITE.source,uFlow:Texture.WHITE.source,uTiming:Texture.WHITE.source,
    photo:{
      uClean:{value:clean?1:0,type:'f32'},
      uCreativeAlpha:{value:1,type:'f32'},uReveal:{value:1,type:'f32'},uWobble:{value:0,type:'f32'},uInkPhase:{value:0,type:'f32'},uScatter:{value:0,type:'f32'},uTimingOn:{value:0,type:'f32'},
      uSoftness:{value:0,type:'f32'},
      uMaskOn:{value:0,type:'f32'},uHoleOn:{value:0,type:'f32'},
      uFlowOn:{value:0,type:'f32'},uFlowPhase:{value:0,type:'f32'},uFlowAmp:{value:.045,type:'f32'},
      uHalo:{value:wearsHalo(asset)&&donorCanvasOf(asset)?1:0,type:'f32'},
      uRoughness:{value:isCutMatter(asset)?.58:.32,type:'f32'},
      uSaturation:{value:1,type:'f32'},
      uClarity:{value:0,type:'f32'},
      uLift:{value:0,type:'f32'},
      uWarm:{value:0,type:'f32'},
      uGlow:{value:0,type:'f32'},
      uSoft:{value:0,type:'f32'},
      uDissolve:{value:.85,type:'f32'},
      uGrain:{value:0,type:'f32'},
      uTint:{value:new Float32Array([1,1,1]),type:'vec3<f32>'},
      uPixels:{value:new Float32Array([asset.source.width,asset.source.height]),type:'vec2<f32>'},
      uColor:{value:new Float32Array([1,1,1,1]),type:'vec4<f32>'},
    }
  }});
  const mesh=new Mesh({geometry,shader,texture:Texture.WHITE});
  return {mesh,shader,geometry,base:grid.positions.slice(),asset,uniforms:shader.resources.photo.uniforms};
}
export function photoSoftness(item,amount,grade=null){
  if(amount>0)item.shader.resources.uMatter=prepareFeather(item.asset).source;
  const u=item.uniforms;
  u.uSoftness=amount;
  if(grade){
    u.uTint[0]=grade.tint[0];u.uTint[1]=grade.tint[1];u.uTint[2]=grade.tint[2];
    u.uSaturation=grade.saturation;
    if(grade.clarity!==undefined)u.uClarity=grade.clarity;
    if(grade.lift!==undefined)u.uLift=grade.lift;
    if(grade.warm!==undefined)u.uWarm=grade.warm;
    if(grade.glow!==undefined)u.uGlow=grade.glow;
    if(grade.soft!==undefined)u.uSoft=grade.soft;
    if(grade.grain!==undefined)u.uGrain=grade.grain;
    if(grade.roughness!==undefined)u.uRoughness=grade.roughness;
    u.uHalo=wearsHalo(item.asset)&&donorCanvasOf(item.asset)?(grade.halo??1):0;
  }
}
function maskTexture(item,slot,mask){
  const cache=item.maskSlots??=(new Map()),known=cache.get(slot);
  const version=mask?.version??0;
  if(known&&known.mask===mask&&known.version===version)return known.texture;
  if(known){known.texture.destroy(true);cache.delete(slot);}
  if(!mask)return null;
  let texture;
  const canvas=document.createElement('canvas');canvas.width=mask.w;canvas.height=mask.h;
  const bytes=maskBytes(mask),image=new ImageData(mask.w,mask.h);
  for(let i=0;i<bytes.length;i++){
    image.data[i*4]=bytes[i];image.data[i*4+1]=bytes[i];image.data[i*4+2]=bytes[i];image.data[i*4+3]=255;
  }
  canvas.getContext('2d').putImageData(image,0,0);
  texture=Texture.from(canvas);texture.source.scaleMode='linear';cache.set(slot,{mask,version,texture});return texture;
}
// Masks live in the actor's own pixel space, so any depth of LiveCut can be
// sampled from the same photograph without duplicating its pixels.
const combinedHoles=new WeakMap();
function holesFor(actor){
  if(!actor.holes||!actor.erase)return actor.holes??actor.erase??null;
  const a=actor.holes,b=actor.erase,key=combinedHoles.get(actor);
  if(key&&key.a===a&&key.b===b&&key.av===(a.version??0)&&key.bv===(b.version??0))return key.mask;
  const mask=unionMasks(a,b);combinedHoles.set(actor,{a,b,av:a.version??0,bv:b.version??0,mask});return mask;
}
export function photoMask(item,actor){
  const visible=maskTexture(item,'visible',actor.mask);
  // Holes and erasures both remove matter, so they add up; the visibility mask
  // must never be handed over as a hole, which would invert the whole actor.
  const holes=holesFor(actor);
  item.shader.resources.uMask=(visible??Texture.WHITE).source;
  item.shader.resources.uHole=(maskTexture(item,'holes',holes)??Texture.WHITE).source;
  item.uniforms.uMaskOn=visible?1:0;
  item.uniforms.uHoleOn=holes?1:0;
}
const flowTextures=new WeakMap();
function flowTexture(flow){
  const version=flow.version??0,known=flowTextures.get(flow);
  if(known&&known.version===version)return known.texture;
  if(known)known.texture.destroy(true);
  const canvas=document.createElement('canvas');canvas.width=flow.w;canvas.height=flow.h;
  const bytes=flowBytes(flow),image=new ImageData(flow.w,flow.h);
  for(let i=0;i<flow.w*flow.h;i++){
    image.data[i*4]=bytes[i*2];image.data[i*4+1]=bytes[i*2+1];image.data[i*4+2]=128;image.data[i*4+3]=255;
  }
  canvas.getContext('2d').putImageData(image,0,0);
  const texture=Texture.from(canvas);flowTextures.set(flow,{version,texture});return texture;
}
export function photoFlow(item,actor,phase=0){
  const flow=actor.flow;
  item.shader.resources.uFlow=(flow?flowTexture(flow):Texture.WHITE).source;
  item.uniforms.uFlowOn=flow?1:0;
  item.uniforms.uFlowPhase=phase;
}
export function destroyPhotoMesh(item){
  item.mesh.destroy();item.geometry.destroy();item.shader.destroy();
  for(const entry of item.maskSlots?.values()??[])entry.texture.destroy(true);item.maskSlots?.clear();
}

export function photoCreative(item,pose){
  const u=item.uniforms,a=item.asset;
  if(pose.reveal<.999&&['text','drawing'].includes(a.matter?.kind)&&!a.timingTexture){
    const c=timingCanvas(a);if(c){a.timingTexture=Texture.from(c);a.timingTexture.source.scaleMode='nearest';}
  }
  if(a.timingTexture&&item.timingTexture!==a.timingTexture){item.shader.resources.uTiming=a.timingTexture.source;item.timingTexture=a.timingTexture;}
  u.uCreativeAlpha=pose.alpha;u.uTimingOn=a.timingTexture?1:0;u.uReveal=pose.reveal;u.uWobble=pose.wobble+pose.drift*.002;u.uInkPhase=pose.phase;u.uScatter=pose.scatter;
}
