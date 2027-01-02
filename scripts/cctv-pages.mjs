// Correction batch 2b: CCTV installation photos (4/page, CCTV 1..N), camera views (2/page, in CCTV-sheet order with
// type + location) and the CCTV IP scheme table (Item Description, GW + n, IP, Location) built from the site's CCTV sheet.
import fs from 'fs';
import {rep as arep,findAll} from './anchor.mjs';
const f='public/assets/app.js';let s=fs.readFileSync(f,'utf8');
if(s.includes('__cctvPages')){console.log('[cctv-pages] already applied');process.exit(0)}
const rep=(a,b)=>{s=arep(s,a,b,'cctv-pages')};
rep('const {{f}}=new Set(({{t}}.np||[]).map(Number));{{d}}.pages.forEach({{m}}=>{','const {{f}}=new Set(({{t}}.np||[]).map(Number));__cctvPages({{d}}.pages,{{t}}).forEach({{m}}=>{');
// a (network), r (sorted IP numbers) and l (rows) are the names in the enclosing IP-scheme function
{const ctx=findAll(s,'const {{a}}={{e}}.n===50?"main":"cctv",{{A}}={{s}}[{{a}}]||{},{{l}}={{s}}.rows.filter(');
 const ctx2=findAll(s,',{{r}}={{l}}.map({{C}}=>{{ip}}({{C}}.ip)).filter({{C}}=>{{C}}!==null).sort(');
 if(ctx.length!==1||ctx2.length!==1||ctx2[0].names.l!==ctx[0].names.l){console.error('[cctv-pages] IP scheme names not found');process.exit(1)}
 const ex={a:ctx[0].names.a,l:ctx[0].names.l,r:ctx2[0].names.r};
 s=arep(s,'colW:[.6,2.9,1.6,1.9].map({{O}}=>{{O}}*{{x}}/7),rh:.3,size:10,rows:[["S.No","Device","IP Address","Port Location"]].concat({{N}}.map(({{O}},{{Y}})=>[{{y}}+{{Y}}+1,{{O}}.name||"",{{O}}.ip||"",{{O}}.port||{{os}}({{O}}.name)]))',
 'colW:({{a}}==="cctv"?[.6,2.1,1.1,1.6,1.6]:[.6,2.9,1.6,1.9]).map({{O}}=>{{O}}*{{x}}/7),rh:.3,size:10,rows:{{a}}==="cctv"?__cctvIpRows({{N}},{{y}},{{r}},{{l}}):[["S.No","Device","IP Address","Port Location"]].concat({{N}}.map(({{O}},{{Y}})=>[{{y}}+{{Y}}+1,{{O}}.name||"",{{O}}.ip||"",{{O}}.port||{{os}}({{O}}.name)]))','cctv-pages',ex)}
const lib=String.raw`
function __cctvCams(t){const r=(t&&t.ipScheme&&Array.isArray(t.ipScheme.rows))?t.ipScheme.rows:[],c=r.filter(c=>c.net==="cctv"&&/^\s*camera\b/i.test(c.name||""));if(c.length)return c;
 const f=[];((t&&t.subfolders)||[]).forEach(x=>{const m=String(x.name||"").match(/^11\.2\s+(?:(BULLET|VF|DOME|FX)\s+)?CCTV\s+(\d+)\s*$/i);if(m)f.push({n:+m[2],name:"",model:"",_ab:(m[1]||"").toUpperCase()})});return f.sort((a,b)=>a.n-b.n)}
function __cctvAbbr(m){const x=typeof __camType=="function"?__camType(m):"";return/VERIFOCAL/.test(x)?"VF":/DOME/.test(x)?"DOME":/FIXED/.test(x)?"FX":""}
function __cctvIsCam(c){const n=String(c.name||"");return/cam|dome|bullet|varifocal|ptz|fisheye/i.test(n)&&!/nvr|recorder|hdd|hard dis|switch|poe|monitor|holder|bracket|junction|mount/i.test(n)}
function __cctvLoc(c){const t=String(c.name||"").trim(),a=t.replace(/^.*?\b\d+\s*MP\b[\s\-:]*/i,"");return(a!==t?a:t.replace(/^(?:ip\s*)?(?:cctv|camera|cam)\s*[-:\u2013\u2014]?\s*\d*\s*[-:]?\s*/i,"")).trim()||t}
function __cctvLabel(c,i){const a=c._ab!==undefined?c._ab:__cctvAbbr(c.model);return(a?a+" ":"")+"CCTV "+i}
function __ipNum(ip){const p=String(ip||"").trim().split(".").map(Number);return p.length===4&&p.every(x=>x>=0&&x<=255)?((p[0]*256+p[1])*256+p[2])*256+p[3]:null}
function __cctvIpRows(N,y,r,l){const g=__ipNum(r.gw);let ci=0;l.slice(0,y).forEach(c=>{__cctvIsCam(c)&&ci++});
 return[["Sr. No.","Item Description","IP Scheme","IP Address","Location"]].concat(N.map((c,k)=>{const cam=__cctvIsCam(c),ip=__ipNum(c.ip);let d;if(cam){ci++;d=__cctvLabel(c,ci)}else d=/nvr/i.test(c.name||"")&&typeof __nvrType=="function"?__nvrType(c.model):c.name||"";
  return[y+k+1,d,g!=null&&ip!=null?"GW + "+(ip-g):"-",c.ip||"",cam?__cctvLoc(c):(c.port||"IT Rack")]}))}
function __cctvPages(pages,t){try{const cams=__cctvCams(t),N=cams.length;if(!N)return pages;const J=x=>JSON.parse(JSON.stringify(x));
 const build=(folder,per,lab)=>{const idx=[];pages.forEach((p,i)=>{(p.slots||[]).some(z=>z.f===folder)&&idx.push(i)});if(!idx.length)return;const tpl=pages[idx[0]],n0=tpl.n,out=[];
  for(let k=0;k*per<N;k++){const g=J(tpl),cnt=Math.min(per,N-k*per,g.slots.length);g.n=n0+k*.01;g.slots=g.slots.slice(0,cnt);
   g.els=g.els.filter(e=>e.cap===undefined||e.cap<cnt);g.els.forEach(e=>{if(e.cap!==undefined){const i=k*per+e.cap+1;e.t=lab(cams[i-1],i);if(e.al!=="c"){e.w=Math.max(e.w,Math.min(6.2,e.t.length*.12));}e.tw=Math.min(6.2,e.t.length*(e.s||14)/14*.1)}});out.push(g)}
  pages=pages.filter((p,i)=>!idx.includes(i)||i===idx[0]);const at=pages.indexOf(tpl);pages.splice(at,1,...out)};
 build("11.1 CCTV Camera Installation",4,(c,i)=>"CCTV "+i);
 build("11.3 M Seal of CCTV Camera Holder",4,(c,i)=>__cctvLabel(c,i));
 build("11.2 CCTV Views on BOS PC",2,(c,i)=>__cctvLabel(c,i)+(__cctvLoc(c)?" \u2013 "+__cctvLoc(c):""));
 return pages}catch(e){console.warn("cctvPages",e);return pages}}
`;
s=lib.trim()+'\n'+s;
fs.writeFileSync(f,s);console.log('[cctv-pages] applied');
