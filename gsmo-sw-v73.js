/* GSMO/BUS BUSINESS V73 — application shell hors connexion */
const CACHE='gsmo-bus-v73-shell';
const APP=self.registration.scope;
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 try{const r=await fetch(APP,{cache:'reload'});if(r.ok)await cache.put(APP,r.clone());}catch(_){}
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(k=>k.startsWith('gsmo-bus-')&&k!==CACHE).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request;if(req.method!=='GET')return;
 const url=new URL(req.url),page=req.mode==='navigate'&&url.origin===self.location.origin,script=req.destination==='script';
 if(!page&&!script)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  try{const fresh=await fetch(req);if(fresh&&fresh.ok)await cache.put(req,fresh.clone());return fresh;}
  catch(_){const cached=await cache.match(req,{ignoreSearch:true});if(cached)return cached;
   if(page){const shell=await cache.match(APP);if(shell)return shell;}
   return page?new Response('GSMO/BUS : ouvrez une fois l’application avec Internet pour préparer le mode hors connexion.',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}}):new Response('',{status:503});
  }
 })());
});