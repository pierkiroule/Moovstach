import {Container,Mesh,MeshGeometry,RenderTexture,Shader,Sprite,Texture} from 'pixi.js';
import {meshGrid} from '../mosh/deform.js';
import {binderParameters,binderHistory,binderFloodSteps} from '../mosh/binder.js';
import {SCENE} from './geometry.js';
import {wrap} from '../core/index.js';

const vertex=`
in vec2 aPosition; in vec2 aUV;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
out vec2 vUV;
void main(){
  vUV=aUV;
  gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(aPosition,1.0)).xy,0.,1.);
}`;

// A quarter-resolution nearest-donor field. Coordinates fit losslessly into
// two 8-bit channels (90 × 160); alpha marks valid seeds. All passes stay GPU-side.
const floodFragment=`
in vec2 vUV;
uniform sampler2D uInput;
uniform vec2 uGrid;
uniform float uStep;
uniform float uSeed;
out vec4 finalColor;
void main(){
  vec2 p=floor(vUV*uGrid);
  if(uSeed>.5){
    float occupied=texture(uInput,vUV).a;
    finalColor=occupied>.001?vec4(p/255.,0.,1.):vec4(0.);
    return;
  }
  vec4 best=vec4(0.);
  float dBest=1e12;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 q=p+vec2(float(x),float(y))*uStep;
    if(any(lessThan(q,vec2(0.)))||any(greaterThanEqual(q,uGrid)))continue;
    vec4 c=texture(uInput,(q+.5)/uGrid);
    if(c.a<.5)continue;
    vec2 delta=floor(c.rg*255.+.5)-p;
    float d=dot(delta,delta);
    if(d<dBest){best=c;dBest=d;}
  }
  finalColor=best;
}`;

