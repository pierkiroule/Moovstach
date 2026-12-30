import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import wasmModuleUrl from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import {SAM_SIZE,samInput,gesturePrompt,samPoints,decodeSamMask} from './sam-math.js';
import {MODELS,loadModel} from './models.js';

// GitHub Pages does not supply cross-origin isolation; a single WASM thread
// keeps this portable. The worker keeps inference off the UI thread.
ort.env.wasm.numThreads=1;
ort.env.wasm.proxy=false;
ort.env.wasm.wasmPaths={wasm:new URL(wasmUrl,self.location.href).href,mjs:new URL(wasmModuleUrl,self.location.href).href};
let sessions=null,embedding=null,assetId=null,resizedWidth=0,resizedHeight=0;
async function getSessions(progress){
  if(!sessions){
    const encoderBuffer=await loadModel(MODELS.encoder,progress);
    const decoderBuffer=await loadModel(MODELS.decoder,progress);
    progress('Initialisation de MobileSAM…');
    const config={executionProviders:['wasm'],graphOptimizationLevel:'all'};
    const encoder=await ort.InferenceSession.create(encoderBuffer,config);
    try{
      const decoder=await ort.InferenceSession.create(decoderBuffer,config);
      sessions={encoder,decoder};
    }catch(error){await encoder.release();throw error;}
  }
  return sessions;
}
async function handle(type,payload,progress){
  if(type==='prepare'){
    if(assetId===payload.assetId&&embedding)return {ready:true};
    const {encoder}=await getSessions(progress);
    progress('Analyse locale de la photo…');
    const {rgba,width,height}=payload;
    const input=new ort.Tensor('float32',samInput(rgba,width,height),[1,3,SAM_SIZE,SAM_SIZE]);
    try{
      const result=await encoder.run({image:input});
      embedding?.dispose();embedding=result.embedding;
      assetId=payload.assetId;resizedWidth=width;resizedHeight=height;
      return {ready:true};
    }finally{input.dispose();}
  }
  if(type==='mask'){
    if(assetId!==payload.assetId||!embedding||!sessions)throw new Error('Image non analysée.');
    const prompt=gesturePrompt(payload.points);
    const coords=samPoints(prompt,resizedWidth,resizedHeight);
    const tensor=new ort.Tensor('float32',coords,[1,coords.length/3,3]);
    progress('Détourage local…');
    try{
      const result=await sessions.decoder.run({embedding,points:tensor});
      try{return decodeSamMask(result.masks.data,prompt,resizedWidth,resizedHeight,payload.width,payload.height);}
      finally{result.masks.dispose();}
    }finally{tensor.dispose();}
  }
  throw new Error('Opération IA inconnue.');
}
// Only one inference at a time: bound memory cost and avoid interleaving encoder state.
let queue=Promise.resolve();
self.onmessage=({data:{id,type,payload}})=>{
  queue=queue.then(async()=>{
    const progress=message=>self.postMessage({id,progress:message});
    try{
      const value=await handle(type,payload,progress);
      self.postMessage({id,value},value.mask?[value.mask.buffer]:[]);
    }catch(error){self.postMessage({id,error:error?.message??String(error)});}
  });
};
