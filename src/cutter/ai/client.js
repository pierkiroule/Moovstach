import {samDimensions} from './sam-math.js';
export class SamClient {
  #worker=null;#requests=new Map();#counter=0;#prepared=null;#progress;
  constructor(progress){this.#progress=progress;}
  #ensure(){
    if(this.#worker)return;
    const worker=this.#worker=new Worker(new URL('./sam-worker.js',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>{
      const req=this.#requests.get(data.id);if(!req)return;
      if(data.progress){this.#progress(data.progress);return;}
      this.#requests.delete(data.id);clearTimeout(req.timeout);
      data.error?req.reject(new Error(data.error)):req.resolve(data.value);
    };
    worker.onerror=()=>this.#reset('Le moteur IA ne répond pas sur cet appareil.');
  }
  #reset(message){
    this.#worker?.terminate();this.#worker=null;this.#prepared=null;
    for(const req of this.#requests.values()){clearTimeout(req.timeout);req.reject(new Error(message));}
    this.#requests.clear();
  }
  dispose(){this.#reset('Analyse IA annulée.');}
  request(type,payload,transfer=[]){
    this.#ensure();
    return new Promise((resolve,reject)=>{
      const id=++this.#counter;
      const timeout=setTimeout(()=>this.#reset('Le calcul IA a dépassé le délai maximal.'),180000);
      this.#requests.set(id,{resolve,reject,timeout});
      this.#worker.postMessage({id,type,payload},transfer);
    });
  }
  prepare(asset){
    if(this.#prepared?.id===asset.id)return this.#prepared.promise;
    const {width,height}=samDimensions(asset.source.width,asset.source.height);
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(asset.source,0,0,width,height);
    const {data:rgba}=ctx.getImageData(0,0,width,height);
    const promise=this.request('prepare',{assetId:asset.id,rgba,width,height},[rgba.buffer]);
    this.#prepared={id:asset.id,promise};
    promise.catch(()=>{if(this.#prepared?.promise===promise)this.#prepared=null;});
    return promise;
  }
  async mask(asset,points){
    await this.prepare(asset);
    const k=Math.min(1,512/Math.max(asset.source.width,asset.source.height));
    return this.request('mask',{assetId:asset.id,points,width:Math.max(1,Math.round(asset.source.width*k)),height:Math.max(1,Math.round(asset.source.height*k))});
  }
}
