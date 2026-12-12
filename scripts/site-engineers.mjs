/**
 * Site-wise engineer access: the PPT team assigns engineer names to a site ("👷 Engineers" button in the site view).
 * The server then shows / allows that site only to those engineers (sites with nobody assigned stay open to all).
 */
import fs from 'node:fs';
import path from 'node:path';
const ap = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[site-engineers]', ...a);
let js = fs.readFileSync(ap, 'utf8');
if (js.includes('__setEng')) { log('already applied'); process.exit(0); }
const rep = (a, b) => { if (js.split(a).length !== 2) { log('anchor not found exactly once:', a.slice(0, 60)); process.exit(1); } js = js.replace(a, () => b); };
rep(`🧾 Material Balance Sheet</a>'+'<button class="btn" data-act="mat-req"`,
  `🧾 Material Balance Sheet</a>'+(S.canEdit?'<button class="btn" type="button" onclick="__setEng(\\''+site.id+'\\')" title="Only these engineers can see and upload to this site">👷 '+(site.engineers?('Engineers: '+String(site.engineers).replace(/[<>&"']/g,'')):'Assign engineers')+'</button>':'')+'<button class="btn" data-act="mat-req"`);
rep('async function call(action,payload){', `window.__setEng=async function(id){
  const site=(S.sites||[]).find(x=>x.id===id); if(!site) return;
  const v=prompt('Engineers for '+(site.code||'')+' '+(site.name||'')+'\\n\\nType the names engineers use to sign in, separated by commas (e.g. Suresh Patil, Amit Das).\\nOnly these engineers will see this site and can upload photos to it.\\nLeave empty to open the site to all engineers.', site.engineers||'');
  if(v==null) return;
  try{ const r=await call('setEngineers',{id:id,engineers:v}); site.engineers=r.engineers||''; renderAll(); alert(site.engineers?'Saved. Site '+(site.code||'')+' is now only for: '+site.engineers:'Saved. Site '+(site.code||'')+' is open to all engineers.'); }
  catch(e){ alert('Could not save: '+e.message); }
};
async function call(action,payload){`);
fs.writeFileSync(ap, js);
log('applied');
