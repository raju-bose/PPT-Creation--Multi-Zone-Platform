// Shows "Site certification done" with the mail date in a site folder's header.
// Data: public/site-certificate/certified.json (RO code -> date), built from the site certification mails.
// app.js is minified by this point, so the site header is found with a pattern.
import fs from 'fs';
const f = 'public/assets/app.js';
let s = fs.readFileSync(f, 'utf8');
if (s.includes('__SCERT')) { console.log('site-cert-badge: already applied'); process.exit(0); }
const re = /(font-size:\.7em;color:var\(--ink-2\)">'\+\w+\((\w+)\.code\)\+)(["'])<\/span><br>\3/g;
const hits = s.match(re) || [];
if (hits.length !== 1) { console.error('site-cert-badge: site header found ' + hits.length + ' times, expected 1'); process.exit(1); }
s = s.replace(re, (_, pre, v, q) => pre + q + '</span>' + q + '+window.__scBadge(' + v + '.code)+' + q + '<br>' + q);
s += '\n;window.__SCERT={};window.__scBadge=function(c){var m=String(c||"").toUpperCase().match(/[A-Z]{3}\\d{3}/),x=m&&window.__SCERT[m[0]];if(!x)return"";var d=x.date.split("-").reverse().join("-");return\' <span title="From the site certification mail of \'+d+\'" style="font-size:.5em;vertical-align:middle;background:#e8f5e9;color:#1b5e20;border:1px solid #66bb6a;border-radius:12px;padding:2px 8px;font-family:system-ui,sans-serif">\\u2705 Site certification done \\u00b7 \'+d+\'</span>\'};fetch("/site-certificate/certified.json",{cache:"no-cache"}).then(function(r){return r.ok?r.json():null}).then(function(j){if(j&&j.sites)window.__SCERT=j.sites}).catch(function(){});\n';
fs.writeFileSync(f, s);
console.log('site-cert-badge: added');
