import {DaliSearchPanel} from './dali-search-panel.js';
import catalog from '../materials/catalog.json';
import {SYMBOLS} from '../core/materials.js';
import {symbolSVG} from '../cutter/symbols.js';
const $=id=>document.getElementById(id);
export const photoURL=entry=>import.meta.env.BASE_URL+'materials/'+entry.file;
export const symbolURL=id=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(symbolSVG(id));
export class MaterialPicker {
  constructor({importSelection,hasPhoto,hasSymbol,hasCutout,message}){
    Object.assign(this,{importSelection,hasPhoto,hasSymbol,message,photos:new Set(),symbols:new Set(),files:[],tab:'photos',busy:false});
    this.search=new DaliSearchPanel({hasCutout,onChange:()=>this.count()});
    $('image-picker').addEventListener('close',()=>this.search.cancel());
    for(const button of document.querySelectorAll('[data-picker]'))button.onclick=()=>{this.tab=button.dataset.picker;this.render();};
    for(const id of ['import','camera-import'])$(id).onchange=e=>{this.files.push(...e.target.files);e.target.value='';this.render();};
    $('picker-close').onclick=()=>$('image-picker').close();
    $('picker-add').onclick=()=>this.add();
    $('image-picker').addEventListener('cancel',e=>{if(this.busy)e.preventDefault();});
  }
  open(tab='photos'){if(this.busy)return;this.photos.clear();this.symbols.clear();this.files=[];this.search.resetSelection();this.tab=tab;this.render();$('image-picker').showModal();}
  tile(entry,type){
    const select=type==='photos'?this.photos:this.symbols,existing=type==='photos'?this.hasPhoto(entry.id):this.hasSymbol(entry.id);
    const b=document.createElement('button');b.type='button';b.className='material-tile';b.disabled=this.busy||existing;
    b.setAttribute('aria-pressed',String(select.has(entry.id)||existing));b.title=entry.label??entry.name;
    const img=document.createElement('img');img.loading='lazy';img.src=type==='photos'?photoURL(entry):symbolURL(entry.id);img.alt='';
    const name=document.createElement('span');name.textContent=(existing?'✓ ':'')+(entry.label??entry.name);b.append(img,name);
    b.onclick=()=>{if(select.has(entry.id))select.delete(entry.id);else select.add(entry.id);b.setAttribute('aria-pressed',String(select.has(entry.id)));this.count();};
    return b;
  }
  count(){
    const n=this.photos.size+this.symbols.size+this.files.length+this.search.selection.size,checking=this.search.pending.size>0;
    $('picker-count').textContent=this.busy?'Importing…':checking?'Checking PNG…':n?n+' selected':this.tab==='search'?'Tap images to select':'Choose materials';
    $('picker-add').textContent=this.busy?'Importing…':n?'Import ('+n+')':'Import';
    $('picker-add').disabled=this.busy||!n||checking;
  }
  render(){
    for(const button of document.querySelectorAll('[data-picker]')){button.setAttribute('aria-pressed',String(button.dataset.picker===this.tab));button.disabled=this.busy;}
    const grid=$('picker-grid'),searching=this.tab==='search';grid.replaceChildren();grid.hidden=searching;
    $('dali-search').hidden=!searching;$('dali-search-form').hidden=!searching;$('dali-import-status').hidden=!searching;$('picker-import').hidden=this.tab!=='import';this.search.setBusy(this.busy);
    if(this.tab==='photos'){
      for(const family of [...new Set(catalog.map(x=>x.family))]){
        const heading=document.createElement('h3');heading.textContent=family;grid.append(heading);const row=document.createElement('div');row.className='material-grid';
        for(const entry of catalog.filter(x=>x.family===family))row.append(this.tile(entry,'photos'));grid.append(row);
      }
    }else if(this.tab==='symbols'){
      const row=document.createElement('div');row.className='material-grid';for(const shape of SYMBOLS)row.append(this.tile(shape,'symbols'));grid.append(row);
    }else if(this.tab==='import'){
      for(const [index,file] of this.files.entries()){const b=document.createElement('button');b.className='picker-file';b.textContent='✕ '+file.name;b.title='Remove this file';b.disabled=this.busy;b.onclick=()=>{this.files.splice(index,1);this.render();};grid.append(b);}
    }
    $('picker-close').disabled=this.busy;this.count();
  }
  async add(){
    if(this.busy||this.search.pending.size||!this.photos.size&&!this.symbols.size&&!this.files.length&&!this.search.selection.size)return;this.busy=true;this.search.cancel();this.render();
    try{
      const errors=await this.importSelection({photos:catalog.filter(e=>this.photos.has(e.id)),symbols:[...this.symbols],files:[...this.files],cutouts:this.search.selected()});
      $('image-picker').close();if(errors?.length)this.message(errors.join(' · '));
    }catch(error){this.message(error.message);}
    finally{this.busy=false;this.render();}
  }
}
