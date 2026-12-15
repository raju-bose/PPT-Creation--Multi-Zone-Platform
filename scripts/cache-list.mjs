/**
 * Instant re-open (back button, reload, app switch): the last site list is kept on the phone (localStorage, per signed-in
 * user and page) and shown at once; the server is then asked only "anything new since this version?" and sends the
 * full list just when something changed. Cleared on sign-out.
 */
import fs from 'node:fs';
import path from 'node:path';
const p = path.join(process.cwd(), 'public', 'assets', 'app.js');
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__cacheList')) { console.log('[cache-list] already applied'); process.exit(0); }
const rep = (a, b) => { if (!s.includes(a)) { console.log('[cache-list] anchor not found:', a.slice(0, 60)); process.exit(1); } s = s.replace(a, b); };
rep('async function refresh(full){\n  if(S.refreshing) return; S.refreshing=true;',
`/*__cacheList*/const LC_KEY=()=>"ppt-list-cache:"+location.pathname;
function lcClear(){ try{ for(const k of Object.keys(localStorage)) if(k.startsWith("ppt-list-cache:")) localStorage.removeItem(k); }catch(e){} }
function lcLoad(){
  if(S.__lcTried||S.ver!=null||S.loaded.sites) return; S.__lcTried=1;
  try{ const c=JSON.parse(localStorage.getItem(LC_KEY())||"null");
    if(!c||!c.r||!c.u||c.u!==S.myName||Date.now()-c.t>3*864e5) return;
    const r=c.r; S.sites=(r.sites||[]).map(mapSite); S.photos=(r.photos||[]).map(mapPhoto); S.ver=r.ver; S.dbState="ok";
    S.loaded.sites=S.loaded.photos=true; S.__lcUsed=1; renderAll();
  }catch(e){ S.ver=null; }
}
function lcSave(r){ try{ if(r&&!r.same&&r.me) localStorage.setItem(LC_KEY(),JSON.stringify({u:r.me,t:Date.now(),r:{sites:r.sites,photos:r.photos,ver:r.ver}})); }catch(e){} }
async function refresh(full){
  if(S.refreshing) return; lcLoad(); S.refreshing=true;`);
rep('const r=await call("list", (full||S.ver==null)? {} : {since:S.ver});', 'const __lcf=S.__lcUsed; S.__lcUsed=0; const r=await call("list", ((full&&!__lcf)||S.ver==null)? {} : {since:S.ver});');
rep('    S.ver=r.ver; S.dbState="ok";', '    lcSave(r); S.ver=r.ver; S.dbState="ok";');
rep('function signOut(msg){\n', 'function signOut(msg){\n  lcClear();\n');
fs.writeFileSync(p, s);
console.log('[cache-list] site list cached on the device');
