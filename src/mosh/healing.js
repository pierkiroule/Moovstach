import {donorField} from './material.js';
import {inpaint} from '../cutter/pixels.js';

export const HEAL_MODES=Object.freeze(['off','natural','dream','dynamic']);

// Missing alpha is derived from the exact complementary cut, never from
// bounding boxes. Correct alpha for drawing BEHIND the remaining matter.
export function healingAlpha(sourceAlpha,negativeAlpha){
  if(sourceAlpha<=negativeAlpha||negativeAlpha>=255)return 0;
  return Math.round(255*(sourceAlpha-negativeAlpha)/(255-negativeAlpha));
}

export function buildHealingPixels(source,negative,width,height){
  const n=width*height;
  if(source.length!==n*4||negative.length!==n*4)throw new RangeError('Dimensions de cicatrisation invalides.');
  const unknown=new Uint8Array(n),mask=new Uint8ClampedArray(n*4);
  let count=0;
  for(let i=0;i<n;i++){
    const p=i*4,a=healingAlpha(source[p+3],negative[p+3]);
    mask[p+3]=a;
    if(a){unknown[i]=255;count++;}
  }
  if(!count)return null;
  const nearest=donorField(source,unknown,width,height);
  if(!nearest)return null;
  const smooth=inpaint(source,unknown,width,height).rgba;
  const donor=new Uint8ClampedArray(n*4);
  for(let i=0;i<n;i++){
    const p=i*4,q=nearest[i]*4;
    for(let k=0;k<3;k++){
      // Natural mode retains some photographic texture rather than a flat
      // blur. No samples from the removed object enter the donor field.
      donor[p+k]=unknown[i]&&smooth[p+3]>16?Math.round(smooth[p+k]*.65+source[q+k]*.35):source[q+k];
    }
    donor[p+3]=255;
  }
  return {donor,mask,width,height};
}
const clamp=v=>Math.max(-1,Math.min(1,v));
export function healingMotion(mode,phase,frame,asset,frames,getAsset){
  if(mode==='dream'){
    const a=phase*Math.PI*2;
    return {x:.24*Math.sin(a),y:.18*Math.cos(a)};
  }
  if(mode!=='dynamic')return {x:0,y:0};
  const origin=asset.origin??{x:0,y:0};
  let best=null,dist=Infinity;
  for(const candidate of frames){
    if(candidate.clip.assetId!==asset.matter?.complementId)continue;
    const complement=getAsset(candidate.clip.assetId),local=frame.unmap(candidate.map({x:0,y:0}));
    if(!local||!complement?.origin)continue;
    const x=(local.x-(complement.origin.x-origin.x))/Math.max(1,asset.width),
      y=(local.y-(complement.origin.y-origin.y))/Math.max(1,asset.height);
    const d=Math.hypot(x,y);
    if(d<dist){best={x:clamp(x),y:clamp(y)};dist=d;}
  }
  if(best)return best;
  const base=frame.clip.transform;
  return {x:clamp((frame.transform.x-base.x)/Math.max(1,asset.width)),y:clamp((frame.transform.y-base.y)/Math.max(1,asset.height))};
}
