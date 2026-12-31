import {symbolOf} from '../core/materials.js';
import {proposalSize} from './proposal.js';
import {assetMaskSize,maskFromBytes,resampleMask} from '../core/actor.js';
export function symbolSVG(id){
  const symbol=symbolOf(id);if(!symbol)throw new Error('Forme inconnue.');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#292e2a" fill-rule="evenodd" d="'+symbol.path+'"/></svg>';
}
export function symbolCanvas(id){
  const symbol=symbolOf(id);if(!symbol)throw new Error('Forme inconnue.');
  const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d');
  g.scale(5.12,5.12);g.fillStyle='#292e2a';g.fill(new Path2D(symbol.path),'evenodd');return c;
}
let shapeScratch=null;
export function shapeProposal(asset,{id,x=.5,y=.5,size=.6,angle=0}){
  const symbol=symbolOf(id);if(!symbol)throw new Error('Forme inconnue.');
  const {width,height}=proposalSize(asset);
  const c=shapeScratch??=document.createElement('canvas');if(c.width!==width)c.width=width;if(c.height!==height)c.height=height;
  const g=c.getContext('2d',{willReadFrequently:true});g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,width,height);const side=Math.min(width,height)*size;
  g.translate(x*width,y*height);g.rotate(angle);g.scale(side/100,side/100);g.translate(-50,-50);
  g.fill(new Path2D(symbol.path),'evenodd');
  const rgba=g.getImageData(0,0,width,height).data,mask=new Uint8Array(width*height);
  for(let i=0;i<mask.length;i++)mask[i]=rgba[4*i+3];
  return {width,height,mask};
}
export function actorMask(asset,proposal){
  const {w,h}=assetMaskSize(asset);
  if(proposal.width<=w&&proposal.height<=h)return resampleMask(maskFromBytes(proposal.width,proposal.height,proposal.mask),w,h);
  const out=new Uint8Array(w*h);
  // Average coverage in downsampled cells; source alpha remains a separate texture.
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let sum=0,count=0;
    for(let sy=Math.floor(y*proposal.height/h);sy<Math.max(Math.floor(y*proposal.height/h)+1,Math.ceil((y+1)*proposal.height/h));sy++)
      for(let sx=Math.floor(x*proposal.width/w);sx<Math.max(Math.floor(x*proposal.width/w)+1,Math.ceil((x+1)*proposal.width/w));sx++){sum+=proposal.mask[Math.min(proposal.height-1,sy)*proposal.width+Math.min(proposal.width-1,sx)];count++;}
    out[y*w+x]=Math.round(sum/count);
  }
  return maskFromBytes(w,h,out);
}
