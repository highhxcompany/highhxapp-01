const CACHE='highhx-mobile-shell-v2';
const SHELL=['/mobile','/mobile.css','/mobile.js','/mobile.webmanifest','/mobile-icon.svg'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('highhx-mobile-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==location.origin||!SHELL.includes(url.pathname))return;
  event.respondWith(fetch(event.request).then(response=>{
    if(response.ok)caches.open(CACHE).then(cache=>cache.put(url.pathname,response.clone()));
    return response;
  }).catch(()=>caches.match(url.pathname)));
});

self.addEventListener('sync',event=>{
  if(event.tag!=='workspace-sync')return;
  event.waitUntil((async()=>{
    const pages=(await self.clients.matchAll({type:'window'})).filter(c=>new URL(c.url).pathname==='/mobile');
    for(const page of pages)page.postMessage('workspace-sync');
    if(!pages.length&&self.Notification?.permission==='granted')
      await self.registration.showNotification('HIGHHXAPP',{body:'Reconnect to sync your offline notes.',tag:'workspace-sync'});
  })());
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();event.waitUntil(self.clients.openWindow('/mobile'));
});
