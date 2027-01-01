// Public CC0 model catalog published by Mint. No key, no generation.
export const MINT_CATALOG='https://mint.gg/free-3d-models/catalog.json';
const MINT_BASE='https://mint.gg/free-3d-models/';
const CC0='https://creativecommons.org/publicdomain/zero/1.0/';
let cachedCatalog=null,loadedAt=0;
const words=value=>String(value??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
export function mintCandidates(data,query,limit=16){
  if(data?.license?.url!==CC0||data.license.commercialUse!==true||data.license.attributionRequired!==false||!Array.isArray(data.models))return [];
  const tokens=words(query).slice(0,8);if(!tokens.length)return [];
  return data.models.flatMap(model=>{
    if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(model.slug??'')||model.url!==MINT_BASE+model.slug||typeof model.name!=='string')return [];
    const title=new Set(words(model.name+' '+model.slug)),category=new Set(words(model.category)),description=new Set(words(model.description));
    let rank=0;
    for(const token of tokens){
      const variants=[token,token.endsWith('s')?token.slice(0,-1):token+'s'];
      const matches=set=>variants.some(word=>set.has(word));
      if(matches(title))rank+=12;else if(matches(category))rank+=3;else if(matches(description))rank+=1;else return [];
    }
    if(model.style==='realistic')rank+=4;
    if(/low.poly|cartoon/i.test(model.style??''))rank-=2;
    const slug=model.slug;
    // Mint's published cutout URL family; not every model has a rendered PNG.
    // The full file is verified on selection rather than assuming it exists.
    return [{rank,id:'mint:'+slug,title:model.name.slice(0,200),source:'Mint',page:model.url,original:MINT_BASE+'png/'+slug+'.png',preview:MINT_BASE+slug+'-transparent.webp',width:1200,height:1200,license:'CC0',licenseUrl:CC0,creator:'Mint catalog contributors',hash:'',style:model.style||''}];
  }).sort((a,b)=>b.rank-a.rank).slice(0,limit);
}
export async function searchMint(query,signal,fetcher=fetch){
  const useCache=fetcher===fetch;
  let catalog=useCache&&Date.now()-loadedAt<6*3600000?cachedCatalog:null;
  if(!catalog){
    const timeout=AbortSignal.timeout(18000);
    const response=await fetcher(MINT_CATALOG,{signal:signal?AbortSignal.any([signal,timeout]):timeout,credentials:'omit'});
    if(!response.ok)throw Error('Mint HTTP '+response.status);
    catalog=await response.json();
    if(catalog?.license?.url!==CC0||catalog.license.commercialUse!==true||catalog.license.attributionRequired!==false||!Array.isArray(catalog.models))throw Error('Unverified Mint catalog');
    if(useCache){cachedCatalog=catalog;loadedAt=Date.now();}
  }
  return mintCandidates(catalog,query);
}
export function isMintPNG(item){
  if(item?.source!=='Mint'||item.license!=='CC0'||item.licenseUrl!==CC0)return false;
  const slug=item.id?.startsWith('mint:')?item.id.slice(5):'';
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)&&item.page===MINT_BASE+slug&&item.original===MINT_BASE+'png/'+slug+'.png';
}
