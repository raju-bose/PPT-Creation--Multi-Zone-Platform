// Correction batch 1: cover owner/history = Raju Bose, single OPT/EPS make, drop 14.1 serial-docs page.
import fs from 'fs';
const f='public/assets/app.js';let s=fs.readFileSync(f,'utf8');
if(s.includes('/*corr1*/')){console.log('[corr1] already applied');process.exit(0)}
const rep=(a,b,all)=>{if(!s.includes(a)){console.error('[corr1] anchor missing: '+a.slice(0,60));process.exit(1)}s=all?s.split(a).join(b):s.replace(a,b)};
rep('t:"Pooja Chougule"','t:"Raju Bose"',true);
rep('{k:"t",t:"-",x:3.1266,y:2.0413,w:.051,','{k:"t",t:"Raju Bose",x:3.1266,y:2.0413,w:.75,');
{const _d='h===52&&a.push(Tn(52.5,"14","DEVICE SERIAL NUMBERS","Device Serial No. Documents","14.1",de)),';if(s.includes(_d))s=s.replace(_d,'');else console.log('[corr1] device-serial slide already absent, skipped')}
{const _re=/else if\(([A-Za-z_$][\w$]*)\.k==="text"\)\{const ([A-Za-z_$][\w$]*)=\1\.valign==="middle";/;const _x=s.match(_re);if(!_x){console.error('[corr1] anchor missing: text valign');process.exit(1)}const _v=_x[1];const _b='/*corr1*/{const _t=String(r.text??"");const _M=/^\\s*(Invenco|Galler|Gilbarco|Relcon Systems|Relcon|Wayne|Tokheim|Midco|Relson Systems|Accolade|Innotronix|LMD Hitech India(?:\\(Galler\\))?)(\\s*\\/\\s*[A-Za-z][\\w .()&-]*)+\\s*$/;const _m=_t.match(_M);if(_m)r.text=_m[1];if(_t==="04 Aug 2026"||_t==="18 Dec 2026"){const _d=new Date();r.text=String(_d.getDate()).padStart(2,"0")+" "+_d.toLocaleString("en-GB",{month:"short"})+" "+_d.getFullYear()}}'.replace(/\br\.text\b/g,_v+'.text');s=s.replace(_re,()=>'else if('+_v+'.k==="text"){'+_b+'const '+_x[2]+'='+_v+'.valign==="middle";')}
fs.writeFileSync(f,s);console.log('[corr1] applied');