// Directional texture transport over an opaque, warped extension of the
// photographic matter. Local encounters and historical poses remain distinct.
const fragment=`
in vec2 vUV;
uniform sampler2D uSolid; uniform sampler2D uPast;
uniform sampler2D uDonor; uniform sampler2D uFallback;
uniform vec2 uGrid; uniform vec3 uPalette;
uniform vec2 uSize;
uniform float uReach; uniform float uIntensity; uniform float uStyle; uniform float uWarp;
uniform float uMemory; uniform float uPhase;
out vec4 finalColor;
const float TAU=6.28318530718;
vec4 sampleMatter(sampler2D tex,vec2 p){
  if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.))))return vec4(0.);
  return texture(tex,p);
}
float grain(vec2 p){return fract(sin(dot(mod(p,127.),vec2(12.9898,78.233)))*43758.5453);}
vec2 mirrorUV(vec2 p){return 1.-abs(mod(p,2.)-1.);}
vec3 photographed(vec2 uv){
  vec4 c=texture(uFallback,mirrorUV(uv));
  return mix(uPalette,c.rgb/max(c.a,.001),c.a);
}
vec3 extendDonor(vec2 uv,vec2 drift,float fibre,vec3 fallback){
  vec4 seed=texture(uDonor,clamp(uv,vec2(0.),vec2(1.)));
  if(seed.a<.5)return fallback;
  vec2 at=(floor(seed.rg*255.+.5)+.5)/uGrid;
  vec4 base=texture(uSolid,at);
  if(base.a<.001)return fallback;
  vec3 color=base.rgb/max(base.a,.001);
  vec2 delta=(at-vUV)*uSize;
  float distance=length(delta);
  vec2 inward=delta/max(distance,1.);
  // Fold a ribbon into the donor instead of stretching one border pixel
  // indefinitely. The detailed inner sample is used only if it exists.
  float depth=3.+(8.+min(distance*.20,35.))*(.5+.5*fibre);
  vec2 side=vec2(-inward.y,inward.x);
  vec4 inner=sampleMatter(uSolid,at+(inward*depth+side*drift.x*.24)/uSize);
  vec4 near=sampleMatter(uSolid,at+(inward*(depth*.38)+side*drift.y*.22)/uSize);
  color=mix(color,near.rgb/max(near.a,.001),near.a*.65);
  return mix(color,inner.rgb/max(inner.a,.001),inner.a*.70);
}
void main(){
  vec4 solid=texture(uSolid,vUV);
  if(solid.a>.995){finalColor=vec4(solid.rgb/max(solid.a,.001),1.);return;}
  vec2 p=vUV*uSize;
  float t=uPhase*TAU;
  // Fixed spatial fibres + periodic drift, independent of frame order.
  float flow=sin(p.y*.058+sin(p.x*.024+t)*1.8)+.6*sin(p.x*.047-p.y*.025-t);
  float fine=sin(p.y*.21+p.x*.027+flow*2.);
  float block=grain(floor(p/vec2(13.,5.)))-.5;
  float angle=uStyle<.5?flow*.22+block*.32:flow*.36;
  // Stretch across the entire scene, even where no local ray finds matter.
  // Warp the donor lookup itself, so seams become organic/datamoshed.
  vec2 bendGlobal=vec2(flow*18.+block*22.,fine*12.+sin(p.x*.029+t)*20.)*uWarp*uIntensity;
  if(uStyle>1.5)bendGlobal=vec2(flow*24.,sin(p.x*.035+t)*23.)*uIntensity;
  vec2 q=vUV+bendGlobal/uSize;
  vec3 photo=photographed(vUV*vec2(1.35,1.08)+bendGlobal/uSize*.8);
  vec3 extension=extendDonor(q,bendGlobal,fine,photo);
  // A second displaced sample softens Voronoi boundaries and retains texture.
  vec3 other=extendDonor(q+(vec2(-bendGlobal.y,bendGlobal.x)*.5+vec2(12.,8.))/uSize,bendGlobal,-fine,photo);
  float blend=uStyle>1.5?.52:.18+.17*(.5+.5*fine);
  extension=mix(extension,other,blend);
  // Reintroduce folded photographic detail in broad expanses, not white paper.
  extension=mix(extension,photo,uStyle>1.5?.25:.14+.08*(.5+.5*fine));
  vec3 pigment=vec3(0.),strongest=vec3(0.);
  vec2 balance=vec2(0.);
  float mass=0.,peak=0.,dominance=0.;
  float rays[8];
  float radius=uReach*(.55+.45*uIntensity);
  for(int i=0;i<8;i++){
    float a=float(i)*TAU/8.+angle;
    vec2 dir=vec2(cos(a),sin(a));
    float best=0.;vec3 donor=vec3(0.);
    for(int j=0;j<6;j++){
      float r=(float(j)+.55)/6.;
      float distance=r*radius;
      vec2 side=vec2(-dir.y,dir.x);
      float bend=(flow*7.+fine*2.+(uStyle<.5?block*18.:0.))*uWarp*r;
      vec2 q=vUV+(dir*distance+side*bend)/uSize;
      vec4 c=sampleMatter(uSolid,q);
      float w=c.a*pow(1.-r,1.65);
      if(w>best){
        best=w;donor=c.rgb/max(c.a,.001);
        // Keep real photographic detail by sampling slightly inside the
        // donor, rather than endlessly repeating its antialiased edge.
        vec4 inner=sampleMatter(uSolid,q+(dir*(3.+7.*r)+side*fine*2.)/uSize);
        donor=mix(donor,inner.rgb/max(inner.a,.001),inner.a*.62);
      }
    }
    pigment+=donor*best;mass+=best;balance+=dir*best;
    rays[i]=best;peak=max(peak,best);
    float band=.5+.5*sin(p.y*.21+p.x*.018+float(i)*2.1+flow*2.+block*1.4);
    float score=best*(uStyle<.5?.6+.4*band:1.);
    if(score>dominance){dominance=score;strongest=donor;}
  }
  float meeting=1.-length(balance)/max(mass,.001);
  float rest=smoothstep(.15,.83,meeting);
  // A weak capillary rim for a single edge, stronger when opposing edges meet.
  float opposition=0.;
  for(int i=0;i<4;i++) opposition=max(opposition,min(rays[i],rays[i+4]));
  float connective=peak*.035+sqrt(opposition)*(.55+.45*rest)*smoothstep(.08,.55,mass);
  vec3 tone=pigment/max(mass,.001);
  float streak=.5+.5*sin(p.y*.16+flow*3.+block*1.5);
  float contrast=uStyle<.5?.62+.30*streak:uStyle<1.5?.42:.12;
  tone=mix(tone,strongest,contrast);
  vec2 drift=vec2(flow*9.+block*19.,fine*2.+sin(t)*2.)*uWarp/uSize;
  vec4 trail=sampleMatter(uPast,vUV+drift)*.58+
    sampleMatter(uPast,vUV-drift*.45)*.28+sampleMatter(uPast,vUV+drift*2.)*.14;
  // Do not turn a stationary solid's previous pose into a permanent halo.
  float oldCoverage=texture(uPast,vUV).a;
  float wake=max(oldCoverage,trail.a*.65)*(1.-solid.a)*uMemory;
  vec3 wakeColor=trail.rgb/max(trail.a,.001);
  if(trail.a<.01)wakeColor=texture(uPast,vUV).rgb/max(oldCoverage,.001);
  float trailWeight=wake*(uStyle>1.5?.35:.92);
  float linkWeight=connective*(uStyle>1.5?.95:1.55);
  vec3 local=(tone*linkWeight+wakeColor*trailWeight)/max(linkWeight+trailWeight,.001);
  float amount=clamp(linkWeight+trailWeight,0.,.98)*uIntensity;
  vec3 color=mix(extension,local,amount);
  float paperGrain=(grain(floor(p*1.8))-.5)*.045;
  color=clamp(color+paperGrain+fine*.018*uWarp,0.,1.);
  // The actual silhouettes are drawn later at their original resolution.
  finalColor=vec4(color,1.);
}`;

