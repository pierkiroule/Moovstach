import {localMatrix,transformPoint} from '../core/index.js';
import {deformPoint} from './deform.js';

// Three kinds of matter share one shader: an imported photograph, a cut
// positive, a cut negative, or an in-place material with a donor field.
export function matterKind(asset){
  if(asset?.material)return 'material';
  const kind=asset?.matter?.kind;
  return kind==='positive'||kind==='negative'?kind:'photo';
}
export const isCutMatter=asset=>matterKind(asset)!=='photo';
// The halo borrows surrounding photograph, so it never samples the removed
// object back into the scene: negatives and full photos stay untouched.
export const wearsHalo=asset=>{const kind=matterKind(asset);return kind==='material'||kind==='positive';};

// Nearest available photographic matter, calculated once on a small preview.
// All seeds are outside the selection and opaque; no invented image content.
export function donorField(rgba, mask, width, height){
  const n=width*height, field=new Int32Array(n).fill(-1), queue=new Int32Array(n);
  let head=0,tail=0;
  for(let i=0;i<n;i++)if(mask[i]<128&&rgba[i*4+3]>16){field[i]=i;queue[tail++]=i;}
  if(!tail)return null;
  const visit=(i,from)=>{if(field[i]===-1){field[i]=field[from];queue[tail++]=i;}};
  while(head<tail){
    const i=queue[head++],x=i%width;
    if(x>0)visit(i-1,i);if(x<width-1)visit(i+1,i);
    if(i>=width)visit(i-width,i);if(i<n-width)visit(i+width,i);
  }
  return field;
}

export function motionFromRest(frame,rest,width,height){
  const base=localMatrix(rest,{x:0,y:0}), current=frame.local;
  const sample=(x,y)=>{
    const a=transformPoint(base,{x,y}),b=transformPoint(current,deformPoint(frame.field,{x,y},width,height));
    return [(b.x-a.x)/Math.max(1,width),(b.y-a.y)/Math.max(1,height)];
  };
  const center=sample(0,0), probes=[center,...[[-1,-1],[1,-1],[1,1],[-1,1],[-1,0],[1,0],[0,-1],[0,1]].map(([x,y])=>sample(x*width/2,y*height/2))];
  const strongest=probes.reduce((a,b)=>Math.hypot(...b)>Math.hypot(...a)?b:a);
  const magnitude=Math.hypot(...strongest);
  const direction=Math.hypot(...center)>magnitude*.2?center:strongest;
  return {x:Math.max(-1,Math.min(1,direction[0])),y:Math.max(-1,Math.min(1,direction[1])),magnitude};
}

function canvas(w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
function paintMask(ctx,points){
  ctx.fillStyle='#fff';ctx.beginPath();
  points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
  ctx.closePath();ctx.fill();
}

// A tap is a small rounded selection; a drag is a closed free lasso.
export function selectionPolygon(points,radius){
  if(points.length>=3&&points.some(p=>Math.hypot(p.x-points[0].x,p.y-points[0].y)>radius*.45))return points;
  const p=points[0];
  return Array.from({length:40},(_,i)=>({x:p.x+radius*Math.cos(i*Math.PI/20),y:p.y+radius*Math.sin(i*Math.PI/20)}));
}

export function makeMaterial(asset,localPoints){
  const sw=asset.source.width,sh=asset.source.height;
  const points=localPoints.map(p=>({x:(p.x/asset.width+.5)*sw,y:(p.y/asset.height+.5)*sh}));
  const bx=Math.min(...points.map(p=>p.x)),by=Math.min(...points.map(p=>p.y)),ex=Math.max(...points.map(p=>p.x)),ey=Math.max(...points.map(p=>p.y));
  const feather=Math.max(1,Math.min(9,Math.min(ex-bx,ey-by)*.025)),pad=Math.ceil(feather*3);
  const minX=Math.max(0,Math.floor(bx)-pad),minY=Math.max(0,Math.floor(by)-pad);
  const maxX=Math.min(sw,Math.ceil(ex)+pad),maxY=Math.min(sh,Math.ceil(ey)+pad);
  const w=maxX-minX,h=maxY-minY;if(w<2||h<2)throw new Error('Zone trop petite.');
  const fragment=canvas(w,h),fc=fragment.getContext('2d',{willReadFrequently:true});
  fc.save();fc.translate(-minX,-minY);fc.drawImage(asset.source,0,0);
  fc.globalCompositeOperation='destination-in';
  const hardMask=canvas(w,h),mc=hardMask.getContext('2d');paintMask(mc,points.map(p=>({x:p.x-minX,y:p.y-minY})));
  const mask=canvas(w,h),soft=mask.getContext('2d');soft.filter='blur('+feather+'px)';soft.drawImage(hardMask,0,0);
  fc.drawImage(mask,minX,minY);fc.restore();
  const frag=fc.getImageData(0,0,w,h);
  if(!frag.data.some((v,i)=>i%4===3&&v>16))throw new Error('Aucune matière visible dans la zone.');
  const scale=Math.min(1,480/Math.max(sw,sh)),aw=Math.max(1,Math.round(sw*scale)),ah=Math.max(1,Math.round(sh*scale));
  const preview=canvas(aw,ah),pc=preview.getContext('2d',{willReadFrequently:true});pc.drawImage(asset.source,0,0,aw,ah);
  const rgba=pc.getImageData(0,0,aw,ah).data;
  pc.clearRect(0,0,aw,ah);paintMask(pc,points.map(p=>({x:p.x*aw/sw,y:p.y*ah/sh})));
  const alpha=pc.getImageData(0,0,aw,ah).data,smallMask=new Uint8Array(aw*ah);
  for(let i=0;i<smallMask.length;i++)smallMask[i]=alpha[i*4+3];
  const field=donorField(rgba,smallMask,aw,ah);
  if(!field)throw new Error('Sélectionnez une zone plus petite, ou animez la photo entière.');
  const dw=Math.max(2,Math.round(w*aw/sw)),dh=Math.max(2,Math.round(h*ah/sh));
  const donor=canvas(dw,dh),dc=donor.getContext('2d'),image=dc.createImageData(dw,dh);
  for(let y=0;y<dh;y++)for(let x=0;x<dw;x++){
    const sx=Math.min(aw-1,Math.floor((minX+(x+.5)*w/dw)*aw/sw)),sy=Math.min(ah-1,Math.floor((minY+(y+.5)*h/dh)*ah/sh));
    let i=field[sy*aw+sx];
    // Move slightly beyond the edge to avoid dragging the cut contour itself.
    const dx=i%aw-sx,dy=Math.floor(i/aw)-sy,len=Math.hypot(dx,dy);
    if(len){
      const nx=Math.max(0,Math.min(aw-1,Math.round(i%aw+dx/len*2))),ny=Math.max(0,Math.min(ah-1,Math.round(Math.floor(i/aw)+dy/len*2))),j=ny*aw+nx;
      if(smallMask[j]<128&&rgba[j*4+3]>16)i=j;
    }
    const p=(y*dw+x)*4;
    image.data.set([rgba[i*4],rgba[i*4+1],rgba[i*4+2],255],p);
  }
  dc.putImageData(image,0,0);
  const width=w/sw*asset.width,height=h/sh*asset.height;
  const rest={x:(minX+w/2)/sw*asset.width-asset.width/2,y:(minY+h/2)/sh*asset.height-asset.height/2,rotation:0,scaleX:1,scaleY:1};
  return {rgba:frag.data,pixelWidth:w,pixelHeight:h,width,height,rest,donor,outline:localPoints.map(p=>({x:p.x-rest.x,y:p.y-rest.y}))};
}
