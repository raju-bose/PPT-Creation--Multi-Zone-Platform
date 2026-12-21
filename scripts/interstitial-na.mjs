// Correction: an empty Interstitial sensor slot shows "INTERSTITIAL NOT APPLICABLE" instead of PHOTO PENDING.
import fs from 'fs';
import {rep} from './anchor.mjs';
const f='public/assets/app.js';let s=fs.readFileSync(f,'utf8');
if(s.includes('INTERSTITIAL NOT APPLICABLE')){console.log('[interstitial-na] already applied');process.exit(0)}
s=rep(s,'{{m}}.kind==="cover"?"COVER PHOTO":"PHOTO PENDING",{{R}}.f)','{{m}}.kind==="cover"?"COVER PHOTO":/interstitial/i.test({{R}}.f)?"INTERSTITIAL NOT APPLICABLE":"PHOTO PENDING",{{R}}.f)','interstitial-na');
fs.writeFileSync(f,s);console.log('[interstitial-na] applied');