function makeTarget(){
  return RenderTexture.create({width:SCENE.width,height:SCENE.height,resolution:.5,antialias:false});
}
const FLOOD_GRID=Object.freeze({width:SCENE.width/4,height:SCENE.height/4});
const FLOOD_STEPS=binderFloodSteps(FLOOD_GRID.width,FLOOD_GRID.height);
function makeFloodTarget(){
  return RenderTexture.create({width:SCENE.width,height:SCENE.height,resolution:.25,scaleMode:'nearest',antialias:false});
}
const palettes=new WeakMap();
function paletteFor(asset){
  if(palettes.has(asset))return palettes.get(asset);
  const c=document.createElement('canvas');c.width=c.height=32;
  const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(asset.source,0,0,32,32);
  const pixels=g.getImageData(0,0,32,32).data;
  let r=0,b=0,h=0,weight=0;
  for(let i=0;i<pixels.length;i+=4){
    const a=pixels[i+3]/255;r+=pixels[i]*a;h+=pixels[i+1]*a;b+=pixels[i+2]*a;weight+=a;
  }
  const value=weight?new Float32Array([r,h,b].map(n=>n/(255*weight))):new Float32Array([.27,.30,.32]);
  palettes.set(asset,value);return value;
}
function captureItem(asset){
  const grid=meshGrid(asset.width,asset.height);
  const geometry=new MeshGeometry(grid);
  return {mesh:new Mesh({geometry,texture:asset.texture}),geometry,base:grid.positions.slice(),asset};
}

