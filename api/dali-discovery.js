// Optional image search on Vercel. The key stays server-side; web results are
// discovery only, never authorized for import by search metadata alone.
const SOURCES=[
  ['PurePNG','purepng.com'],['Mint','mint.gg'],['PngAZ','pngaz.com'],
  ['Pixabay','pixabay.com'],['Clipart.Free','clipart.free'],
  ['OpenClipart','openclipart.org'],['Rawpixel','rawpixel.com']
];
const cache=new Map(),inflight=new Map();let day='',calls=0;
function https(value){
  try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u:null;}catch{return null;}
}
export function normalizeSerper(images){
  const seen=new Set(),results=[];
  for(const image of Array.isArray(images)?images:[]){
    const page=https(image.link),original=https(image.imageUrl),preview=https(image.thumbnailUrl);
    const source=page&&SOURCES.find(([,domain])=>page.hostname===domain||page.hostname.endsWith('.'+domain));
    if(!source||!original||!preview||seen.has(original.href))continue;
    seen.add(original.href);
    results.push({id:'web:'+original.href,title:String(image.title??'PNG').slice(0,200),source:source[0],page:page.href,original:original.href,preview:preview.href,license:'License not verified',discovery:true});
    if(results.length>=24)break;
  }
  return results;
}
export function discoveryQuery(q){
  return q+' transparent PNG ('+SOURCES.map(([,domain])=>'site:'+domain).join(' OR ')+')';
}
async function requestSearch(q,key){
  const response=await fetch('https://google.serper.dev/images',{
    method:'POST',headers:{'X-API-KEY':key,'Content-Type':'application/json'},
    body:JSON.stringify({q:discoveryQuery(q),num:30}),signal:AbortSignal.timeout(10000),redirect:'error'
  });
  if(!response.ok)throw Error('Search provider unavailable');
  return {results:normalizeSerper((await response.json()).images)};
}
export default async function handler(req,res){
  if(req.method!=='GET')return res.status(405).end();
  const q=typeof req.query?.q==='string'?req.query.q.trim().replace(/\s+/g,' ').slice(0,100):'';
  if(!q)return res.status(400).json({error:'Query required'});
  const key=process.env.SERPER_API_KEY;
  if(!key)return res.status(503).json({error:'Web image search not configured'});
  const id=q.toLowerCase(),hit=cache.get(id);if(hit&&Date.now()-hit.time<3600000)return res.json(hit.data);
  const today=new Date().toISOString().slice(0,10);if(day!==today){day=today;calls=0;}
  // Best-effort per-instance quota guard; enforce a real provider quota too.
  let pending=inflight.get(id);
  if(!pending){
    if(calls>=50)return res.status(429).json({error:'Daily search limit reached'});
    calls++;pending=requestSearch(q,key);inflight.set(id,pending);
  }
  try{
    const data=await pending;
    cache.set(id,{time:Date.now(),data});if(cache.size>100)cache.delete(cache.keys().next().value);
    res.setHeader('Cache-Control','public, s-maxage=3600');return res.json(data);
  }catch{return res.status(502).json({error:'Web image search unavailable'});}
  finally{if(inflight.get(id)===pending)inflight.delete(id);}
}
