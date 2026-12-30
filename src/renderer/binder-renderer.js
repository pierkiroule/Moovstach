import {Container,Matrix,Mesh,MeshGeometry,RenderTexture,Shader,Sprite,Texture} from 'pixi.js';
import {meshGrid} from '../mosh/deform.js';
import {binderParameters,binderHistory,binderPyramidScales} from '../mosh/binder.js';
import {SCENE} from './geometry.js';
import {wrap,actorPhase} from '../core/index.js';
import {createPhotoMesh,photoSoftness,photoMask,photoFlow,destroyPhotoMesh} from './photo-mesh.js';

const vertex=`
in vec2 aPosition; in vec2 aUV;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
out vec2 vUV;
void main(){
  vUV=aUV;
  gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(aPosition,1.)).xy,0.,1.);
}`;

// Premultiplied RGB and alpha are averaged together: empty pixels do not
// contaminate the colour. Each level has roughly a quarter of the area.
const downFragment=`
in vec2 vUV;
uniform sampler2D uInput;
uniform vec2 uPixel;
out vec4 finalColor;
void main(){
  vec2 d=uPixel*.5;
  finalColor=(texture(uInput,vUV+vec2(d.x,d.y))+texture(uInput,vUV+vec2(-d.x,d.y))+
    texture(uInput,vUV+vec2(d.x,-d.y))+texture(uInput,vUV-d))*.25;
}`;

// No nearest-donor seams, no ray loops. The coarse colour reaches the frame
// edges; progressively finer, softly normalised colour retains local matter.
const fragment=`
in vec2 vUV;
uniform sampler2D uSolid;uniform sampler2D uPast;uniform sampler2D uFallback;
uniform sampler2D uNear;uniform sampler2D uSoft;uniform sampler2D uBloom;uniform sampler2D uWide;uniform sampler2D uGlobal;
uniform vec2 uSize;uniform vec3 uPalette;
uniform float uIntensity;uniform float uStyle;uniform float uWarp;uniform float uMemory;uniform float uPhase;uniform vec3 uTint;uniform float uSeam;uniform float uLift;uniform float uWarm;
out vec4 finalColor;
const float TAU=6.28318530718;
float grain(vec2 p){return fract(sin(dot(mod(p,127.),vec2(12.9898,78.233)))*43758.5453);}
vec2 mirrorUV(vec2 p){return 1.-abs(mod(p,2.)-1.);}
vec3 pigment(vec4 c){return c.rgb/max(c.a,.001);}
vec3 absorb(vec3 base,vec4 c,float limit,float strength){
  return mix(base,pigment(c),smoothstep(.002,limit,c.a)*strength);
}
void main(){
  vec2 p=vUV*uSize;
  float t=uPhase*TAU;
  float swell=sin(p.y*.025+sin(p.x*.022+t)*1.8)+.6*sin(p.x*.023-p.y*.016-t);
  float fibre=sin(p.y*.09+p.x*.018+swell*2.4);
  float block=grain(floor(p/vec2(17.,8.)))-.5;
  vec2 flow=vec2(swell*38.+(uStyle<.5?block*5.:0.),sin(p.x*.035+t)*23.+fibre*6.)*uWarp*uIntensity;
  vec2 q=clamp(vUV+flow/uSize,vec2(0.),vec2(1.));
  vec4 raw=texture(uFallback,mirrorUV(vUV*vec2(1.3,1.08)+flow/uSize*.65));
  vec3 photo=mix(uPalette,pigment(raw),raw.a);
  vec4 global=texture(uGlobal,q);
  vec3 color=absorb(photo,global,.008,.98);
  color=absorb(color,texture(uWide,q),.14,.90);
  color=absorb(color,texture(uBloom,q),.24,.82);
  color=absorb(color,texture(uSoft,q),.34,.72);
  color=absorb(color,texture(uNear,q),.42,uStyle>1.5?.24:.48);
  // Particulate seams: at a fragment edge, the capture is re-sampled with a
  // procedural grain. Neighbouring matters interleave their own pigment, so
  // the junction reads as dust and filaments rather than a drawn outline.
  vec2 sp=1./uSize;
  vec4 left=texture(uSolid,clamp(q-vec2(sp.x,0.),vec2(0.),vec2(1.)));
  vec4 right=texture(uSolid,clamp(q+vec2(sp.x,0.),vec2(0.),vec2(1.)));
  vec4 up=texture(uSolid,clamp(q-vec2(0.,sp.y),vec2(0.),vec2(1.)));
  vec4 down=texture(uSolid,clamp(q+vec2(0.,sp.y),vec2(0.),vec2(1.)));
  float edge=max(abs(left.a-right.a),abs(up.a-down.a));
  float seam=smoothstep(.04,.45,edge)*uSeam;
  vec2 jitter=vec2(grain(p*1.9)-.5,grain(p*1.9+37.)-.5)*seam*sp*7.;
  vec4 ragged=texture(uSolid,clamp(q+jitter,vec2(0.),vec2(1.)));
  color=absorb(color,ragged,.55,.34*seam);
  color+=(grain(p*3.1)-.5)*seam*.03;
  // Fine photographic fibres keep the soft field from becoming a flat gradient.
  vec4 detail=texture(uSolid,clamp(q+vec2(fibre*7.,swell*4.)/uSize,vec2(0.),vec2(1.)));
  color=absorb(color,detail,.7,uStyle>1.5?.08:.23);
  float globalCoverage=smoothstep(.001,.008,global.a);
  color=mix(color,photo,(uStyle>1.5?.08:.17)*globalCoverage);
  vec2 drift=vec2(swell*12.+block*7.,fibre*7.)*uWarp/uSize;
  vec4 trail=texture(uPast,clamp(q+drift,vec2(0.),vec2(1.)))*.65+
    texture(uPast,clamp(q-drift,vec2(0.),vec2(1.)))*.35;
  float wake=smoothstep(.01,.65,trail.a)*uMemory*uIntensity*(uStyle>1.5?.32:.83);
  color=mix(color,pigment(trail),wake);
  color=clamp(color+fibre*.012*uWarp+(grain(floor(p*.45))-.5)*.021,0.,1.);
  // Same split toning as the fragments, so the field and the matters share one
  // pictorial unit instead of drifting apart.
  float l=dot(color,vec3(.299,.587,.114));
  color+=uWarm*mix(vec3(-.040,.008,.055),vec3(.055,.016,-.045),smoothstep(.2,.8,l));
  color=color*(1.-uLift*.10)+uLift*.10*vec3(.9,.93,.98);
  finalColor=vec4(clamp(color,0.,1.)*uTint,1.);
}`;

