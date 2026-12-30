// MobileSAM export by Comet3D, Apache-2.0. SHA-256 from the model card.
// Only the model files are downloaded; user's image data never leaves the device.
export const MODEL_BASE='https://huggingface.co/comet3d/mobile-sam-onnx/resolve/main/';
export const MODELS={
  encoder:{file:'mobile-sam-encoder.onnx',size:27982937,sha:'bee5fb7c94907c8c43677502d4511cd64c58bd9d18038e1735e45f2cf17f4792'},
  decoder:{file:'mobile-sam-decoder.onnx',size:16462477,sha:'20b226be3b52997e60f321bc6f84f415aefa4ef2904dbf0d5e41973db154a6b9'}
};
const CACHE='moovstach-mobilesam-v1';
async function verify(buffer,model){
  if(buffer.byteLength!==model.size)return false;
  const hash=await crypto.subtle.digest('SHA-256',buffer);
  return [...new Uint8Array(hash)].map(v=>v.toString(16).padStart(2,'0')).join('')===model.sha;
}
export async function loadModel(model,progress){
  const url=MODEL_BASE+model.file;
  let cache;
  try{cache=await caches.open(CACHE);}catch{ /* Cache API optional. */ }
  if(cache)try{
    const cached=await cache.match(url);
    if(cached){
      const data=await cached.arrayBuffer();
      if(await verify(data,model))return data;
      await cache.delete(url);
    }
  }catch{cache=null;}
  progress('Téléchargement du modèle IA…');
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),120000);
  let data;
  try{
    const response=await fetch(url,{signal:controller.signal});
    if(!response.ok)throw new Error('Modèle non accessible ('+response.status+').');
    data=await response.arrayBuffer();
  }finally{clearTimeout(timeout);}
  if(!(await verify(data,model)))throw new Error('Intégrité du modèle IA non vérifiée.');
  if(cache)try{await cache.put(url,new Response(data,{headers:{'Content-Type':'application/octet-stream'}}));}catch{ /* Cache full or unavailable. */ }
  return data;
}
