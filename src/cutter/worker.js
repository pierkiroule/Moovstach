import {segmentImage} from './segmentation.js';
import {splitMatter} from './pair.js';
import {extractCut} from './pixels.js';

self.onmessage=({data:{id,type,payload}})=>{
  try{
    if(type==='segment'){
      const value=segmentImage(payload.rgba,payload.width,payload.height);
      self.postMessage({id,value},[value.labels.buffer,value.sizes.buffer,value.means.buffer]);
    }else if(type==='pair'){
      const {rgba,width,height,mask,maskWidth,maskHeight}=payload;
      const value=splitMatter(rgba,width,height,mask,maskWidth,maskHeight);
      self.postMessage({id,value},[value.positive.buffer,value.negative.buffer]);
    }else if(type==='cut'){
      const {rgba,width,height,mask,maskWidth,maskHeight,reconstruct}=payload;
      const value=extractCut(rgba,width,height,mask,maskWidth,maskHeight,{reconstruct});
      const transfer=[value.fragment.buffer];
      if(value.background)transfer.push(value.background.rgba.buffer);
      self.postMessage({id,value},transfer);
    }else throw new Error('Opération inconnue');
  }catch(error){self.postMessage({id,error:error.message});}
};
