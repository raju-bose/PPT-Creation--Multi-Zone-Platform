// A site counts as "Completed" once at least 98% of its required folders have photos. Idempotent.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__done98')) { console.log('[complete-98] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[complete-98] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, () => b); };
rep(`const status = total && done===total ? "Completed"`, `const status = total && done*100>=total*98 /*__done98*/ ? "Completed"`);
fs.writeFileSync(p, s); console.log('[complete-98] applied');
