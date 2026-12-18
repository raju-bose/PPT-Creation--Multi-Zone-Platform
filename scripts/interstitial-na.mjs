// Correction: an empty Interstitial sensor slot shows "INTERSTITIAL NOT APPLICABLE" instead of PHOTO PENDING.
import fs from 'fs';
const f='public/assets/app.js';let s=fs.readFileSync(f,'utf8');
if(s.includes('INTERSTITIAL NOT APPLICABLE')){console.log('[interstitial-na] already applied');process.exit(0)}
const a='m.kind==="cover"?"COVER PHOTO":"PHOTO PENDING",R.f)';
if(s.split(a).length!==2){console.error('[interstitial-na] anchor missing');process.exit(1)}
s=s.replace(a,'m.kind==="cover"?"COVER PHOTO":/interstitial/i.test(R.f)?"INTERSTITIAL NOT APPLICABLE":"PHOTO PENDING",R.f)');
fs.writeFileSync(f,s);console.log('[interstitial-na] applied');
