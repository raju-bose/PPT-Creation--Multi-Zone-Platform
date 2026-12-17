// PPT page 3.1 M Store Devices: with no photo, the page says "M STORE DEVICE IS NOT AVAILABLE"
// (was "MATERIAL NOT DELIVERED"). Idempotent.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('"M STORE DEVICE"')) { console.log('[mstore-na] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[mstore-na] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, () => b); };
rep(`{"k":"t","t":"MATERIAL","x":3.7483,"y":4.4601,"w":1.0039,"h":0.2367,"s":17.0,"c":"009E47","tw":1.0039,"ph":0}`,
    `{"k":"t","t":"M STORE DEVICE","x":3.37,"y":4.4601,"w":1.76,"h":0.2367,"s":17.0,"c":"009E47","tw":1.76,"ph":0}`);
rep(`{"k":"t","t":"NOT DELIVERED","x":3.4683,"y":4.7434,"w":1.5596,"h":0.2367,"s":17.0,"c":"009E47","tw":1.5596,"ph":0}`,
    `{"k":"t","t":"IS NOT AVAILABLE","x":3.24,"y":4.7434,"w":2.02,"h":0.2367,"s":17.0,"c":"009E47","tw":2.02,"ph":0}`);
fs.writeFileSync(p, s); console.log('[mstore-na] applied');
