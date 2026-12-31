// One serialized, debounced queue for settled edits. Failed writes stay dirty
// so a later edit or an explicit transition can retry without losing the scene.
export class AutosaveQueue {
  #dirty=new Set(); #timer=null; #inFlight=null;
  constructor({write,canRun=()=>true,onState=()=>{},delay=400}){
    Object.assign(this,{write,canRun,onState,delay});
  }
  get dirty(){return this.#dirty.size>0;}
  mark(...kinds){
    for(const kind of kinds)this.#dirty.add(kind);
    if(!this.dirty)return;
    this.onState('dirty');this.#schedule();
  }
  #schedule(){
    clearTimeout(this.#timer);
    this.#timer=setTimeout(()=>{this.#timer=null;if(this.canRun())void this.flush();else this.#schedule();},this.delay);
  }
  async flush(){
    clearTimeout(this.#timer);this.#timer=null;
    if(this.#inFlight){const ok=await this.#inFlight;if(!ok)return false;return this.flush();}
    if(!this.dirty)return true;
    if(!this.canRun()){this.#schedule();return false;}
    const batch=[...this.#dirty];this.#dirty.clear();this.onState('saving');
    this.#inFlight=(async()=>{
      try{await this.write(batch);this.onState(this.dirty?'dirty':'saved');return true;}
      catch(error){for(const kind of batch)this.#dirty.add(kind);this.onState('error',error);return false;}
    })();
    const result=await this.#inFlight;this.#inFlight=null;
    if(result&&this.dirty)this.#schedule();
    return result;
  }
}
