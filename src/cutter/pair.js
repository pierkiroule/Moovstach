import {upscaleMask} from './pixels.js';

// Complementarity is in premultiplied photographic matter: alpha+ and alpha-
// sum exactly to the source alpha. RGB is unchanged; source is immutable.
export function splitMatter(rgba,width,height,mask,maskWidth,maskHeight){
  if(rgba.length!==width*height*4)throw new RangeError('Image invalide.');
  const full=upscaleMask(mask,maskWidth,maskHeight,width,height);
  const negative=new Uint8ClampedArray(rgba);
  let minX=width,minY=height,maxX=-1,maxY=-1,hasNegative=false;
  for(let i=0;i<full.length;i++){
    const p=i*4,a=rgba[p+3],selected=Math.round(a*full[i]/255);
    negative[p+3]=a-selected;
    if(selected){const x=i%width,y=Math.floor(i/width);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
    if(a-selected)hasNegative=true;
  }
  if(maxX<0)throw new Error('Aucune matière sélectionnée.');
  if(!hasNegative)throw new Error('La découpe doit laisser une matière complémentaire.');
  const w=maxX-minX+1,h=maxY-minY+1,positive=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const p=((minY+y)*width+minX+x)*4,d=(y*w+x)*4;
    positive[d]=rgba[p];positive[d+1]=rgba[p+1];positive[d+2]=rgba[p+2];positive[d+3]=rgba[p+3]-negative[p+3];
  }
  return {positive,negative,x:minX,y:minY,width:w,height:h};
}

export function pairedPlacement(asset,crop){
  const sx=asset.width/asset.source.width,sy=asset.height/asset.source.height;
  return {width:crop.width*sx,height:crop.height*sy,
    x:(crop.x+crop.width/2)*sx-asset.width/2,y:(crop.y+crop.height/2)*sy-asset.height/2};
}
