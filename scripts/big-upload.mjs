/**
 * Uploads over ~3 MB (checklist / clearance PDFs) went through /api/app as base64 and hit Vercel's 4.5 MB
 * request limit, which the app showed as "Unexpected server response.". Big files now go straight to
 * storage with a signed upload URL (actions uploadUrl + uploadDone); small ones keep the old path.
 */
import fs from 'node:fs';
const f = 'public/assets/app.js';
let s = fs.readFileSync(f, 'utf8');
if (s.includes('__bigUpload')) { console.log('[big-upload] already patched'); process.exit(0); }
const anchor = 'async upload(siteId,folderId,blob,type,fileName){\n    const data=await blobToBase64(blob);';
if (s.split(anchor).length !== 2) { console.error('[big-upload] anchor not found'); process.exit(1); }
s = s.replace(anchor, `async upload(siteId,folderId,blob,type,fileName){
    if(blob && blob.size>2800000){ /* __bigUpload */
      const u=await call("uploadUrl",{siteId,folderId,fileName,size:blob.size});
      let pr;
      try{ pr=await fetch(u.url,{method:"PUT",headers:{"content-type":type||"application/octet-stream","x-upsert":"true"},body:blob}); }
      catch(e){ throw new Error("Upload failed: cannot reach storage. Check the internet and try again."); }
      if(!pr.ok) throw new Error("Upload failed ("+pr.status+"). Please try again.");
      const d=await call("uploadDone",{siteId,folderId,path:u.path,fileName,type,size:blob.size});
      upsertLocal(S.photos,mapPhoto(d.photo)); renderAll(); return;
    }
    const data=await blobToBase64(blob);`);
fs.writeFileSync(f, s);
console.log('[big-upload] large uploads go direct to storage');
