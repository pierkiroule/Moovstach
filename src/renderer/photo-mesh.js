import {Mesh,MeshGeometry,Shader,Texture} from 'pixi.js';
import {meshGrid} from '../mosh/deform.js';
import {featherMask} from '../mosh/feather.js';

const vertex=`
in vec2 aPosition; in vec2 aUV;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
out vec2 vUV;
void main(){
  vUV=aUV;
  gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(aPosition,1.)).xy,0.,1.);
}`;
const fragment=`
in vec2 vUV;
uniform sampler2D uImage;uniform sampler2D uFeather;
uniform float uSoftness;uniform vec4 uColor;
out vec4 finalColor;
void main(){
  vec4 c=texture(uImage,vUV);
  float mask=uSoftness>0.?mix(1.,texture(uFeather,vUV).a,uSoftness):1.;
  finalColor=c*mask*uColor;
}`;

function prepareFeather(asset){
  if(asset.feather)return asset.feather;
  const scale=Math.min(1,192/Math.max(asset.source.width,asset.source.height));
  const w=Math.max(1,Math.round(asset.source.width*scale)),h=Math.max(1,Math.round(asset.source.height*scale));
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(asset.source,0,0,w,h);
  const rgba=g.getImageData(0,0,w,h),alpha=new Uint8Array(w*h);
  for(let i=0;i<alpha.length;i++)alpha[i]=rgba.data[i*4+3];
  const cut=asset.material||asset.matter?.kind==='positive';
  const mask=featherMask(alpha,w,h,cut?{outer:.04,inner:.025}:undefined);
  for(let i=0;i<mask.length;i++){
    rgba.data[i*4]=rgba.data[i*4+1]=rgba.data[i*4+2]=255;rgba.data[i*4+3]=mask[i];
  }
  g.putImageData(rgba,0,0);
  asset.feather=Texture.from(c);return asset.feather;
}

export function createPhotoMesh(asset){
  const grid=meshGrid(asset.width,asset.height),geometry=new MeshGeometry(grid);
  const shader=Shader.from({gl:{vertex,fragment},resources:{
    uImage:asset.texture.source,uFeather:Texture.WHITE.source,
    edge:{uSoftness:{value:0,type:'f32'}}
  }});
  const mesh=new Mesh({geometry,shader,texture:Texture.WHITE});
  return {mesh,shader,geometry,base:grid.positions.slice(),asset};
}
export function photoSoftness(item,amount){
  if(amount>0)item.shader.resources.uFeather=prepareFeather(item.asset).source;
  item.shader.resources.edge.uniforms.uSoftness=amount;
}
export function destroyPhotoMesh(item){
  item.mesh.destroy();item.geometry.destroy();item.shader.destroy();
}
