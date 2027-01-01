import {searchDali,downloadPNG,discoverySources,discoveryURL} from './dali-search.js';
const $=id=>document.getElementById(id);
export class DaliSearchPanel {
  constructor({hasCutout,onChange}){
    Object.assign(this,{hasCutout,onChange,selection:new Map(),results:new Map(),busy:false,request:null});
    $('dali-search-form').onsubmit=e=>{e.preventDefault();void this.search($('dali-query').value);};
    this.links('');
  }
  links(query){
    const container=$('dali-source-links');container.replaceChildren();
    for(const [name,domain] of discoverySources){
      const a=document.createElement('a');a.textContent=name;a.href=discoveryURL(domain,query);a.target='_blank';a.rel='noopener noreferrer';container.append(a);
    }
  }
  resetSelection(){this.selection.clear();this.renderSelection();}
  selected(){return [...this.selection.values()].map(({entry,file})=>({entry,file}));}
  setBusy(busy){this.busy=busy;$('dali-search-go').disabled=busy;$('dali-query').disabled=busy;this.renderSelection();}
  cancel(){this.request?.abort();this.request=null;}
  renderSelection(){
    for(const button of $('dali-search-results').querySelectorAll('button[data-cutout]')){
      const id=button.dataset.cutout,entry=this.results.get(id)?.entry;
      button.disabled=this.busy||!!(entry&&this.hasCutout?.(entry));button.setAttribute('aria-pressed',String(this.selection.has(id)));
    }
  }
  clearResults(){
    for(const {preview} of this.results.values())URL.revokeObjectURL(preview);
    this.results.clear();$('dali-search-results').replaceChildren();
  }
  append(entry,file){
    const preview=URL.createObjectURL(file),item={entry,file,preview};this.results.set(entry.id,item);
    const card=document.createElement('article');card.className='dali-cutout-card';
    const b=document.createElement('button');b.type='button';b.className='material-tile';b.dataset.cutout=entry.id;
    b.setAttribute('aria-pressed',String(this.selection.has(entry.id)));b.disabled=this.busy||!!this.hasCutout?.(entry);
    const img=document.createElement('img');img.src=preview;img.alt='';img.loading='lazy';
    const name=document.createElement('span');name.textContent=entry.title;b.append(img,name);
    b.onclick=()=>{if(this.selection.has(entry.id))this.selection.delete(entry.id);else this.selection.set(entry.id,item);this.renderSelection();this.onChange();};
    const link=document.createElement('a');link.textContent=entry.source+' · '+entry.license;link.href=entry.page;link.target='_blank';link.rel='noopener noreferrer';
    card.append(b,link);$('dali-search-results').append(card);
  }
  async search(query){
    if(this.busy)return;query=query.trim();if(!query)return;
    this.cancel();const request=new AbortController();this.request=request;this.clearResults();this.links(query);
    const status=$('dali-search-status');status.textContent='Searching and checking licenses…';let checked=0,accepted=0;
    try{
      const {items,errors}=await searchDali(query,{signal:request.signal});if(request.signal.aborted)return;
      const queue=items.slice(0,30);
      const worker=async()=>{while(queue.length&&!request.signal.aborted){
        const entry=queue.shift();
        try{const file=await downloadPNG(entry,request.signal);if(request.signal.aborted)return;if(accepted<18){this.append(entry,file);accepted++;}}catch{/* Unusable, opaque or inaccessible candidates never enter the gallery. */}
        checked++;if(!request.signal.aborted)status.textContent=accepted+' verified cutouts · '+checked+'/'+Math.min(items.length,30)+' checked';
        if(accepted>=18)return;
      }};
      await Promise.all(Array.from({length:3},worker));
      if(!request.signal.aborted)status.textContent=(accepted?accepted+' verified cutouts. Select and import.':'No verified transparent PNGs found. Try another word or More sources.')+(errors.length?' Some search services unavailable.':'');
    }catch(e){if(!request.signal.aborted)status.textContent='Search unavailable. Try again or open More sources.';}
    finally{if(this.request===request)this.request=null;}
  }
}
