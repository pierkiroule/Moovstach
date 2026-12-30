import {Mesh,MeshGeometry,Shader,Texture} from 'pixi.js';

const vertex=`
in vec2 aPosition; in vec2 aUV;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
out vec2 vUV;
void main(){
  vUV=aUV;
  gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(aPosition,1.0)).xy,0.0,1.0);
}`;
const fragment=`
in vec2 vUV;
uniform sampler2D uDonor; uniform sampler2D uMask;
uniform vec2 uMotion; uniform float uIntensity; uniform float uMode; uniform float uReveal;
out vec4 finalColor;
void main(){
  float alpha=texture(uMask,vUV).a*uReveal;
  vec2 dir=uMotion*uIntensity;
  vec2 p=vUV;
  if(uMode>1.5 && uMode<2.5) p+=vec2(sin(vUV.y*12.0),cos(vUV.x*12.0))*length(dir)*0.13;
  if(uMode>2.5) p.y+=sin(floor(vUV.x*48.0)*2.1)*length(dir)*0.025;
  float stretch=uMode<0.5?0.0:(uMode<1.5?0.55:0.9);
  p-=dir*stretch*0.65;
  vec3 color=texture(uDonor,clamp(p,0.0,1.0)).rgb*0.4;
  color+=texture(uDonor,clamp(p-dir*stretch*0.22,0.0,1.0)).rgb*0.24;
  color+=texture(uDonor,clamp(p+dir*stretch*0.22,0.0,1.0)).rgb*0.24;
  color+=texture(uDonor,clamp(p-dir*stretch*0.52,0.0,1.0)).rgb*0.12;
  // Diffuse across the flow as well as along it. Preserve the stationary
  // donor at the border, so the warp does not introduce a hard moving seam.
  vec2 side=vec2(-dir.y,dir.x)*stretch*0.13;
  vec3 soft=(texture(uDonor,clamp(p+side,0.0,1.0)).rgb+texture(uDonor,clamp(p-side,0.0,1.0)).rgb)*0.5;
  color=mix(color,soft,0.27);
  float edge=min(min(texture(uMask,vUV+vec2(.045,0.0)).a,texture(uMask,vUV-vec2(.045,0.0)).a),
    min(texture(uMask,vUV+vec2(0.0,.045)).a,texture(uMask,vUV-vec2(0.0,.045)).a));
  color=mix(texture(uDonor,vUV).rgb,color,smoothstep(0.0,1.0,edge));
  finalColor=vec4(color*alpha,alpha);
}`;

export function createMoshPatch(asset){
  const w=asset.width,h=asset.height;
  const geometry=new MeshGeometry({positions:new Float32Array([-w/2,-h/2,w/2,-h/2,w/2,h/2,-w/2,h/2]),uvs:new Float32Array([0,0,1,0,1,1,0,1])});
  const shader=Shader.from({gl:{vertex,fragment},resources:{
    uDonor:asset.material.texture.source,uMask:asset.texture.source,
    mosh:{uMotion:{value:new Float32Array(2),type:'vec2<f32>'},uIntensity:{value:.65,type:'f32'},uMode:{value:3,type:'f32'},uReveal:{value:0,type:'f32'}}
  }});
  const mesh=new Mesh({geometry,shader,texture:Texture.WHITE});
  return {mesh,shader,geometry,uniforms:shader.resources.mosh.uniforms};
}
