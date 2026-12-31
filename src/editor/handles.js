import {effectiveMask,maskBytes} from '../core/index.js';

// Cache only the normalized mask bounds, not moving scene coordinates.
const cache=new WeakMap();
function localBounds(frame,asset){
  const clip=frame.clip,signature=[clip.mask,clip.mask?.version,clip.holes,clip.holes?.version,clip.erase,clip.erase?.version];
  let b=cache.get(clip);
  const unchanged=b&&signature.every((v,i)=>v===b.signature[i]);
  if(unchanged&&!b.mask)return {x0:-asset.width/2,y0:-asset.height/2,x1:asset.width/2,y1:asset.height/2};
  if(!unchanged){
    const mask=effectiveMask(clip);
    if(!mask){cache.set(clip,{signature,mask:null});return {x0:-asset.width/2,y0:-asset.height/2,x1:asset.width/2,y1:asset.height/2};}

    let x0=mask.w,y0=mask.h,x1=0,y1=0;const bytes=maskBytes(mask);
    for(let y=0;y<mask.h;y++)for(let x=0;x<mask.w;x++)if(bytes[y*mask.w+x]){x0=Math.min(x,x0);x1=Math.max(x+1,x1);y0=Math.min(y,y0);y1=Math.max(y+1,y1);}
    b={x0,y0,x1,y1,signature,mask};cache.set(clip,b);
  }
  if(b.x0>=b.x1||b.y0>=b.y1)return null;
  const mask=b.mask;
  return {x0:(b.x0/mask.w-.5)*asset.width,x1:(b.x1/mask.w-.5)*asset.width,y0:(b.y0/mask.h-.5)*asset.height,y1:(b.y1/mask.h-.5)*asset.height};
}
export function handleLayout(frames,selected,getAsset,view,width,height){
  const included=new Set();let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
  for(const frame of frames){
    if(frame.id!==selected&&!included.has(frame.parentId))continue;
    included.add(frame.id);
    const asset=getAsset(frame.clip.assetId);if(!asset)continue;
    const rect=localBounds(frame,asset);if(!rect)continue;
    for(const x of [rect.x0,rect.x1])for(const y of [rect.y0,rect.y1]){
      const p=frame.map({x,y});const sx=p.x*view.scale+view.x,sy=p.y*view.scale+view.y;
      l=Math.min(l,sx);r=Math.max(r,sx);t=Math.min(t,sy);b=Math.max(b,sy);
    }
  }
  if(!Number.isFinite(l)||r<0||l>width||b<0||t>height)return null;
  const cx=(l+r)/2,cy=(t+b)/2;
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  // Keep the 44 px hit regions reachable even for very small or cropped clips.
  const pad=26,minGap=48;
  const x=clamp(cx,pad,width-pad),y=clamp(cy,74,Math.max(74,height-120));
  const left=clamp(Math.min(l-9,x-minGap),pad,width-pad);
  const right=clamp(Math.max(r+9,x+minGap),pad,width-pad);
  const top=clamp(Math.min(t-19,y-minGap),74,Math.max(74,height-120));
  const bottom=clamp(Math.max(b+9,y+minGap),74,Math.max(74,height-120));
  // Use three distinct corners, not a pivot or a permanently visible toolbar.
  return {bounds:{l,r,t,b},handles:[{mode:'move',x:left,y:top},{mode:'rotate',x:right,y:top},{mode:'scale',x:right,y:bottom}]};
}
export function hitHandle(layout,point){
  return layout?.handles.map(h=>({...h,d:Math.hypot(point.x-h.x,point.y-h.y)})).filter(h=>h.d<=23).sort((a,b)=>a.d-b.d)[0]?.mode??null;
}
export function handleTransform(base,start,current,mode){
  const next={...base};
  if(mode==='move'){next.x+=current.x-start.x;next.y+=current.y-start.y;return next;}
  const ax=start.x-base.x,ay=start.y-base.y,bx=current.x-base.x,by=current.y-base.y;
  const span=Math.hypot(ax,ay);if(span<.001)return next;
  if(mode==='rotate')next.rotation+=Math.atan2(by,bx)-Math.atan2(ay,ax);
  if(mode==='scale'){
    const ratio=Math.max(.08,Math.min(12,Math.hypot(bx,by)/span));
    for(const key of ['scaleX','scaleY'])next[key]=Math.sign(base[key]||1)*Math.max(.02,Math.min(20,Math.abs(base[key]*ratio)));
  }
  return next;
}
export function drawHandles(ctx,layout,dpr){
  if(!layout)return;
  ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);
  const {l,r,t,b}=layout.bounds;
  ctx.strokeStyle='#424bd1';ctx.lineWidth=1.5;ctx.setLineDash([5,4]);ctx.strokeRect(l,t,r-l,b-t);ctx.setLineDash([]);
  for(const {mode,x,y} of layout.handles){
    ctx.beginPath();ctx.arc(x,y,17,0,Math.PI*2);ctx.fillStyle='#fffdf7';ctx.fill();ctx.strokeStyle='#424bd1';ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle='#343bb8';ctx.font='bold 17px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText({move:'✥',rotate:'↻',scale:'⤡'}[mode],x,y);
  }ctx.restore();
}
