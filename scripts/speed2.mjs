/**
 * Runs last. Speed fixes for the platform page:
 *  - the 20-second refresh redraws the page only when the data, role or connection state changed
 *    (before, it rebuilt every card and reloaded every thumbnail each time)
 *  - the work-status timer redraws every 5 minutes instead of every 30 seconds
 *  - the Excel/ZIP helper libraries load when the browser is idle, not 2.5 s after opening
 */
import fs from 'node:fs';
import path from 'node:path';

const p = path.join(process.cwd(), 'public', 'assets', 'app.js');
let s = fs.readFileSync(p, 'utf8');
if (s.includes('/*speed2*/')) { console.log('speed2: already applied'); process.exit(0); }
const swap = (a, b) => { if (!s.includes(a)) throw new Error('speed2: anchor not found: ' + a.slice(0, 60)); s = s.replace(a, b); };
swap('if(!r.same){ S.sites=', '/*speed2*/if(!r.same){ S.__chg=1; S.sites=');
swap('S.loaded.sites=S.loaded.photos=true; renderAll(); drawUserMenu();',
  'const __k=S.dbState+"|"+S.canEdit+"|"+S.viewOnly; const __first=!S.loaded.sites;\n  S.loaded.sites=S.loaded.photos=true; if(__first||S.__chg||S.__k!==__k){ S.__chg=0; S.__k=__k; renderAll(); } drawUserMenu();');
swap('if(++wkTick%30===0)renderAll()', 'if(++wkTick%300===0)renderAll()');
swap('setTimeout(()=>{ zipLib(LIB.zip,"JSZip").catch(()=>{}); zipLib(LIB.xlsx,"XLSX").catch(()=>{}); },2500);',
  'setTimeout(()=>{ const go=()=>{ zipLib(LIB.zip,"JSZip").catch(()=>{}); zipLib(LIB.xlsx,"XLSX").catch(()=>{}); }; if(window.requestIdleCallback) requestIdleCallback(go,{timeout:30000}); else go(); },15000);');
fs.writeFileSync(p, s);
console.log('speed2: applied');