export class BinderRenderer{
  #renderer;#getAsset;#capture=new Container();#items=new Map();#solid;#past;#output;#field;#shader;#geometry;#uniforms;#floodTargets;#floodShader;#floodMesh;#floodUniforms;
  constructor(renderer,getAsset){
    this.#renderer=renderer;this.#getAsset=getAsset;
    this.#solid=makeTarget();this.#past=makeTarget();this.#output=makeTarget();
    const grid=meshGrid(SCENE.width,SCENE.height,1);
    for(let i=0;i<grid.positions.length;i+=2){grid.positions[i]+=SCENE.width/2;grid.positions[i+1]+=SCENE.height/2;}
    this.#geometry=new MeshGeometry(grid);
    this.#floodTargets=[makeFloodTarget(),makeFloodTarget()];
    this.#floodShader=Shader.from({gl:{vertex,fragment:floodFragment},resources:{
      uInput:this.#solid.source,
      flood:{uGrid:{value:new Float32Array([FLOOD_GRID.width,FLOOD_GRID.height]),type:'vec2<f32>'},
        uStep:{value:0,type:'f32'},uSeed:{value:1,type:'f32'}}
    }});
    this.#floodUniforms=this.#floodShader.resources.flood.uniforms;
    this.#floodMesh=new Mesh({geometry:this.#geometry,shader:this.#floodShader,texture:Texture.WHITE});
    this.#shader=Shader.from({gl:{vertex,fragment},resources:{
      uSolid:this.#solid.source,uPast:this.#past.source,uDonor:this.#floodTargets[0].source,uFallback:Texture.WHITE.source,
      binder:{
        uSize:{value:new Float32Array([SCENE.width,SCENE.height]),type:'vec2<f32>'},
        uGrid:{value:new Float32Array([FLOOD_GRID.width,FLOOD_GRID.height]),type:'vec2<f32>'},
        uPalette:{value:new Float32Array([.27,.30,.32]),type:'vec3<f32>'},
        uReach:{value:0,type:'f32'},uIntensity:{value:0,type:'f32'},uStyle:{value:0,type:'f32'},
        uWarp:{value:0,type:'f32'},uMemory:{value:0,type:'f32'},uPhase:{value:0,type:'f32'}
      }
    }});
    this.#uniforms=this.#shader.resources.binder.uniforms;
    this.#field=new Mesh({geometry:this.#geometry,shader:this.#shader,texture:Texture.WHITE});
    this.view=new Sprite(this.#output);this.view.visible=false;
  }
  #paint(frames,target,clear,opacity=1,origin=null,weight=0){
    const keep=new Set();let index=0;
    const originById=origin&&new Map(origin.map(f=>[f.id,f]));
    for(const frame of frames){
      const asset=this.#getAsset(frame.clip.assetId);if(!asset)continue;
      keep.add(frame.id);
      let item=this.#items.get(frame.id);
      if(item&&item.asset!==asset){item.mesh.destroy();item.geometry.destroy();this.#items.delete(frame.id);item=null;}
      if(!item){item=captureItem(asset);this.#items.set(frame.id,item);this.#capture.addChild(item.mesh);}
      const pos=item.geometry.positions,previous=originById?.get(frame.id);
      for(let i=0;i<pos.length;i+=2){
        const p={x:item.base[i],y:item.base[i+1]},a=frame.map(p),b=previous?.map(p);
        pos[i]=b?a.x+(b.x-a.x)*weight:a.x;pos[i+1]=b?a.y+(b.y-a.y)*weight:a.y;
      }
      item.geometry.getBuffer('aPosition').update();
      item.mesh.alpha=opacity;item.mesh.visible=true;this.#capture.setChildIndex(item.mesh,index++);
    }
    for(const [id,item] of this.#items)if(!keep.has(id))item.mesh.visible=false;
    this.#renderer.render({container:this.#capture,target,clear,clearColor:[0,0,0,0]});
  }
  #propagate(){
    const render=target=>this.#renderer.render({container:this.#floodMesh,target,clear:true,clearColor:[0,0,0,0]});
    this.#floodShader.resources.uInput=this.#solid.source;
    this.#floodUniforms.uSeed=1;render(this.#floodTargets[0]);
    this.#floodUniforms.uSeed=0;
    let i=0;
    for(const step of FLOOD_STEPS){
      this.#floodShader.resources.uInput=this.#floodTargets[i].source;
      this.#floodUniforms.uStep=step;i=1-i;render(this.#floodTargets[i]);
    }
    this.#shader.resources.uDonor=this.#floodTargets[i].source;
  }
  render(settings,frames,phase,durationMs,pastFrames,animated,origin){
    const p=binderParameters(settings);
    this.view.visible=p.enabled&&frames.length>0;
    const ids=new Set(frames.map(f=>f.id));
    for(const [id,item] of this.#items)if(!ids.has(id)){item.mesh.destroy();item.geometry.destroy();this.#items.delete(id);}
    if(!this.view.visible)return;
    this.#paint(frames,this.#solid,true);
    this.#propagate();
    const reference=frames.map(f=>this.#getAsset(f.clip.assetId)).find(Boolean);
    if(reference){
      this.#shader.resources.uFallback=reference.texture.source;
      this.#uniforms.uPalette.set(paletteFor(reference));
    }
    if(animated||origin){
      const samples=binderHistory(phase,durationMs,p.memory);
      samples.forEach((s,i)=>this.#paint(pastFrames(s.phase),this.#past,i===0,s.opacity,origin,s.originWeight));
    }else{
      // Explicitly clear any earlier wake when composing a static scene.
      this.#paint([],this.#past,true);
    }
    Object.assign(this.#uniforms,{uReach:p.reach,uIntensity:p.intensity,uStyle:p.style,uWarp:p.warp,uMemory:p.memory,uPhase:wrap(phase)});
    this.#renderer.render({container:this.#field,target:this.#output,clear:true,clearColor:[0,0,0,0]});
  }
}
