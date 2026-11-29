/**
 * Runs last in the front end build. Replaces the dashboard "All photos (ZIP)" download with a fast one:
 *   - one API call gets short-lived direct links for all files (photoUrls), instead of one base64 call per photo
 *   - files are fetched straight from storage, 12 at a time
 *   - files are stored in the ZIP without re-compression (photos are already compressed)
 *   - the Excel report (Site Status, Checklist, Photo Log) is added to the ZIP
 */
import fs from 'node:fs';
import path from 'node:path';

const appPath = path.join(process.cwd(), 'public', 'assets', 'app.js');
const htmlPath = path.join(process.cwd(), 'public', 'platform.html');
const log = (...a) => console.log('[fast-zip]', ...a);
const fail = (m) => { log(m + ' Stopping the build.'); process.exit(1); };

let app = fs.readFileSync(appPath, 'utf8');
if (app.includes('/* fast-zip */')) { log('already applied'); process.exit(0); }

// exportExcel(true) returns the workbook bytes instead of downloading it
const once = (from, to) => {
  const n = app.split(from).length - 1;
  if (n !== 1) fail('Expected once, found ' + n + ' times: ' + from.slice(0, 60));
  app = app.replace(from, () => to);
};
once('async function exportExcel(){', 'async function exportExcel(ret){');
once('  const out=XLSX.write(wb,{bookType:"xlsx",type:"array"});\n  await save("Site Photo Status "',
  '  const out=XLSX.write(wb,{bookType:"xlsx",type:"array"});\n  if(ret===true) return new Uint8Array(out);\n  await save("Site Photo Status "');

const start = app.indexOf('async function exportZip(scope){');
const end = app.indexOf('const cropKey=', start);
if (start < 0 || end < 0) fail('exportZip was not found.');

const fastZip = `/* fast-zip */
async function exportZip(scope){
  try{ await loadScript(LIB.zip); }catch(e){ toast(e.message); return; }
  const t0=Date.now();
  const sites = scope.siteId? S.sites.filter(s=>s.id===scope.siteId) : sortedSites();
  const jobs=[];
  for(const s of sites){ const base=safe(s.code+" - "+s.name);
    for(const f of (s.subfolders||[])){ if(scope.folderId && f.id!==scope.folderId) continue;
      const used={};
      for(const p of photosOf(s.id,f.id)){ let nm=safe(p.fileName||"photo.jpg"); if(used[nm]){ nm=nm.replace(/(\\.[^.]+)?$/,"-"+(++used[nm])+"$1"); } else used[nm]=1;
        jobs.push({id:p.assetId,path:base+"/"+safe(f.name)+"/"+nm}); }
    }
  }
  if(!jobs.length){ toast("No photos or files to download yet."); return; }
  toast("Preparing ZIP: "+jobs.length+" files…");
  const urls={};
  try{
    for(let i=0;i<jobs.length;i+=1000){ const r=await call('photoUrls',{fileIds:jobs.slice(i,i+1000).map(j=>j.id)}); Object.assign(urls,r.urls||{}); }
  }catch(e){ /* old server: fall back to one call per file below */ }
  const zip=new window.JSZip(); let n=0, miss=0, next=0;
  const one=async j=>{
    if(urls[j.id]){ const r=await fetch(urls[j.id]); if(!r.ok) throw new Error(r.status); return r.arrayBuffer(); }
    return fetchBlob(j.id);
  };
  const worker=async()=>{ while(next<jobs.length){ const j=jobs[next++];
    try{ zip.file(j.path, await one(j), {binary:true}); n++; }catch(e){ miss++; }
    if((n+miss)%25===0) toast("Downloading files: "+(n+miss)+" / "+jobs.length); } };
  await Promise.all(Array.from({length:Math.min(12,jobs.length)},worker));
  if(!scope.siteId){ try{ const x=await exportExcel(true); if(x) zip.file("Site Photo Status "+stamp()+".xlsx",x); }catch(e){} }
  toast("Building ZIP…");
  const blob=await zip.generateAsync({type:"blob",compression:"STORE",streamFiles:true});
  const site=scope.siteId&&S.sites.find(s=>s.id===scope.siteId); const f=site&&scope.folderId&&(site.subfolders||[]).find(x=>x.id===scope.folderId);
  const name = site? safe(site.code+(f?" - "+f.name:" - "+site.name)) : "All Sites";
  await save(name+" Photos "+stamp()+".zip", blob);
  toast(n+" files"+(scope.siteId?"":" + Excel report")+" downloaded in "+Math.max(1,Math.round((Date.now()-t0)/1000))+" s"+(miss? " · "+miss+" could not be read and were skipped":""));
}
`;
app = app.slice(0, start) + fastZip + app.slice(end);
fs.writeFileSync(appPath, app);

let html = fs.readFileSync(htmlPath, 'utf8');
const label = '</svg>All photos (ZIP)</button>';
if (html.split(label).length - 1 === 1) html = html.replace(label, '</svg>Download all (ZIP + Excel)</button>');
else log('ZIP button label not found, kept as is');
fs.writeFileSync(htmlPath, html);
log('fast ZIP download applied');
