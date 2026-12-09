/**
 * Runs last. Adds a "Site Certificate PPT" button (bottom-right) to the main app that opens /site-certificate.
 */
import fs from 'node:fs';
import path from 'node:path';

const p = path.join(process.cwd(), 'public', 'platform.html');
const log = (...a) => console.log('[site-cert-link]', ...a);
let html = fs.readFileSync(p, 'utf8');
if (html.includes('id="sc-ppt-link"')) { log('already applied'); process.exit(0); }
if (!html.includes('</body>')) { log('no </body> found. Stopping the build.'); process.exit(1); }
const btn = '<a id="sc-ppt-link" href="/site-certificate" style="position:fixed;right:14px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:900;background:#00a650;color:#fff;text-decoration:none;font:600 14px system-ui,sans-serif;padding:11px 15px;border-radius:24px;box-shadow:0 3px 10px rgba(0,0,0,.25)">📑 Site Certificate PPT</a>\n<a id="mat-link" href="/materials" style="position:fixed;right:14px;bottom:calc(64px + env(safe-area-inset-bottom));z-index:900;background:#1565c0;color:#fff;text-decoration:none;font:600 14px system-ui,sans-serif;padding:11px 15px;border-radius:24px;box-shadow:0 3px 10px rgba(0,0,0,.25)">📦 Material Reconciliation</a>\n';
html = html.replace('</body>', () => btn + '</body>');
fs.writeFileSync(p, html);
log('button added');
