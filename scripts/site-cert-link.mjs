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
const btn = '<a id="sc-ppt-link" href="/site-certificate" style="position:fixed;right:14px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:900;background:#00a650;color:#fff;text-decoration:none;font:600 14px system-ui,sans-serif;padding:11px 15px;border-radius:24px;box-shadow:0 3px 10px rgba(0,0,0,.25)">📑 Site Certificate PPT</a>\n';
html = html.replace('</body>', () => btn + '</body>');
fs.writeFileSync(p, html);
log('button added');

// Material Reconciliation link in the top bar (next to PPT Projects), on both dashboards
const ap = path.join(process.cwd(), 'public', 'assets', 'app.js');
let js = fs.readFileSync(ap, 'utf8');
const anchor = "+'</div>';";
const tail = "Augmentation →</a>')" + anchor;
if (js.includes('id="mat-link"')) log('top-bar link already applied');
else if (js.split(tail).length !== 2) { log('top-bar anchor not found exactly once. Stopping the build.'); process.exit(1); }
else {
  js = js.replace(tail, () => "Augmentation →</a>')+'<a class=\"zb-prj\" id=\"mat-link\" href=\"/materials\" style=\"border-color:#64b5f6;color:#90caf9\">📦 Material Reconciliation →</a>'" + anchor);
  fs.writeFileSync(ap, js);
  log('top-bar Material Reconciliation link added');
}

// Clearance Mails link right after the Material Reconciliation link (added separately so it applies even when mat-link already exists)
{
  let j2 = fs.readFileSync(ap, 'utf8');
  const mat = "📦 Material Reconciliation →</a>'";
  if (j2.includes('href="/clearance"')) log('clearance link already applied');
  else if (j2.split(mat).length < 2) log('clearance link: Material Reconciliation link not found, skipped');
  else {
    j2 = j2.split(mat).join(mat + "+'<a class=\"zb-prj\" id=\"clr-link\" href=\"/clearance\" style=\"margin-left:6px;border-color:#ffb74d;color:#ffcc80\">📨 Clearance with Email Automation →</a>'");
    fs.writeFileSync(ap, j2);
    log('top-bar Clearance Mails link added');
  }
}
