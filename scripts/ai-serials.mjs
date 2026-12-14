// PPT device tables: serial numbers that the AI read from label photos fill the
// Make / Model / Serial cells automatically when the Excel has no value for that device.
import fs from "fs";
const F = "public/assets/app.js";
let s = fs.readFileSync(F, "utf8");
if (s.includes("__aiSerials")) process.exit(0);
const rep = (a, b) => { if (!s.includes(a)) throw new Error("ai-serials: anchor not found: " + a.slice(0, 60)); s = s.replace(a, b); };
rep("async function load(site){\n  const key=fileKey(site); const cur=store[site.id];",
`/* __aiSerials */
const AIS=[[/\\bipc\\b|industrial pc/i,"IPC"],[/\\bfcc\\b|forecourt/i,"FCC"],[/\\bnvr\\b/i,"NVR"],[/router/i,"Router"],[/\\bpoe\\b/i,"POE Switch"],[/\\bams\\b/i,"AMS"],[/hooter/i,"Hooter"],
  [/\\bl2\\b.*?(\\d)/i,"L2 Switch N"],[/\\bhdd\\b.*?(\\d)?/i,"HDD N"],[/\\bopt\\b.*?(\\d)/i,"OPT N"],[/interstitial.*?(\\d)/i,"Interstitial Sensor N"],[/sensor.*tank.*?(\\d)|tank.*?(\\d).*sump/i,"Tank Sump Sensor N"],
  [/sensor.*\\bdu\\b.*?(\\d)|\\bdu\\b.*?(\\d).*sump/i,"DU Sump Sensor N"],[/\\batg\\b/i,"ATG"],[/eps/i,"EPS Base Controller"]];
function aiName(folder,dev){ for(const t of [String(folder||""),String(dev||"")]) for(const [re,n] of AIS){ const m=t.match(re); if(m){ const k=(m[1]||m[2]||"1"); return n.replace("N",k); } } return String(dev||folder||""); }
function aiRows(site){ const byId={}; (site.subfolders||[]).forEach(f=>byId[f.id]=f.name);
  return photosOf(site.id).filter(p=>p.serial&&p.serial.serial).map(p=>({folder:byId[p.folderId]||"",r:p.serial})); }
const aiKey=site=>aiRows(site).map(x=>x.r.serial).join(",");
function pxAi(site,D){ const rows=aiRows(site); if(!rows.length) return D;
  D=D||{devices:[],cams:[]}; D.devices=D.devices||[]; D.cams=D.cams||[]; D.ai=0;
  rows.forEach(({folder,r})=>{ const name=aiName(folder,r.device), key=nk(name); const cur=D.devices.find(x=>x.key===key);
    if(cur){ if(!cur.serial){ cur.serial=r.serial; cur.make=cur.make||r.make||""; cur.model=cur.model||r.model||""; D.ai++; } else if(!String(cur.serial).toUpperCase().includes(String(r.serial).toUpperCase()) && /sensor|hdd/i.test(name)) { cur.serial+=" / "+r.serial; D.ai++; } }
    else { D.devices.push({name,key,make:r.make||"",model:r.model||"",serial:r.serial,ip:"",date:"",ai:true}); D.ai++; } });
  return D; }
async function load(site){
  const key=fileKey(site)+"#"+aiKey(site); const cur=store[site.id];`);
rep("  if(!key){ st.data=null; return null; }", "  if(!fileKey(site)){ st.data=pxAi(site,null); return st.data; }");
rep("    st.data=D; st.files=names; st.loading=null; return D;", "    D=pxAi(site,D); st.data=D; st.files=names; st.loading=null; return D;");
// The cache key above now includes the AI serials, so the checks that decide whether to re-read the Excel must use
// the same key. Otherwise opening a site re-reads and redraws without end and the page stops responding.
rep("function variant(V,site,opts){\n  const key=fileKey(site);", "function variant(V,site,opts){\n  const key=fileKey(site)+\"#\"+aiKey(site);");
rep("if(!st || st.key!==fileKey(site) || st.data===undefined)", "if(!st || st.key!==fileKey(site)+\"#\"+aiKey(site) || st.data===undefined)");
fs.writeFileSync(F, s);
