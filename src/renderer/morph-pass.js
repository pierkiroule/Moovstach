import {Mesh,MeshGeometry,RenderTexture,Shader,Texture} from 'pixi.js';

// Full-screen quad. Render targets stay on the GPU; no pixel reads or uploads.
const vertex=`
in vec2 aPosition; in vec2 aUV;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
out vec2 vUV;
void main(){
  vUV=aUV;
  gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(aPosition,1.)).xy,0.,1.);
}`;

// A coherent, temporally smooth field stretches both animated worlds in
// opposite directions. Its irregular reveal follows the same flow, not
// a flash or a random per-frame dissolve. Endpoints are the exact inputs.
export const MORPH_FRAGMENT=`
in vec2 vUV;
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform float uProgress;
uniform float uFluidity;
uniform float uAspect;
out vec4 finalColor;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
}
void main(){
  if(uProgress<=0.){finalColor=texture(uFrom,vUV);return;}
  if(uProgress>=1.){finalColor=texture(uTo,vUV);return;}
  float t=smoothstep(0.,1.,uProgress);
  float envelope=4.*t*(1.-t);
  vec2 aspect=vec2(max(.05,uAspect),1.);
  vec2 p=(vUV-.5)*aspect;
  vec2 q=p*5.2+vec2(t*.48,-t*.58);
  float broad=noise(q);
  float fine=noise(q*2.35+vec2(12.1,7.3));
  vec2 flow=vec2(noise(q+vec2(4.3,1.7)),noise(q+vec2(9.2,3.8)))-.5;
  float angle=6.2831853*(broad*.8+t*.18);
  flow+=.25*vec2(cos(angle),sin(angle));
  // No stretching at the canvas boundary, and pixels move in physical
  // proportions on both portrait phones and wide desktop workspaces.
  vec2 edge=min(vUV,1.-vUV);
  float border=smoothstep(0.,.065,min(edge.x,edge.y));
  vec2 warp=flow/aspect*(.20*uFluidity)*envelope*border;
  vec2 aUV=clamp(vUV+warp*(.55+t*.45),vec2(0.),vec2(1.));
  vec2 bUV=clamp(vUV-warp*(1.-t*.45),vec2(0.),vec2(1.));
  float pigment=(broad*.77+fine*.23-.5);
  float reveal=clamp(t+pigment*1.35*uFluidity*envelope,0.,1.);
  reveal=smoothstep(0.,1.,reveal);
  finalColor=mix(texture(uFrom,aUV),texture(uTo,bUV),reveal);
}`;

// Bound both render targets to ~2 MP each (and maximum 2048 px per axis).
// With normal phone resolution this is typically the actual drawing buffer.
export function morphResolution(width,height,deviceResolution=1){
  return Math.min(deviceResolution,2048/Math.max(width,height),Math.sqrt(2_073_600/(width*height)));
}

export function createMorphPass(width,height,deviceResolution){
  const resolution=morphResolution(width,height,deviceResolution);
  const target=()=>RenderTexture.create({width,height,resolution,antialias:false});
  const from=target(),to=target();
  const geometry=new MeshGeometry({positions:new Float32Array([0,0,width,0,width,height,0,height]),
    uvs:new Float32Array([0,0,1,0,1,1,0,1]),indices:new Uint32Array([0,1,2,0,2,3])});
  const shader=Shader.from({gl:{vertex,fragment:MORPH_FRAGMENT},resources:{
    uFrom:from.source,uTo:to.source,
    morph:{uProgress:{value:0,type:'f32'},uFluidity:{value:.65,type:'f32'},uAspect:{value:width/height,type:'f32'}}
  }});
  const mesh=new Mesh({geometry,shader,texture:Texture.WHITE}),uniforms=shader.resources.morph.uniforms;
  return {from,to,mesh,width,height,resolution,
    update(progress,fluidity){uniforms.uProgress=progress;uniforms.uFluidity=fluidity;},
    destroy(){mesh.destroy();geometry.destroy();shader.destroy();from.destroy(true);to.destroy(true);}
  };
}
