const CACHE='mockup-canecas-v6-r6-publicacao-1';
const ASSETS=["./index.html", "./style.css", "./app.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./canecas-base.jpg", "./canecas-limpas.webp", "./mascara-canecas.png", "./scenes/cenario-01.webp", "./scenes/cenario-03.webp", "./scenes/cenario-04.webp", "./scenes/cenario-05.webp"];
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(ASSETS.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})));await self.skipWaiting();})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('mockup-canecas-')&&key!==CACHE)await caches.delete(key);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
 const req=event.request;const url=new URL(req.url);
 if(req.method!=='GET'||!url.href.startsWith(self.registration.scope))return;
 event.respondWith((async()=>{const cache=await caches.open(CACHE);
 if(req.mode==='navigate'){return (await cache.match(new URL('index.html',self.registration.scope)))||fetch(req);}
 return (await cache.match(req))||fetch(req);})());
});
