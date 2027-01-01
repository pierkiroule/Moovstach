import {searchMint,isMintPNG} from './dali-mint.js';
// DaliSearch: public, keyless search. No credentials in the client.
const COMMONS='https://commons.wikimedia.org/w/api.php';
const OPENVERSE='https://api.openverse.org/v1/images/';
const MAX_BYTES=25*1024*1024;
const TTL=15*60*1000;
const cache=new Map();
const fileCache=new Map();let fileCacheBytes=0;
function rememberFile(key,file){fileCache.set(key,file);fileCacheBytes+=file.size;while(fileCacheBytes>40*1024*1024||fileCache.size>24){const oldest=fileCache.keys().next().value;fileCacheBytes-=fileCache.get(oldest).size;fileCache.delete(oldest);}}
const http=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u:null;}catch{return null;}};
const host=(value,domain)=>{const u=http(value);return !!u&&(u.hostname===domain||u.hostname.endsWith('.'+domain));};
const clean=value=>String(value??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,300);
const url=(base,params)=>base+'?'+new URLSearchParams(params);
async function json(address,signal,fetcher=fetch){
  const timeout=AbortSignal.timeout(12000);
  const res=await fetcher(address,{signal:signal?AbortSignal.any([signal,timeout]):timeout,credentials:'omit'});
  if(!res.ok)throw Error('HTTP '+res.status);
  const data=await res.json();if(data.error)throw Error(data.error.code||'Search unavailable');return data;
}
export function normalizeCommons(page){
  const info=page?.imageinfo?.[0],meta=info?.extmetadata??{};
  if(!info||info.size>MAX_BYTES||info.mime!=='image/png'||!host(info.url,'upload.wikimedia.org')||!host(info.descriptionurl,'commons.wikimedia.org'))return null;
  const license=clean(meta.LicenseShortName?.value),licenseUrl=meta.LicenseUrl?.value||'';
  // Strict public-domain policy: no attribution/share-alike requirements for exported fragments.
  if(!/^(CC0(?: 1\.0)?|Public domain|PDM(?: 1\.0)?)$/i.test(license))return null;
  if(meta.Restrictions?.value||meta.AttributionRequired?.value==='true')return null;
  const cc0=/^CC0/i.test(license);
  if(cc0&&!/^https?:\/\/creativecommons\.org\/publicdomain\/zero\/1\.0(?:\/deed(?:\.[a-z-]+)?)?\/?$/i.test(licenseUrl))return null;
  return {id:'commons:'+page.pageid,title:clean(page.title?.replace(/^File:/,'').replace(/\.png$/i,'')),source:'Wikimedia Commons',page:info.descriptionurl,original:(()=>{const u=http(info.url);u.search='';return u.href;})(),preview:info.thumburl||info.url,width:info.width,height:info.height,license:cc0?'CC0':'Public domain',licenseUrl:cc0?'https://creativecommons.org/publicdomain/zero/1.0/':(licenseUrl||'https://creativecommons.org/publicdomain/mark/1.0/'),creator:clean(meta.Artist?.value),hash:info.sha1||''};
}
function commonsParams(extra){return {action:'query',format:'json',origin:'*',prop:'imageinfo',iiprop:'url|mime|size|sha1|extmetadata',iiurlwidth:'320',...extra};}
function pages(data){return Object.values(data.query?.pages??{});}
export async function searchCommons(query,signal,fetcher=fetch){
  const data=await json(url(COMMONS,commonsParams({generator:'search',gsrnamespace:'6',gsrlimit:'35',gsrsearch:query+' filetype:png'})),signal,fetcher);
  return pages(data).map(normalizeCommons).filter(Boolean);
}
export function openverseCommonsRef(item){
  if(!['cc0','pdm'].includes(item.license)||!host(item.foreign_landing_url,'commons.wikimedia.org'))return null;
  const u=http(item.foreign_landing_url);
  const id=u.searchParams.get('curid');if(id&&/^\d+$/.test(id))return {id};
  if(u.pathname.startsWith('/wiki/File:')){try{return {title:decodeURIComponent(u.pathname.slice(6))};}catch{return null;}}
  return null;
}
// The site's published policy dedicates every OpenClipart item to CC0.
// Other indexed sources (including Rawpixel) need individual source verification.
export function normalizeOpenverse(item){
  if(item.source!=='openclipart'||item.license!=='cc0'||item.filetype!=='png'||!host(item.foreign_landing_url,'openclipart.org')||!host(item.url,'openclipart.org'))return null;
  if(item.license_url!=='https://creativecommons.org/publicdomain/zero/1.0/'&&item.license_url!=='http://creativecommons.org/publicdomain/zero/1.0/')return null;
  return {id:'openclipart:'+item.id,title:clean(item.title),source:'OpenClipart',page:item.foreign_landing_url,original:item.url,preview:item.url,width:item.width,height:item.height,license:'CC0',licenseUrl:'https://creativecommons.org/publicdomain/zero/1.0/',creator:clean(item.creator),hash:''};
}
export function indexedDiscovery(item){
  if(item.mature===true||!http(item.foreign_landing_url)||!http(item.thumbnail)||!http(item.url)||!['cc0','pdm'].includes(item.license))return null;
  if(host(item.foreign_landing_url,'commons.wikimedia.org')||normalizeOpenverse(item))return null;
  return {id:'indexed:'+item.id,title:clean(item.title),source:clean(item.source||item.provider||'Openverse'),page:item.foreign_landing_url,original:item.url,preview:item.thumbnail,license:item.license==='cc0'?'CC0 (indexed)':'Public domain (indexed)',licenseUrl:item.license_url||'',discovery:true};
}
export async function searchOpenverse(query,signal,fetcher=fetch,onDiscoveries=()=>{}){
  const data=await json(url(OPENVERSE,{q:query,extension:'png',license:'cc0,pdm',page_size:'40',mature:'false'}),signal,fetcher);
  onDiscoveries((data.results??[]).map(indexedDiscovery).filter(Boolean));
  const refs=(data.results??[]).map(openverseCommonsRef).filter(Boolean);
  const external=(data.results??[]).map(normalizeOpenverse).filter(Boolean);
  const ids=[...new Set(refs.map(x=>x.id).filter(Boolean))],titles=[...new Set(refs.map(x=>x.title).filter(Boolean))];
  // Verify original pages, not merely Openverse's indexed license.
  const calls=[];
  if(ids.length)calls.push(json(url(COMMONS,commonsParams({pageids:ids.join('|')})),signal,fetcher));
  if(titles.length)calls.push(json(url(COMMONS,commonsParams({titles:titles.join('|')})),signal,fetcher));
  const results=await Promise.allSettled(calls);
  if(results.length&&results.every(r=>r.status==='rejected')&&!external.length)throw results[0].reason;
  return [...results.flatMap(r=>r.status==='fulfilled'?pages(r.value):[]).map(normalizeCommons).filter(Boolean),...external];
}
const score=x=> (x.style==='realistic'?4:0)+(/photo|photograph|isolated|cutout|transparent|specimen/i.test(x.title)?5:0)-(/icon|logo|flag|emoji|diagram|clipart|map/i.test(x.title)?8:0)+Math.min(3,Math.log2(Math.max(1,Math.min(x.width||1,x.height||1)/256)));
export function dedupe(items){
  const keys=new Set();return [...items].sort((a,b)=>score(b)-score(a)).filter(x=>{
    const key=x.hash||x.original;if(keys.has(key)||keys.has(x.original)||keys.has(x.id))return false;
    keys.add(key);keys.add(x.original);keys.add(x.id);return true;
  });
}
export function normalizeDiscovery(item){
  if(!item||!http(item.page)||!http(item.preview)||!http(item.original)||!item.id)return null;
  return {...item,id:String(item.id),title:clean(item.title)||'PNG',source:clean(item.source)||'Web',license:clean(item.license)||'License not verified',discovery:true};
}
export async function searchDali(query,{signal,fetcher=fetch,onBatch=()=>{}}={}){
  const q=query.trim().replace(/\s+/g,' ').slice(0,100);if(!q)return {items:[],discoveries:[],errors:[]};
  const key=q.toLowerCase(),hit=cache.get(key);if(hit&&Date.now()-hit.time<TTL){onBatch(hit.result);return hit.result;}
  let items=[],discoveries=[],errors=[];
  const publish=()=>{if(!signal?.aborted)onBatch({items:dedupe(items).slice(0,60),discoveries:dedupe(discoveries).slice(0,30),errors:[...errors]});};
  const addDiscovery=found=>{discoveries.push(...found.map(normalizeDiscovery).filter(Boolean));publish();};
  const tasks=[
    ['Wikimedia',()=>searchCommons(q,signal,fetcher)],
    ['Openverse',()=>searchOpenverse(q,signal,fetcher,addDiscovery)],
    ['Mint',()=>searchMint(q,signal,fetcher)]
  ];
  if(import.meta.env?.VITE_DALI_CLIPART==='true')tasks.push(['Clipart.Free',()=>json(url('/api/dali-search',{q}),signal,fetcher).then(data=>(data.results??[]).filter(x=>x.source==='Clipart.Free'&&x.license==='CC0'&&host(x.original,'clipart.free')&&host(x.page,'clipart.free')))]);
  if(import.meta.env?.VITE_DALI_SERPER==='true')tasks.push(['Web images',()=>json(url('/api/dali-discovery',{q}),signal,fetcher).then(data=>{addDiscovery(data.results??[]);return [];} )]);
  await Promise.all(tasks.map(async ([name,run])=>{try{items.push(...await run());}catch(error){errors.push(name+': '+error.message);}publish();}));
  if(signal?.aborted)throw new DOMException('Aborted','AbortError');
  const result={items:dedupe(items).slice(0,60),discoveries:dedupe(discoveries).slice(0,30),errors};
  if(result.items.length||result.discoveries.length){cache.set(key,{time:Date.now(),result});if(cache.size>25)cache.delete(cache.keys().next().value);}
  return result;
}
export function hasRealAlpha(rgba){
  let clear=0,solid=0;const pixels=rgba.length/4;
  for(let i=3;i<rgba.length;i+=4){if(rgba[i]<16)clear++;if(rgba[i]>200)solid++;}
  // Exclude opaque checkerboards, nearly opaque images and empty masks.
  return pixels>0&&clear/pixels>=.015&&solid/pixels>=.015;
}
const manualCC0Sources=['purepng.com','mint.gg','pngaz.com','clipart.free','openclipart.org','rawpixel.com'];
export function canConfirmCC0(item){
  return !!item?.discovery&&manualCC0Sources.some(domain=>host(item.page,domain)&&host(item.original,domain));
}
export function confirmedCC0(item){
  if(!canConfirmCC0(item))return null;
  return {...item,license:'CC0',licenseUrl:'https://creativecommons.org/publicdomain/zero/1.0/',verification:'user-confirmed',discovery:false};
}
function allowedConfirmedCC0(item){
  return item.verification==='user-confirmed'&&item.license==='CC0'&&item.licenseUrl==='https://creativecommons.org/publicdomain/zero/1.0/'&&canConfirmCC0({...item,discovery:true});
}
export async function downloadPNG(item,signal,fetcher=fetch){
  if(!allowedConfirmedCC0(item)&&!isMintPNG(item)&&!host(item.original,'upload.wikimedia.org')&&!(item.source==='OpenClipart'&&host(item.original,'openclipart.org'))&&!(item.source==='Clipart.Free'&&host(item.original,'clipart.free')))throw Error('Unverified image host');
  const cached=fileCache.get(item.original);if(cached)return cached;
  const timeout=AbortSignal.timeout(15000);
  const response=await fetcher(item.original,{signal:signal?AbortSignal.any([signal,timeout]):timeout,credentials:'omit',redirect:'error'});
  if(!response.ok)throw Error('Image HTTP '+response.status);
  if(Number(response.headers.get('content-length'))>MAX_BYTES)throw Error('Image too large');
  const blob=await response.blob();if(blob.size>MAX_BYTES)throw Error('Image too large');
  const sig=new Uint8Array(await blob.slice(0,8).arrayBuffer());
  if(![137,80,78,71,13,10,26,10].every((v,i)=>sig[i]===v))throw Error('Not a PNG');
  const bitmap=await createImageBitmap(blob);
  try{
    const scale=Math.min(1,512/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    if(!hasRealAlpha(ctx.getImageData(0,0,canvas.width,canvas.height).data))throw Error('No usable transparency');
    const file=new File([blob],(item.title||'cutout').replace(/[\\/:*?"<>|]/g,'-')+'.png',{type:'image/png'});
    if(!fileCache.has(item.original))rememberFile(item.original,file);return file;
  }finally{bitmap.close();}
}
export const discoverySources=[
  ['PurePNG','purepng.com'],['Rawpixel','rawpixel.com'],['Mint','mint.gg/free-3d-models'],['PngAZ','pngaz.com'],['Pixabay','pixabay.com'],['Clipart.Free','clipart.free'],['OpenClipart','openclipart.org']
];
export function discoveryURL(domain,query){return 'https://www.google.com/search?'+new URLSearchParams({q:'site:'+domain+' '+query+' transparent PNG'});}
