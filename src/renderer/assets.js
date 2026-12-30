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
  addGenerated({rgba,pixelWidth,pixelHeight,width,height,name,original}){
    const source=document.createElement('canvas');
    source.width=pixelWidth;source.height=pixelHeight;
    source.getContext('2d').putImageData(new ImageData(rgba,pixelWidth,pixelHeight),0,0);
    const asset={id:crypto.randomUUID(),name,original,source,width,height,texture:Texture.from(source)};
    this.#items.set(asset.id,attachHitTest(asset));return asset;
  }
  addMaterial(data,name,original){
    const asset=this.addGenerated({...data,name,original});
    asset.material={rest:data.rest,outline:data.outline,texture:Texture.from(data.donor)};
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
    const asset=this.#items.get(id);
    if(asset){asset.feather?.destroy(true);asset.healing?.texture.destroy(true);asset.healing?.material.texture.destroy(true);asset.material?.texture.destroy(true);asset.texture.destroy(true);this.#items.delete(id);}
  }
}
