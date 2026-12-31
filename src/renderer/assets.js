import {normalizeMaterialStyle} from '../core/materials.js';
import {styledCanvas} from './material-style.js';
import {Texture} from 'pixi.js';
import {imageFit} from './geometry.js';
import {buildHealingPixels} from '../mosh/healing.js';

const TYPES=new Set(['image/png','image/jpeg','image/webp','image/gif','image/avif','image/bmp']);
const MAX_FILE=25*1024*1024;
const MAX_EDGE=2048;

function attachHitTest(asset){
  asset.hitTest=({x,y})=>{
    const px=Math.floor((x/asset.width+.5)*asset.source.width),py=Math.floor((y/asset.height+.5)*asset.source.height);
    if(px<0||py<0||px>=asset.source.width||py>=asset.source.height)return false;
    return asset.source.getContext('2d').getImageData(px,py,1,1).data[3]>=8;
  };
  return asset;
}

export class ImageAssets {
  #items=new Map();
  #style=normalizeMaterialStyle();#preview=false;#styled=new Map();
  get style(){return {...this.#style};}
  setStyle(style,preview=false){
    const next=normalizeMaterialStyle(style);
    if(next.mode===this.#style.mode&&next.intensity===this.#style.intensity&&preview===this.#preview)return;
    for(const entry of this.#styled.values())entry.texture?.destroy(true);
    this.#styled.clear();this.#style=next;this.#preview=preview;
  }
  #styleEntry(id,small){
    const asset=this.get(id);if(!asset)return null;
    if(['symbol','drawing','text'].includes(asset.matter?.kind)||this.#style.mode==='original'||!this.#style.intensity)return null;
    const key=id+'|'+(small?'thumb':'scene');
    let entry=this.#styled.get(key);
    if(!entry){entry={canvas:styledCanvas(asset.source,this.#style,small?160:this.#preview?480:1600)};this.#styled.set(key,entry);}
    return entry;
  }
  styleCanvas(id,small=false){return this.#styleEntry(id,small)?.canvas??this.get(id)?.source;}
  styleTexture(id){
    const entry=this.#styleEntry(id,false);
    return entry?(entry.texture??=Texture.from(entry.canvas)):this.get(id)?.texture;
  }
  displayAsset(id,small=true){const a=this.get(id);return a?{...a,source:this.styleCanvas(id,small)}:null;}

  get(id){return this.#items.get(id);}
  ids(){return this.#items.keys();}
  async import(file){
    if(!TYPES.has(file.type))throw new Error('Choisissez une image PNG, JPEG, WebP, GIF, AVIF ou BMP.');
    if(file.size>MAX_FILE)throw new Error('Image trop lourde (25 Mo maximum).');
    const url=URL.createObjectURL(file);
    try{
      const image=new Image();
      image.src=url;await image.decode();
      const scale=Math.min(1,MAX_EDGE/Math.max(image.naturalWidth,image.naturalHeight));
      // Canvas only normalizes input resolution; no cropping/detouring.
      const source=document.createElement('canvas');
      source.width=Math.max(1,Math.round(image.naturalWidth*scale));
      source.height=Math.max(1,Math.round(image.naturalHeight*scale));
      const ctx=source.getContext('2d');
      if(!ctx)throw new Error('Décodage indisponible.');
      ctx.drawImage(image,0,0,source.width,source.height);
      const asset={id:crypto.randomUUID(),name:file.name,original:file,
        originalWidth:image.naturalWidth,originalHeight:image.naturalHeight,source,texture:Texture.from(source),
        ...imageFit(source.width,source.height)};
      this.#items.set(asset.id,attachHitTest(asset));
      return asset;
    }finally{URL.revokeObjectURL(url);}
  }
  addCanvas(source,name,matter){
    const asset={id:crypto.randomUUID(),name,source,texture:Texture.from(source),matter,...imageFit(source.width,source.height)};
    this.#items.set(asset.id,attachHitTest(asset));return asset;
  }
  addGenerated({rgba,pixelWidth,pixelHeight,width,height,name,original}){
    const source=document.createElement('canvas');
    source.width=pixelWidth;source.height=pixelHeight;
    source.getContext('2d').putImageData(new ImageData(rgba,pixelWidth,pixelHeight),0,0);
    const asset={id:crypto.randomUUID(),name,original,source,width,height,texture:Texture.from(source)};
    this.#items.set(asset.id,attachHitTest(asset));return asset;
  }
  addMaterial(data,name,original){
    const asset=this.addGenerated({...data,name,original});
    asset.material={rest:data.rest,outline:data.outline,donor:data.donor,texture:Texture.from(data.donor)};
    return asset;
  }
  // A cut fragment borrows the opaque source photograph as its halo donor.
  // It must be captured before pixels lose their colour under alpha zero.
  attachDonor(id,canvas){
    const asset=this.get(id);if(asset)asset.donorCanvas=canvas;return asset;
  }
  // Recreate a stored asset without touching its pixels or identity. Used by
  // project loading; the caches (feather, healing) rebuild on demand.
  restore(record,source,donor){
    const asset={id:record.id,name:record.name,source,texture:Texture.from(source),
      width:record.width,height:record.height,original:record.original??null};
    if(record.origin)asset.origin={...record.origin};
    if(record.matter)asset.matter={...record.matter};
    if(record.rest)asset.material={rest:{...record.rest},
      outline:record.outline?.map(p=>({...p}))??null,donor,texture:Texture.from(donor)};
    else if(donor)asset.donorCanvas=donor;
    this.#items.set(asset.id,attachHitTest(asset));
    return asset;
  }
  prepareHealing(id){
    const asset=this.get(id);
    if(asset?.matter?.kind!=='negative')return null;
    if(asset.healing)return asset.healing;
    const original=this.get(asset.matter.sourceId);
    if(!original)return null;
    const scale=Math.min(1,480/Math.max(asset.source.width,asset.source.height));
    const w=Math.max(1,Math.round(asset.source.width*scale)),h=Math.max(1,Math.round(asset.source.height*scale));
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const read=image=>{ctx.clearRect(0,0,w,h);ctx.drawImage(image,0,0,w,h);return ctx.getImageData(0,0,w,h).data;};
    const pixels=buildHealingPixels(read(original.source),read(asset.source),w,h);
    if(!pixels)return null;
    const texture=rgba=>{
      const c=document.createElement('canvas');c.width=w;c.height=h;
      c.getContext('2d').putImageData(new ImageData(rgba,w,h),0,0);return Texture.from(c);
    };
    asset.healing={width:asset.width,height:asset.height,texture:texture(pixels.mask),material:{texture:texture(pixels.donor)}};
    return asset.healing;
  }
  remove(id){
    for(const key of [id+'|thumb',id+'|scene']){this.#styled.get(key)?.texture?.destroy(true);this.#styled.delete(key);}
    const asset=this.#items.get(id);
    if(asset){asset.timingTexture?.destroy(true);asset.feather?.destroy(true);asset.donorTexture?.destroy(true);asset.healing?.texture.destroy(true);asset.healing?.material.texture.destroy(true);asset.material?.texture.destroy(true);asset.texture.destroy(true);this.#items.delete(id);}
  }
}

// Plain description of an asset for the document format. Pixels are handled
// separately by the storage layer, so this stays JSON-safe.
export function assetRecord(asset){
  const record={id:asset.id,name:asset.name,width:asset.width,height:asset.height,
    sourceWidth:asset.source.width,sourceHeight:asset.source.height};
  if(asset.matter)record.matter={...asset.matter};
  if(asset.origin)record.origin={...asset.origin};
  if(asset.material){
    record.rest={...asset.material.rest};
    if(asset.material.outline)record.outline=asset.material.outline.map(({x,y})=>({x,y}));
  }
  return record;
}

export function donorCanvasOf(asset){
  return asset?.material?.donor??asset?.donorCanvas??null;
}
