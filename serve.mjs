// Zero-dependency server for the original core laboratory only.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,sep,extname} from 'node:path';
const root=fileURLToPath(new URL('.',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8'};
createServer(async(req,res)=>{
  try{
    const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file=resolve(root,'.'+(path==='/'?'/core-lab.html':path));
    if(!file.startsWith(root.endsWith(sep)?root:root+sep)||!types[extname(file)]){res.writeHead(404).end();return;}
    const content=await readFile(file);
    res.writeHead(200,{'Content-Type':types[extname(file)]}).end(content);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
}).listen(5173,'127.0.0.1',()=>console.log('MoovCore: http://127.0.0.1:5173'));
