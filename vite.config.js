import {defineConfig} from 'vite';
import {resolve} from 'node:path';
import {readdirSync,readFileSync,writeFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';

function offlineStudio(){
  return {name:'daliloop-offline',apply:'build',closeBundle(){
    const out=resolve('dist'),files=[];
    const walk=(folder,prefix='')=>{for(const entry of readdirSync(folder,{withFileTypes:true})){
      const path=prefix+entry.name;
      if(entry.isDirectory())walk(resolve(folder,entry.name),path+'/');
      else if(path!=='sw.js'&&statSync(resolve(folder,entry.name)).size<6_000_000)files.push(path);
    }};
    walk(out);files.sort();
    const version=createHash('sha256');for(const file of files)version.update(readFileSync(resolve(out,file)));
    const cache='daliloop-'+version.digest('hex').slice(0,12);
    writeFileSync(resolve(out,'sw.js'),`const CACHE=${JSON.stringify(cache)},FILES=${JSON.stringify(files)};
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES.map(path=>new URL(path,self.registration.scope).href))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('daliloop-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||!url.href.startsWith(self.registration.scope))return;
if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(()=>caches.open(CACHE).then(cache=>cache.match(new URL('index.html',self.registration.scope).href))));return;}
event.respondWith(caches.open(CACHE).then(cache=>cache.match(event.request).then(hit=>hit||fetch(event.request))));});
`);
  }};
}
export default defineConfig({
  base:'./',
  plugins:[offlineStudio()],
  worker:{format:'es'},
  build:{rollupOptions:{input:{studio:resolve('index.html'),lab:resolve('core-lab.html')}}}
});
