// Receives photos/videos shared from WhatsApp (or Gallery) into the installed Clearance app.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
 if(e.request.method==='POST'&&u.pathname==='/clearance/share'){e.respondWith((async()=>{const f=await e.request.formData(),c=await caches.open('clr-share');
  for(const k of await c.keys())await c.delete(k);let i=0;
  for(const file of f.getAll('media')){if(!file||!file.size)continue;await c.put('/clearance/shared/'+(i++),new Response(file,{headers:{'content-type':file.type||'application/octet-stream','x-name':encodeURIComponent(file.name||('file'+i))}}))}
  return Response.redirect('/clearance?shared='+i,303)})())}});
