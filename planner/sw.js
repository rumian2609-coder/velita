// Opens without a connection. Always asks the network first, so an update shows on the next visit.
const NAME='planner-1',OWN=new URL('./',self.location).href;
self.addEventListener('install',e=>{e.waitUntil(caches.open(NAME).then(c=>Promise.allSettled(['./','planner.css','core.js','ui.js','planet.js','app.js','sync.js','manifest.webmanifest','fonts/outfit.woff2','fonts/outfit-ext.woff2','icons/set-plum.webp','icons/set-midnight.webp','icons/set-beige.webp'].map(f=>c.add(f)))));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('planner-')&&n!==NAME).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=e.request.url;if(e.request.method!=='GET'||!u.startsWith(OWN)&&!u.startsWith('https://www.gstatic.com/firebasejs/'))return;
  e.respondWith((async()=>{const c=await caches.open(NAME),any={ignoreSearch:u.startsWith(OWN)};
    if(!u.startsWith(OWN)){const h=await c.match(e.request);if(h)return h} // these addresses carry their version, so they never change
    try{const r=await Promise.race([fetch(e.request),new Promise((_,no)=>setTimeout(no,6000))]);if(r.ok&&r.type!=='opaque')e.waitUntil(c.put(u.startsWith(OWN)?u.split(/[?#]/)[0]:e.request,r.clone()));return r}
    catch{return await c.match(e.request,any)||(e.request.mode==='navigate'&&await c.match('./'))||fetch(e.request)}})())});
