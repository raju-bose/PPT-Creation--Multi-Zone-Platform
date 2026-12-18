// Correction: main IP scheme (12.) lists only the main network devices - no OPT, EPS display or VSAT rows.
import fs from 'fs';
const f='public/assets/app.js';let s=fs.readFileSync(f,'utf8');
if(s.includes('/*ipMainFilter*/')){console.log('[ip-main-filter] already applied');process.exit(0)}
const a='l=s.rows.filter(C=>C.net===a&&(C.ip||C.name))';
if(s.split(a).length!==2){console.error('[ip-main-filter] anchor missing');process.exit(1)}
s=s.replace(a,'l=s.rows.filter(C=>C.net===a&&(C.ip||C.name)&&!(a==="main"&&/*ipMainFilter*/(/^\\s*(OPT|VSAT)\\b/i.test(C.name||"")||/^\\s*EPS\\b.*\\bdisplay\\b/i.test(C.name||""))))');
fs.writeFileSync(f,s);console.log('[ip-main-filter] applied');