function makeTarget(resolution=.25){
  return RenderTexture.create({width:SCENE.width,height:SCENE.height,resolution,scaleMode:'linear',antialias:false});
}
function makePyramidTarget(scale){
  return RenderTexture.create({width:Math.max(1,Math.round(SCENE.width*scale)),height:Math.max(1,Math.round(SCENE.height*scale)),resolution:1,scaleMode:'linear',antialias:false});
}
const palettes=new WeakMap();
function paletteFor(asset){
  if(palettes.has(asset))return palettes.get(asset);
  const c=document.createElement('canvas');c.width=c.height=32;
  const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(asset.source,0,0,32,32);
  const pixels=g.getImageData(0,0,32,32).data;
  let r=0,green=0,b=0,weight=0;
  for(let i=0;i<pixels.length;i+=4){
    const a=pixels[i+3]/255;r+=pixels[i]*a;green+=pixels[i+1]*a;b+=pixels[i+2]*a;weight+=a;
  }
  const value=weight?new Float32Array([r,green,b].map(n=>n/(255*weight))):new Float32Array([.27,.30,.32]);
  palettes.set(asset,value);return value;
}

export class BinderRenderer{
  #renderer;#getAsset;#capture=new Container();#items=new Map();#solid;#past;#output;#field;#shader;#geometry;#uniforms;#grade=null;
  #pyramid;#downShader;#downMesh;#downUniforms;#pastDirty=true;
  constructor(renderer,getAsset){
    this.#renderer=renderer;this.#getAsset=getAsset;
    this.#solid=makeTarget();this.#past=makeTarget();this.#output=makeTarget();
    const grid=meshGrid(SCENE.width,SCENE.height,1);
    for(let i=0;i<grid.positions.length;i+=2){grid.positions[i]+=SCENE.width/2;grid.positions[i+1]+=SCENE.height/2;}
    this.#geometry=new MeshGeometry(grid);
    this.#pyramid=binderPyramidScales(SCENE.width,SCENE.height).map(makePyramidTarget);
    this.#downShader=Shader.from({gl:{vertex,fragment:downFragment},resources:{
      uInput:this.#solid.source,down:{uPixel:{value:new Float32Array(2),type:'vec2<f32>'}}
    }});
    this.#downUniforms=this.#downShader.resources.down.uniforms;
    this.#downMesh=new Mesh({geometry:this.#geometry,shader:this.#downShader,texture:Texture.WHITE});
    const level=i=>this.#pyramid[Math.min(i,this.#pyramid.length-1)].source;
    this.#shader=Shader.from({gl:{vertex,fragment},resources:{
      uSolid:this.#solid.source,uPast:this.#past.source,uFallback:Texture.WHITE.source,
      uNear:level(0),uSoft:level(1),uBloom:level(2),uWide:level(3),uGlobal:this.#pyramid.at(-1).source,
      binder:{
        uSize:{value:new Float32Array([SCENE.width,SCENE.height]),type:'vec2<f32>'},
        uPalette:{value:new Float32Array([.27,.30,.32]),type:'vec3<f32>'},
        uIntensity:{value:0,type:'f32'},uStyle:{value:0,type:'f32'},
        uWarp:{value:0,type:'f32'},uMemory:{value:0,type:'f32'},uPhase:{value:0,type:'f32'},
        uTint:{value:new Float32Array([1,1,1]),type:'vec3<f32>'},
        uSeam:{value:.85,type:'f32'},
        uLift:{value:0,type:'f32'},uWarm:{value:0,type:'f32'}
      }
    }});
    this.#uniforms=this.#shader.resources.binder.uniforms;
    this.#field=new Mesh({geometry:this.#geometry,shader:this.#shader,texture:Texture.WHITE});
    this.view=new Sprite(this.#output);this.view.visible=false;
  }
  #paint(frames,target,clear,opacity=1,origin=null,weight=0,phase=0){
    const keep=new Set();let index=0;
    const originById=origin&&new Map(origin.map(f=>[f.id,f]));
    for(const frame of frames){
      const asset=this.#getAsset(frame.clip.assetId);if(!asset)continue;
      keep.add(frame.id);
      let item=this.#items.get(frame.id);
      if(item&&item.asset!==asset){destroyPhotoMesh(item);this.#items.delete(frame.id);item=null;}
      if(!item){item=createPhotoMesh(asset);this.#items.set(frame.id,item);this.#capture.addChild(item.mesh);}
      photoSoftness(item,1,this.#grade);
      photoMask(item,frame.clip);photoFlow(item,frame.clip,actorPhase(frame.clip,phase));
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
    let source=this.#solid.source;
    for(const target of this.#pyramid){
      this.#downShader.resources.uInput=source;
      this.#downUniforms.uPixel[0]=1/source.pixelWidth;this.#downUniforms.uPixel[1]=1/source.pixelHeight;
      this.#renderer.render({container:this.#downMesh,target,transform:new Matrix().scale(target.width/SCENE.width,target.height/SCENE.height),clear:true,clearColor:[0,0,0,0]});
      source=target.source;
    }
  }
  render(settings,frames,phase,durationMs,pastFrames,animated,origin,grade=null){
    this.#grade=grade;
    const p=binderParameters(settings);
    this.view.visible=p.enabled&&frames.length>0;
    const ids=new Set(frames.map(f=>f.id));
    for(const [id,item] of this.#items)if(!ids.has(id)){destroyPhotoMesh(item);this.#items.delete(id);}
    if(!this.view.visible)return;
    this.#paint(frames,this.#solid,true,1,null,0,phase);
    this.#propagate();
    const reference=frames.find(f=>this.#getAsset(f.clip.assetId));
    if(reference){
      const actor=reference.clip,asset=this.#getAsset(actor.assetId);
      const cropped=actor.mask||actor.holes||actor.erase;
      // A masked fragment must never reintroduce the uncut source through
      // the binder fallback. Use the already masked composition capture.
      this.#shader.resources.uFallback=cropped?this.#solid.source:asset.texture.source;
      this.#uniforms.uPalette.set(cropped?[.27,.30,.32]:paletteFor(asset));
    }
    if(animated||origin){
      const samples=binderHistory(phase,durationMs,p.memory);
      samples.forEach((s,i)=>this.#paint(pastFrames(s.phase),this.#past,i===0,s.opacity,origin,s.originWeight,s.phase));
      this.#pastDirty=true;
    }else if(this.#pastDirty){
      this.#paint([],this.#past,true);this.#pastDirty=false;
    }
    Object.assign(this.#uniforms,{uIntensity:p.intensity,uStyle:p.style,uWarp:p.warp,uMemory:p.memory,uPhase:wrap(phase)});
    if(grade){
      this.#uniforms.uTint[0]=grade.tint[0];this.#uniforms.uTint[1]=grade.tint[1];this.#uniforms.uTint[2]=grade.tint[2];
      this.#uniforms.uLift=grade.lift??0;this.#uniforms.uWarm=grade.warm??0;
    }
    this.#renderer.render({container:this.#field,target:this.#output,clear:true,clearColor:[0,0,0,0]});
  }
}
