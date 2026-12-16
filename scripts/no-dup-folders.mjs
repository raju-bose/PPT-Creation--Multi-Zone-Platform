// "01 Site Front with Signboard" and "03.3 Jio Air Fiber" are not PPT template folders, so the
// "missing template subfolders" check never saw them as present and added them again on every site open.
// Also compare by the folder's own name, so a folder that is already there is never added twice.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__noDupFolders')) { console.log('[no-dup-folders] already applied'); process.exit(0); }
const a = 'const nr=new Set(site.nr||[]); return foldersFor(layoutOf(site)).filter(n=>!have.has(tplName(n))&&!nr.has(tplName(n))); }';
if (s.split(a).length !== 2) { console.log('[no-dup-folders] anchor not found. Stopping the build.'); process.exit(1); }
s = s.replace(a, '/*__noDupFolders*/const nr=new Set(site.nr||[]), raw=new Set((site.subfolders||[]).map(f=>normF(f.name))); return foldersFor(layoutOf(site)).filter(n=>!raw.has(normF(n))&&!have.has(tplName(n))&&!nr.has(tplName(n))&&!nr.has(n)); }');
fs.writeFileSync(p, s);
console.log('[no-dup-folders] folders already present are not added again');
