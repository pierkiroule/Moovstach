import {selectionPolygon} from '../mosh/material.js';
import {paintStroke,selectMask} from './segmentation.js';

export function proposalSize(asset){
  const k=Math.min(1,512/Math.max(asset.source.width,asset.source.height));
  return {width:Math.max(1,Math.round(asset.source.width*k)),height:Math.max(1,Math.round(asset.source.height*k))};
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
export function correctProposal(proposal,asset,points,add){
  const {width,height,mask}=proposal,brush=new Uint8Array(mask.length);
  paintStroke(brush,width,height,normalizedPoints(asset,points).map(p=>({x:p.x*(width-1),y:p.y*(height-1)})),Math.max(2,Math.min(width,height)*.025));
  for(let i=0;i<mask.length;i++)if(brush[i])mask[i]=add?255:0;
  return proposal;
}
