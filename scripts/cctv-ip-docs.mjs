// "15.1 CCTV IP Details and Password": accept PDF, Excel and Word as well as photos; in the PPT every
// page / sheet fills the page (like the clearance-mail pages), with extra pages for more. Idempotent.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__cctvIpDocs')) { console.log('[cctv-ip-docs] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[cctv-ip-docs] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, () => b); };
rep(`"slots":[{"f":"15.1 CCTV IP Details","x":0.9883,"y":1.3933,"w":6.525,"h":5.045}]`,
    `"slots":[{"f":"15.1 CCTV IP Details","x":0.6944,"y":1.25,"w":7.1111,"h":8.9,"doc":true,"nb":1}]`);
rep(`const OFFICE_OK=["17 Clearance Mails",SERIAL_F,ANNEX_F];`,
    `const OFFICE_OK=["17 Clearance Mails",SERIAL_F,ANNEX_F,"15.1 CCTV IP Details"]; /*__cctvIpDocs*/`);
rep(`[SERIAL_F,ANNEX_F].forEach(t=>FINFO[t].opt=true);`, `[SERIAL_F,ANNEX_F,"15.1 CCTV IP Details"].forEach(t=>FINFO[t]&&(FINFO[t].opt=true));`);
rep(`s.doc? "CLEARANCE MAIL PENDING" :`, `s.doc? (s.f==="15.1 CCTV IP Details"?"CCTV IP DETAILS PENDING":"CLEARANCE MAIL PENDING") :`);
fs.writeFileSync(p, s); console.log('[cctv-ip-docs] applied');
