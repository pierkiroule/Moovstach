import {transformPoint} from '../core/index.js';
import {toLocal} from '../renderer/geometry.js';

export const GRID=5;
const SIZE=GRID*GRID*2, clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const zeroField=()=>new Float32Array(SIZE);
export const fieldActive=field=>!!field&&field.some(v=>Math.abs(v)>.0001);

// Compact smooth displacement lattice. All coordinates and offsets are
// logical pixels, independent of resolution. Extend the edges continuously.
export function displacement(field,point,width,height){
  if(!field)return {x:0,y:0};
  const u=clamp((point.x/width+.5)*(GRID-1),0,GRID-1),v=clamp((point.y/height+.5)*(GRID-1),0,GRID-1);
  const x=Math.min(GRID-2,Math.floor(u)),y=Math.min(GRID-2,Math.floor(v));
  const ease=t=>t*t*(3-2*t),a=ease(u-x),b=ease(v-y),i=(y*GRID+x)*2,j=i+GRID*2;
  const mix=k=>(field[i+k]*(1-a)+field[i+2+k]*a)*(1-b)+(field[j+k]*(1-a)+field[j+2+k]*a)*b;
  return {x:mix(0),y:mix(1)};
}
export function deformPoint(field,point,width,height){
  if(!field)return point;
  const d=displacement(field,point,width,height);return {x:point.x+d.x,y:point.y+d.y};
}
export function undeformPoint(field,point,width,height){
  if(!field)return point;
  let p=point;
  // The field's Lipschitz constant is bounded below 1; fixed-point inverse
  // is a contraction, even at the edge of the material.
  for(let i=0;i<24;i++){
    const d=displacement(field,p,width,height),q={x:point.x-d.x,y:point.y-d.y};
    if(Math.hypot(q.x-p.x,q.y-p.y)<.0001)return q;p=q;
  }
  return p;
}
export function fieldSlope(field,w,h){
  let x=0,y=0;
  for(let j=0;j<GRID;j++)for(let i=0;i<GRID;i++){
    const k=(j*GRID+i)*2;
    if(i<GRID-1)x=Math.max(x,Math.hypot(field[k+2]-field[k],field[k+3]-field[k+1])*(GRID-1)/w);
    if(j<GRID-1)y=Math.max(y,Math.hypot(field[k+GRID*2]-field[k],field[k+GRID*2+1]-field[k+1])*(GRID-1)/h);
  }
  return 1.5*(x+y);
}

// Pull a soft neighbourhood of the grabbed point. Cap the gradient rather
// than clamping vertices independently: this prevents triangles folding.
// Any excess movement is returned to the caller as rigid translation.
export function pullField(base,grab,delta,w,h,strength=1){
  const increment=zeroField(),radius=Math.max(1,Math.min(w,h)*.70);
  const bounded=clamp(strength,0,1),len=Math.hypot(delta.x,delta.y);
  const amount=Math.min(1,Math.min(w,h)*.45/Math.max(.0001,len))*bounded;
  for(let j=0;j<GRID;j++)for(let i=0;i<GRID;i++){
    const x=(i/(GRID-1)-.5)*w-grab.x,y=(j/(GRID-1)-.5)*h-grab.y;
    const weight=Math.exp(-(x*x+y*y)/(radius*radius))*amount,k=(j*GRID+i)*2;
    increment[k]=delta.x*weight;increment[k+1]=delta.y*weight;
  }
  // Existing field is already safe. Find the largest safe addition.
  let lo=0,hi=1,field=zeroField();
  const candidate=t=>{for(let i=0;i<SIZE;i++)field[i]=(base?.[i]??0)+increment[i]*t;return fieldSlope(field,w,h);};
  if(candidate(1)>.72){for(let i=0;i<12;i++){const mid=(lo+hi)/2;if(candidate(mid)<=.72)lo=mid;else hi=mid;}candidate(lo);}
  const before=displacement(base,grab,w,h),after=displacement(field,grab,w,h);
  return {field,applied:{x:after.x-before.x,y:after.y-before.y}};
}

export function interpolateField(a,b,t){
  if(!a&&!b)return null;
  const out=zeroField();
  for(let i=0;i<SIZE;i++)out[i]=(a?.[i]??0)*(1-t)+(b?.[i]??0)*t;
  return out;
}

// Recursively propagate the same soft deformation to descendants; inverse
// mapping is also used for lasso and touch, not just for rendering.
// `scaleOf` optionally breathes a clip around its local origin (audio
// reactivity). The factor is applied inside the inherited chain, so children
// follow their parent and touch picking stays exact.
export function materialFrames(frames,getAsset,getField,scaleOf=null){
  const byId=new Map();
  return frames.map(frame=>{
    const asset=getAsset(frame.clip.assetId),parent=byId.get(frame.parentId),raw=getField(frame.id);
    const field=asset&&fieldActive(raw)?raw:null,w=asset?.width??1,h=asset?.height??1;
    const k=scaleOf?scaleOf(frame):1;
    const magnify=p=>k===1?p:{x:p.x*k,y:p.y*k},shrink=p=>k===1?p:{x:p.x/k,y:p.y/k};
    const fromParent=p=>parent?parent.unmap(p):p;
    const toParent=p=>parent?parent.map(p):p;
    const result={...frame,field,scale:k,map:p=>toParent(transformPoint(frame.local,deformPoint(field,magnify(p),w,h))),
      unmap:p=>{const q=fromParent(p),r=q&&toLocal(frame.local,q);return r?shrink(undeformPoint(field,r,w,h)):null;},
      fromParent,toParent};
    byId.set(frame.id,result);return result;
  });
}

// Regular mesh aligned with the control lattice. No per-pixel CPU work.
export function meshGrid(w,h,segments=12){
  const count=(segments+1)**2,positions=new Float32Array(count*2),uvs=new Float32Array(count*2),indices=new Uint32Array(segments*segments*6);
  let k=0;
  for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++){
    const u=i/segments,v=j/segments,p=(j*(segments+1)+i)*2;
    positions[p]=(u-.5)*w;positions[p+1]=(v-.5)*h;uvs[p]=u;uvs[p+1]=v;
    if(i<segments&&j<segments){const a=p/2,b=a+1,c=a+segments+1,d=c+1;indices.set([a,b,d,a,d,c],k);k+=6;}
  }
  return {positions,uvs,indices};
}

// A soft, bounded ribbon of photographic pixels follows the moving matter.
// The back edge stays in place, the front edge follows the displacement.
export function bridgePoint(point,w,h,dx,dy,amount){
  const length=Math.hypot(dx,dy);if(length<.0001)return point;
  const ux=dx/length,uy=dy/length,extent=(Math.abs(ux)*w+Math.abs(uy)*h)/2;
  const t=clamp((point.x*ux+point.y*uy)/(2*Math.max(1,extent))+.5,0,1);
  const reach=Math.min(length,Math.max(w,h)*2.8)*clamp(amount,0,1)*t*t*(3-2*t);
  return {x:point.x+ux*reach,y:point.y+uy*reach};
}
