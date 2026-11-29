const CACHE='mockup-canecas-v6-r6-integrado-2';
const ASSETS=['index.html','manifest.webmanifest','icon-192.png','icon-512.png'];
const urlFor=p=>new URL(p,self.registration.scope).href;
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(ASSETS.map(p=>new Request(urlFor(p),{cache:'reload'})));await self.skipWaiting();})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('mockup-canecas-')&&key!==CACHE)await caches.delete(key);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{const req=event.request;const url=new URL(req.url);if(req.method!=='GET'||!url.href.startsWith(self.registration.scope))return;
 event.respondWith((async()=>{const cache=await caches.open(CACHE);
 if(req.mode==='navigate'){
   try{const response=await fetch(req,{cache:'no-cache'});if(response.ok){await cache.put(urlFor('index.html'),response.clone());return response;}const saved=await cache.match(urlFor('index.html'));return saved||response;}catch(e){return (await cache.match(urlFor('index.html')))||Response.error();}
 }
 return (await cache.match(req))||fetch(req);
 })());});
