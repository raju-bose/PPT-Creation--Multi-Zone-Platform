/**
 * Runs last in the front end build. Replaces the dashboard "All photos (ZIP)" download with a fast one:
 *   - one API call gets short-lived direct links for all files (photoUrls), instead of one base64 call per photo
 *   - files are fetched straight from storage, 24 at a time, with one retry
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
const ZIP_LIBS={};
function zipLib(src,name){ if(window[name]) return Promise.resolve();
  return ZIP_LIBS[src]||(ZIP_LIBS[src]=new Promise((res,rej)=>{ const s=document.createElement("script"); s.src=src; s.async=true;
    s.onload=()=>res(); s.onerror=()=>{ delete ZIP_LIBS[src]; s.remove(); rej(new Error("Could not load a helper library. Check the internet connection.")); }; document.head.appendChild(s); })); }
/* load the ZIP and Excel helpers in the background, so a click starts downloading at once */
setTimeout(()=>{ zipLib(LIB.zip,"JSZip").catch(()=>{}); zipLib(LIB.xlsx,"XLSX").catch(()=>{}); },2500);
async function exportZip(scope){
  const t0=Date.now();
  try{ await zipLib(LIB.zip,"JSZip"); }catch(e){ toast(e.message); return; }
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
  const urls={}, parts=[];
  for(let i=0;i<jobs.length;i+=1000) parts.push(jobs.slice(i,i+1000).map(j=>j.id));
  await Promise.all(parts.map(ids=>call('photoUrls',{fileIds:ids}).then(r=>Object.assign(urls,r.urls||{})).catch(()=>{ /* falls back to one call per file */ })));
  // the Excel report is built while the photos download
  const xl = scope.siteId? null : zipLib(LIB.xlsx,"XLSX").then(()=>exportExcel(true)).catch(()=>null);
  const zip=new window.JSZip(); let n=0, miss=0, next=0;
  const one=async j=>{
    for(let a=0;;a++){ try{
      if(urls[j.id]){ const r=await fetch(urls[j.id]); if(!r.ok) throw new Error(r.status); return await r.arrayBuffer(); }
      return await fetchBlob(j.id);
    }catch(e){ if(a>=1) throw e; } }
  };
  const worker=async()=>{ while(next<jobs.length){ const j=jobs[next++];
    try{ zip.file(j.path, await one(j), {binary:true}); n++; }catch(e){ miss++; }
    if((n+miss)%25===0) toast("Downloading files: "+(n+miss)+" / "+jobs.length); } };
  await Promise.all(Array.from({length:Math.min(24,jobs.length)},worker));
  if(xl){ const x=await xl; if(x) zip.file("Site Photo Status "+stamp()+".xlsx",x); }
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
