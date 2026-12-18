// Correction batch 1: cover owner/history = Raju Bose, single OPT/EPS make, drop 14.1 serial-docs page.
import fs from 'fs';
const f='public/assets/app.js';let s=fs.readFileSync(f,'utf8');
if(s.includes('/*corr1*/')){console.log('[corr1] already applied');process.exit(0)}
const rep=(a,b,all)=>{if(!s.includes(a)){console.error('[corr1] anchor missing: '+a.slice(0,60));process.exit(1)}s=all?s.split(a).join(b):s.replace(a,b)};
rep('t:"Pooja Chougule"','t:"Raju Bose"',true);
rep('{k:"t",t:"-",x:3.1266,y:2.0413,w:.051,','{k:"t",t:"Raju Bose",x:3.1266,y:2.0413,w:.75,');
rep('h===52&&a.push(Tn(52.5,"14","DEVICE SERIAL NUMBERS","Device Serial No. Documents","14.1",de)),','');
rep('else if(r.k==="text"){const l=r.valign==="middle";',
 'else if(r.k==="text"){/*corr1*/{const _t=String(r.text??"");const _M=/^\\s*(Invenco|Galler|Gilbarco|Relcon Systems|Relcon|Wayne|Tokheim|Midco|Relson Systems|Accolade|Innotronix|LMD Hitech India(?:\\(Galler\\))?)(\\s*\\/\\s*[A-Za-z][\\w .()&-]*)+\\s*$/;const _m=_t.match(_M);if(_m)r.text=_m[1];if(_t==="04 Aug 2026"||_t==="18 Dec 2026"){const _d=new Date();r.text=String(_d.getDate()).padStart(2,"0")+" "+_d.toLocaleString("en-GB",{month:"short"})+" "+_d.getFullYear()}}const l=r.valign==="middle";');
fs.writeFileSync(f,s);console.log('[corr1] applied');
