const ANALYSIS_EDGE=480;
export class CutterClient {
  #worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  #requests=new Map();#counter=0;#cache=new Map();
  constructor(){
    this.#worker.onmessage=({data})=>{
      const req=this.#requests.get(data.id);if(!req)return;
      this.#requests.delete(data.id);data.error?req.reject(new Error(data.error)):req.resolve(data.value);
    };
    this.#worker.onerror=()=>{
      for(const req of this.#requests.values())req.reject(new Error('Le moteur de découpe ne répond pas.'));
      this.#requests.clear();this.#cache.clear();
    };
  }
  request(type,payload,transfer){
    return new Promise((resolve,reject)=>{
      const id=++this.#counter;this.#requests.set(id,{resolve,reject});
      this.#worker.postMessage({id,type,payload},transfer);
    });
  }
  prepare(asset){
    if(this.#cache.has(asset.id))return this.#cache.get(asset.id);
    // Keep only a handful of reduced segmentations in memory.
    if(this.#cache.size>=4)this.#cache.delete(this.#cache.keys().next().value);
    const canvas=document.createElement('canvas'),source=asset.source;
    const scale=Math.min(1,ANALYSIS_EDGE/Math.max(source.width,source.height));
    canvas.width=Math.max(1,Math.round(source.width*scale));canvas.height=Math.max(1,Math.round(source.height*scale));
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0,canvas.width,canvas.height);
    const {data:rgba}=ctx.getImageData(0,0,canvas.width,canvas.height);
    const promise=this.request('segment',{rgba,width:canvas.width,height:canvas.height},[rgba.buffer]);
    this.#cache.set(asset.id,promise);
    promise.catch(()=>this.#cache.delete(asset.id));
    return promise;
  }
  pair(asset,proposal){
    const {source}=asset,width=source.width,height=source.height;
    const {data:rgba}=source.getContext('2d').getImageData(0,0,width,height),mask=proposal.mask.slice();
    return this.request('pair',{rgba,width,height,mask,maskWidth:proposal.width,maskHeight:proposal.height},[rgba.buffer,mask.buffer]);
  }
  cut(asset,seg,mask,reconstruct){
    const {source}=asset,width=source.width,height=source.height;
    const {data:rgba}=source.getContext('2d').getImageData(0,0,width,height);
    const copy=mask.slice();
    return this.request('cut',{rgba,width,height,mask:copy,maskWidth:seg.width,maskHeight:seg.height,reconstruct},[rgba.buffer,copy.buffer]);
  }
}
