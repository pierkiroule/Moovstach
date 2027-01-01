// Optional Vercel server endpoint; Pages works without it. Never expose the key.
const secure=(value)=>{try{const u=new URL(value);return u.protocol==='https:'&&(u.hostname==='clipart.free'||u.hostname.endsWith('.clipart.free'));}catch{return false;}};
const cache=new Map();
export default async function handler(req,res){
  if(req.method!=='GET')return res.status(405).end();
  const q=typeof req.query?.q==='string'?req.query.q.trim().slice(0,100):'';
  if(!q)return res.status(400).json({error:'Query required'});
  const key=process.env.CLIPART_FREE_API_KEY;
  if(!key)return res.status(503).json({error:'Clipart.Free not configured'});
  const id=q.toLowerCase(),hit=cache.get(id);if(hit&&Date.now()-hit.time<3600000)return res.json(hit.data);
  try{
    const params=new URLSearchParams({q,license:'cc0',key});
    const response=await fetch('https://clipart.free/api/clipart/search?'+params,{signal:AbortSignal.timeout(10000),redirect:'error'});
    if(!response.ok)return res.status(502).json({error:'Clipart.Free unavailable'});
    const content=await response.json();
    const results=(content.results??[]).flatMap(x=>{
      const license=typeof x.license==='string'?x.license:x.license?.code??x.license?.slug;
      const original=x.png_urls?.['800'],slug=x.slug;
      if(!/^cc0(?:-1\.0)?$/i.test(license??'')||!secure(original)||typeof slug!=='string'||!slug)return [];
      return [{id:'clipart:'+slug,title:String(x.title??slug).slice(0,200),source:'Clipart.Free',page:'https://clipart.free/api/clipart/'+encodeURIComponent(slug)+'/',original,preview:original,license:'CC0',licenseUrl:'https://creativecommons.org/publicdomain/zero/1.0/',creator:String(x.creator??'').slice(0,200),hash:''}];
    });
    const data={results};cache.set(id,{time:Date.now(),data});if(cache.size>100)cache.delete(cache.keys().next().value);
    res.setHeader('Cache-Control','public, s-maxage=3600');return res.json(data);
  }catch{return res.status(502).json({error:'Clipart.Free unavailable'});}
}
