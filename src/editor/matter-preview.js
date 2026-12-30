import {evaluateScene,effectiveMask,maskBytes,transformPoint} from '../core/index.js';

// Only visible photographic actors contribute, not invisible ancestor carriers.
export function matterPreview(roots,getAsset,phase=0){
  const parts=[];
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const frame of evaluateScene(roots,phase)){
    const asset=getAsset(frame.clip.assetId);if(!asset)continue;
    const mask=effectiveMask(frame.clip);
    let u0=0,v0=0,u1=1,v1=1;
    if(mask){
      let x0=mask.w,y0=mask.h,x1=0,y1=0;
      const bytes=maskBytes(mask);
      for(let y=0;y<mask.h;y++)for(let x=0;x<mask.w;x++)if(bytes[y*mask.w+x]){
        x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x+1);y1=Math.max(y1,y+1);
      }
      if(x0>=x1||y0>=y1)continue;
      u0=x0/mask.w;v0=y0/mask.h;u1=x1/mask.w;v1=y1/mask.h;
    }
    for(const u of [u0,u1])for(const v of [v0,v1]){
      const p=transformPoint(frame.world,{x:(u-.5)*asset.width,y:(v-.5)*asset.height});
      left=Math.min(left,p.x);top=Math.min(top,p.y);right=Math.max(right,p.x);bottom=Math.max(bottom,p.y);
    }
    parts.push({frame,asset,mask});
  }
  return {parts,bounds:parts.length?{left,top,right,bottom}:null};
}

// Small transparent thumbnail; no stage background, no Mosh, no source
// outside the actor's alpha. The full resolution photograph stays untouched.
export function matterThumbnail(roots,getAsset,phase=0){
  const {parts,bounds}=matterPreview(roots,getAsset,phase);
  if(!bounds)return null;
  const {left,top,right,bottom}=bounds;
  const scale=112/Math.max(1,right-left,bottom-top);
  const c=document.createElement('canvas');
  c.width=Math.max(1,Math.ceil((right-left)*scale)+8);
  c.height=Math.max(1,Math.ceil((bottom-top)*scale)+8);
  const ctx=c.getContext('2d');
  for(const {frame,asset,mask} of parts){
    const pic=document.createElement('canvas'),k=Math.min(1,256/Math.max(asset.source.width,asset.source.height));
    pic.width=Math.max(1,Math.round(asset.source.width*k));pic.height=Math.max(1,Math.round(asset.source.height*k));
    const g=pic.getContext('2d');g.drawImage(asset.source,0,0,pic.width,pic.height);
    if(mask){
      const alpha=document.createElement('canvas');alpha.width=mask.w;alpha.height=mask.h;
      const a=alpha.getContext('2d'),image=a.createImageData(mask.w,mask.h),bytes=maskBytes(mask);
      for(let i=0;i<bytes.length;i++)image.data[i*4+3]=bytes[i];
      a.putImageData(image,0,0);g.globalCompositeOperation='destination-in';g.drawImage(alpha,0,0,pic.width,pic.height);
    }
    ctx.setTransform(scale,0,0,scale,4-left*scale,4-top*scale);
    ctx.transform(...frame.world);
    ctx.drawImage(pic,-asset.width/2,-asset.height/2,asset.width,asset.height);
  }
  return c.toDataURL();
}
