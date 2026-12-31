// New folders (created from 31 Dec 2026 IST): photos are locked until the site's Material Reconciliation and
// IP Scheme are saved. The server refuses the upload ("PHOTO LOCKED: ..."); this adds the pop-ups.
import fs from 'fs';
const f = 'public/assets/app.js';
let s = fs.readFileSync(f, 'utf8');
if (s.includes('__photoGate')) { console.log('photo-gate: already added'); process.exit(0); }
s += '\n;' + String.raw`(function(){/* __photoGate */
function esc(t){return String(t==null?"":t).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]})}
function miss(v){return [!v.mat&&"Material Reconciliation",!v.ip&&"IP Scheme"].filter(Boolean).join(" and ")}
function box(id,html){var o=document.getElementById(id);if(o)o.remove();var n=document.createElement("div");n.id=id;
 n.style.cssText="position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:100002;max-width:min(94vw,640px);background:#fff8e1;border:2px solid #f9a825;color:#5d4037;border-radius:12px;padding:12px 16px;font:13px system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.25)";
 n.innerHTML=html+"<div style=\"margin-top:8px;display:flex;gap:8px;flex-wrap:wrap\"><a href=\"/materials/\" style=\"padding:4px 12px;border-radius:8px;border:1px solid #2e7d32;background:#e8f5e9;color:#1b5e20;text-decoration:none\">\uD83D\uDCE6 Material Reconciliation</a><button type=\"button\" style=\"padding:4px 12px;border-radius:8px;border:1px solid #f9a825;background:#fff;cursor:pointer\">OK</button></div>";
 n.querySelector("button").onclick=function(){n.remove()};document.body.appendChild(n)}
var gate=null;
function load(){return fetch("/api/app",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({action:"photoGate"})}).then(function(r){return r.json()}).then(function(j){gate=j&&j.ok?j.sites:null;return gate}).catch(function(){return null})}
function notice(L){L=(L||[]).filter(function(v){return v.locked});if(!L.length)return;
 box("pg-notice","<b>\uD83D\uDD12 "+L.length+" new folder"+(L.length>1?"s":"")+" cannot take photos yet</b><div style=\"margin:4px 0\">Fill and save the Material Reconciliation and the IP Scheme first. Photos can be uploaded into the subfolders only after both are saved:</div><ul style=\"margin:4px 0 0 18px;padding:0;max-height:160px;overflow:auto\">"+L.slice(0,20).map(function(v){return "<li><b>"+esc(v.code)+"</b> "+esc(v.name)+" \u2013 missing "+esc(miss(v))+"</li>"}).join("")+"</ul>")}
var of=window.fetch;window.fetch=function(u,o){var p=of.apply(this,arguments);var body=o&&typeof o.body==="string"?o.body:"";
 if(String(u).indexOf("/api/app")<0||!body)return p;
 return p.then(function(r){r.clone().json().then(function(j){
  if(j&&!j.ok&&/^PHOTO LOCKED:/.test(String(j.error||""))){box("pg-block","<b>\u26D4 Photo upload locked</b><div style=\"margin:6px 0\">"+esc(String(j.error).replace(/^PHOTO LOCKED:\s*/,""))+"</div>")}
  else if(j&&j.ok&&body.indexOf("\"createSite\"")>=0&&j.site){box("pg-new","<b>\uD83D\uDCC1 Folder "+esc(j.site.code)+" created</b><div style=\"margin:6px 0\">Before anyone uploads photos into its subfolders, fill and save the <b>Material Reconciliation</b> and the <b>IP Scheme</b> for this site. Uploads stay locked until both are saved.</div>");gate=null}
 }).catch(function(){});return r})};
setTimeout(function(){load().then(notice)},4000);
})();` + '\n';
fs.writeFileSync(f, s);
console.log('photo-gate: added');
