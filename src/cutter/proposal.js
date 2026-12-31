import {MAX_MASK} from '../core/actor.js';
import {selectionPolygon} from '../mosh/material.js';
import {paintStroke,selectMask} from './segmentation.js';
import {upscaleMask} from './pixels.js';

export function proposalSize(asset){
  const k=Math.min(1,MAX_MASK/Math.max(asset.source.width,asset.source.height));
  return {width:Math.max(1,Math.round(asset.source.width*k)),height:Math.max(1,Math.round(asset.source.height*k))};
}
// A single full-resolution selection grid. Detection engines can return a
// smaller grid, but subsequent manual edits never lower its resolution.
export function emptyProposal(asset){
  const {width,height}=proposalSize(asset);
  return {width,height,mask:new Uint8Array(width*height)};
}
export const hasSelection=proposal=>!!proposal?.mask.some(value=>value>0);
export function combineProposals(asset,base,operand,operation='add'){
  if(operation!=='add'&&operation!=='subtract')throw new Error('Unknown selection operation');
  const result=emptyProposal(asset),{width,height,mask}=result;
  const aligned=p=>!p?null:p.width===width&&p.height===height?p.mask:upscaleMask(p.mask,p.width,p.height,width,height);
  const a=aligned(base),b=aligned(operand);
  for(let i=0;i<mask.length;i++){
    const x=a?.[i]??0,y=b?.[i]??0;
    mask[i]=operation==='add'?Math.max(x,y):Math.min(x,255-y);
  }
  return result;
}
export function normalizedPoints(asset,points){
  return points.map(p=>({x:Math.max(0,Math.min(1,p.x/asset.width+.5)),y:Math.max(0,Math.min(1,p.y/asset.height+.5))}));
}
export function lassoProposal(asset,points){
  const {width,height}=proposalSize(asset),c=document.createElement('canvas');c.width=width;c.height=height;
  const ctx=c.getContext('2d',{willReadFrequently:true}),poly=normalizedPoints(asset,selectionPolygon(points,Math.min(asset.width,asset.height)*.14));
  ctx.beginPath();poly.forEach((p,i)=>i?ctx.lineTo(p.x*width,p.y*height):ctx.moveTo(p.x*width,p.y*height));ctx.closePath();ctx.fill();
  const rgba=ctx.getImageData(0,0,width,height).data,mask=new Uint8Array(width*height);
  for(let i=0;i<mask.length;i++)mask[i]=rgba[i*4+3];
  return {width,height,mask};
}
export function magneticProposal(asset,seg,points){
  const brush=new Uint8Array(seg.width*seg.height);
  paintStroke(brush,seg.width,seg.height,normalizedPoints(asset,points).map(p=>({x:p.x*(seg.width-1),y:p.y*(seg.height-1)})),Math.max(2,Math.min(seg.width,seg.height)*.027));
  return {width:seg.width,height:seg.height,mask:selectMask(seg,brush,45)};
}
export function correctProposal(proposal,asset,points,add,radius=.025){
  const {width,height,mask}=proposal;
  const r=Math.max(1.5,Math.min(width,height)*radius);
  const pts=normalizedPoints(asset,points).map(p=>({x:p.x*(width-1),y:p.y*(height-1)}));
  // Soft single-pixel coverage, independent of how often the pointer revisits
  // a boundary. Add/subtract use the same max/min algebra as other tools.
  const dab=(cx,cy)=>{
    const x0=Math.max(0,Math.floor(cx-r-.5)),x1=Math.min(width-1,Math.ceil(cx+r+.5));
    const y0=Math.max(0,Math.floor(cy-r-.5)),y1=Math.min(height-1,Math.ceil(cy+r+.5));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const v=Math.round(255*Math.max(0,Math.min(1,r+.5-Math.hypot(x-cx,y-cy))));
      const i=y*width+x;mask[i]=add?Math.max(mask[i],v):Math.min(mask[i],255-v);
    }
  };
  if(pts.length)dab(pts[0].x,pts[0].y);
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/Math.max(1,r*.45)));
    for(let j=1;j<=n;j++)dab(a.x+(b.x-a.x)*j/n,a.y+(b.y-a.y)*j/n);
  }
  return proposal;
}
