// Generate PPT: load the photos straight from storage with signed links (one server call per 1000 photos)
// instead of one base64 server call per photo, 8 at a time. Falls back to the old way per photo. Marker __pptFast.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__pptFast')) { console.log('[ppt-fast-photos] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[ppt-fast-photos] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, b); };
rep(`  toast("Building PPT… 0 / "+uniq.length+" photos");
  const worker=async()=>{ while(work.length){ const id=work.shift();
      try{ const b=await fetchBlob(id);`,
`  toast("Building PPT… 0 / "+uniq.length+" photos");
  const signed={}; for(let i=0;i<uniq.length;i+=1000){ try{ const r=await call('photoUrls',{fileIds:uniq.slice(i,i+1000)}); Object.assign(signed,(r&&r.urls)||{}); }catch(e){} }
  const getBlob=async id=>{ if(signed[id]){ try{ const r=await fetch(signed[id]); if(r.ok) return await r.blob(); }catch(e){} } return fetchBlob(id); };
  const worker=async()=>{ while(work.length){ const id=work.shift();
      try{ const b=await getBlob(id);`);
rep(`  await Promise.all([worker(),worker(),worker(),worker()]);
  // photos cut to the exact size`, `  await Promise.all([worker(),worker(),worker(),worker(),worker(),worker(),worker(),worker()]);
  // photos cut to the exact size`);
s = '/*__pptFast*/' + s;
fs.writeFileSync(p, s);
console.log('[ppt-fast-photos] PPT photos load from signed links');
