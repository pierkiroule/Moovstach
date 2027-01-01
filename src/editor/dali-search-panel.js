import {searchDali,downloadPNG,discoverySources,discoveryURL,canConfirmCC0,confirmedCC0} from './dali-search.js';
const $=id=>document.getElementById(id);
export class DaliSearchPanel {
  constructor({hasCutout,onChange}){
    Object.assign(this,{hasCutout,onChange,selection:new Map(),results:new Map(),busy:false,request:null,pending:new Map(),session:0});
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
  cancel(){
    this.request?.abort();this.request=null;this.session++;
    for(const controller of this.pending.values())controller.abort();
    this.pending.clear();this.renderSelection();this.onChange();
  }
  renderSelection(){
    for(const {entry,button,label} of this.results.values()){
      if(!button)continue;
      const selected=this.selection.has(entry.id),checking=this.pending.has(entry.id),existing=this.hasCutout?.(entry);
      button.disabled=this.busy||checking||!!existing;
      button.setAttribute('aria-pressed',String(selected||!!existing));button.setAttribute('aria-busy',String(checking));
      label.textContent=checking?'Checking PNG…':existing?'Already imported':selected?'✓ Selected':entry.discovery?entry.source+' · license not verified':entry.source+' · '+entry.license;
    }
  }
  clearResults(){this.results.clear();$('dali-search-results').replaceChildren();}
  append(entry){
    const card=document.createElement('article');card.className='dali-cutout-card';
    const img=document.createElement('img');img.src=entry.preview;img.alt=entry.title;img.loading='lazy';img.referrerPolicy='no-referrer';
    // A missing thumbnail is shown as a text-only candidate, never as a verified image.
    img.onerror=()=>{card.classList.add('dali-thumbnail-missing');img.hidden=true;};
    const name=document.createElement('span');name.textContent=entry.title;
    const link=document.createElement('a');link.textContent=entry.discovery?'Open source & check license':'Source';link.href=entry.page;link.target='_blank';link.rel='noopener noreferrer';
    const label=document.createElement('span');label.className='dali-source-label';label.textContent=entry.source+' · '+entry.license;
    let button=null;
    if(entry.discovery){
      card.classList.add('dali-discovery-card');
      const preview=document.createElement('a');preview.className='material-tile';preview.href=entry.page;preview.target='_blank';preview.rel='noopener noreferrer';preview.append(img,name);
      label.textContent=entry.source+' · license not verified';card.append(preview,label,link);
      if(canConfirmCC0(entry)){
        button=document.createElement('button');button.type='button';button.className='dali-manual-import';button.dataset.cutout=entry.id;button.textContent='Select if CC0';
        button.onclick=()=>{
          if(this.selection.has(entry.id)){this.selection.delete(entry.id);this.renderSelection();this.onChange();return;}
          if(!confirm('Have you opened the source page and confirmed this exact image is explicitly licensed CC0, with download and reuse permitted? Only continue if you checked.'))return;
          void this.toggle(confirmedCC0(entry));
        };
        card.append(button);
      }
    }else{
      button=document.createElement('button');button.type='button';button.className='material-tile';button.dataset.cutout=entry.id;button.append(img,name);
      button.onclick=()=>void this.toggle(entry);card.append(button,label,link);
    }
    this.results.set(entry.id,{entry,button,label,card});$('dali-search-results').append(card);this.renderSelection();
  }
  show({items,discoveries}){
    const verified=new Set(items.map(x=>x.original));
    const ordered=[...items,...discoveries.filter(x=>!verified.has(x.original))];
    for(const entry of ordered){if(!this.results.has(entry.id))this.append(entry);}
    const grid=$('dali-search-results'),visible=new Set(ordered.map(x=>x.id));
    for(const [id,item] of this.results)if(!visible.has(id)){item.card.remove();this.results.delete(id);}
    for(const entry of ordered){const item=this.results.get(entry.id);if(item)grid.append(item.card);}
    this.renderSelection();
  }
  async toggle(entry){
    if(!entry||this.busy||this.pending.has(entry.id)||this.hasCutout?.(entry))return;
    if(this.selection.has(entry.id)){this.selection.delete(entry.id);this.renderSelection();this.onChange();return;}
    // Preview first; retrieve and validate the original only when selected.
    const controller=new AbortController(),session=this.session;this.pending.set(entry.id,controller);this.renderSelection();this.onChange();
    try{
      const file=await downloadPNG(entry,controller.signal);
      if(controller.signal.aborted||session!==this.session)return;
      for(const [id,item] of this.selection)if(item.entry.original===entry.original&&id!==entry.id)this.selection.delete(id);
      this.selection.set(entry.id,{entry,file});
      $('dali-import-status').textContent=entry.title+' ready to import.';
    }catch(error){
      if(!controller.signal.aborted&&session===this.session)$('dali-import-status').textContent=entry.title+': '+error.message+'. Try another image.';
    }finally{
      if(this.pending.get(entry.id)===controller)this.pending.delete(entry.id);
      this.renderSelection();this.onChange();
    }
  }
  async search(query){
    if(this.busy)return;query=query.trim();if(!query)return;
    this.cancel();const request=new AbortController();this.request=request;this.clearResults();this.links(query);
    const status=$('dali-search-status');$('dali-import-status').textContent='';status.textContent='Searching free image libraries…';
    try{
      const result=await searchDali(query,{signal:request.signal,onBatch:batch=>{
        if(request.signal.aborted)return;this.show(batch);
        status.textContent=batch.items.length+' cutout candidates · '+batch.discoveries.length+' web previews · searching…';
      }});
      if(!request.signal.aborted){
        this.show(result);
        status.textContent=(result.items.length||result.discoveries.length?result.items.length+' cutout candidates · '+result.discoveries.length+' web previews. Tap to check and select.':'No results. Try another word or More sources.')+(result.errors.length?' Some search services unavailable.':'');
      }
    }catch(e){if(!request.signal.aborted)status.textContent='Search unavailable. Try again or open More sources.';}
    finally{if(this.request===request)this.request=null;}
  }
}
