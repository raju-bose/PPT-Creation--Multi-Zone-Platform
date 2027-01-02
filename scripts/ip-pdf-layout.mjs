// IP scheme slides laid out like the NRO IP scheme PDF (RJF264 RAS sample), for every PPT folder:
//  - header: Site Code | IP Range | Gateway | Subnet Mask (CCTV IP Range = the whole CCTV subnet)
//  - table:  Sr. No. | Item Description | IP Scheme (GW + n) | IP Address | Location, for main and CCTV networks
//  - fixed camera locations by camera count: 15 cameras = RJF264 RAS sheet, 19 cameras = UEF203 Sawaizpur sheet
// Runs after cctv-pages.mjs and ip-port-loc.mjs. Idempotent.
import fs from 'fs';
import { rep as arep, findAll } from './anchor.mjs';
const f = 'public/assets/app.js'; let s = fs.readFileSync(f, 'utf8');
if (s.includes('__ipPdfLayout')) { console.log('[ip-pdf-layout] already applied'); process.exit(0); }
const rep = (a, b, ex) => { s = arep(s, a, b, 'ip-pdf-layout', ex); };
const ctx = findAll(s, 'const {{a}}={{e}}.n===50?"main":"cctv",{{A}}={{s}}[{{a}}]||{},{{l}}={{s}}.rows.filter(');
if (ctx.length !== 1) { console.error('[ip-pdf-layout] IP scheme names not found'); process.exit(1); }
const ex = { a: ctx[0].names.a, A: ctx[0].names.A, l: ctx[0].names.l };
// header row: CCTV range = whole subnet
rep('rows:[["Site Code","IP Range","Gateway","Subnet Mask"],[{{t}}.code||"",{{R}},{{A}}.gw||"",{{A}}.mask||""]]',
  'rows:[["Site Code","IP Range","Gateway","Subnet Mask"],[{{t}}.code||"",__ipRange({{a}},{{R}},{{A}}),{{A}}.gw||"",{{A}}.mask||""]] /*__ipPdfLayout*/', ex);
// both tables in the PDF's five columns; CCTV rows get the network config (gateway) so GW + n is filled
rep('colW:({{a}}==="cctv"?[.6,2.1,1.1,1.6,1.6]:[.6,2.9,1.6,1.9])', 'colW:[.6,2.1,1.1,1.6,1.6]', ex);
rep('rows:{{a}}==="cctv"?__cctvIpRows({{N}},{{y}},{{r}},{{l}}):[["S.No","Device","IP Address","Port Location"]].concat({{N}}.map(({{O}},{{Y}})=>[{{y}}+{{Y}}+1,{{O}}.name||"",{{O}}.ip||"",{{O}}.port||{{os}}({{O}}.name)]))',
  'rows:{{a}}==="cctv"?__cctvIpRows({{N}},{{y}},{{A}},{{l}}):__mainIpRows({{N}},{{y}},{{A}},{{os}})', ex);
// camera location: fixed list when the site has 15 or 19 cameras
rep('cam?__cctvLoc(c):(c.port||"IT Rack")', 'cam?__camFixLoc(l,c):(c.port||"IT Rack")');
// photo slide captions location wise, as in the IP scheme PDF: "VF CCTV 1 – DU-2"
rep('build("11.1 CCTV Camera Installation",4,(c,i)=>"CCTV "+i);', 'build("11.1 CCTV Camera Installation",4,(c,i)=>__camCap(c,i,N));');
rep('build("11.3 M Seal of CCTV Camera Holder",4,(c,i)=>__cctvLabel(c,i));', 'build("11.3 M Seal of CCTV Camera Holder",4,(c,i)=>__camCap(c,i,N));');
rep('build("11.2 CCTV Views on BOS PC",2,(c,i)=>__cctvLabel(c,i)+(__cctvLoc(c)?" \\u2013 "+__cctvLoc(c):""));', 'build("11.2 CCTV Views on BOS PC",2,(c,i)=>__camCap(c,i,N));');
const lib = String.raw`
const __CAM_FIX={15:["DU-2","DU-1","Side Exit","Side Entry","Tank Area","Entry","Exit","DG AREA","DU-3","Sales Room Entry","Back Side Area","Fill Point Area","Tyre Inflator","Sales Room","IT Room"],
 19:["ENTRY","SIDE ENTRY","DU1 ENTRY SIDE","DU2 ENTRY SIDE","DU3 ENTRY SIDE","TANKS","FILL POINT","DG","STORE ENTRY","OFFICE","IT Room","STAFF ROOM","Back Side Building","DU3","DU2","DU1","TYRE INFLATER","SIDE EXIT","EXIT"]};
function __camCap(c,i,N){const own=String(c.loc||"").trim()||(/^\s*(VF|FX|DOME|DM|BULLET|PTZ)-\d+\s*$/i.test(c.port||"")?"":String(c.port||"").trim()),L=__CAM_FIX[N]||(N<=15?__CAM_FIX[15]:__CAM_FIX[19]),o=own||L[i-1]||__cctvLoc(c);return __cctvLabel(c,i)+(o?" \u2013 "+o:"")}
function __camFixLoc(l,c){const own=String(c.loc||"").trim()||(/^\s*(VF|FX|DOME|DM|BULLET|PTZ)-\d+\s*$/i.test(c.port||"")?"":String(c.port||"").trim());if(own)return own;const cams=l.filter(__cctvIsCam),L=__CAM_FIX[cams.length],k=cams.indexOf(c);return L&&k>=0?L[k]:__cctvLoc(c)}
function __ipRange(net,R,cfg){if(net!=="cctv")return R;const g=__ipNum(cfg.gw),m=__ipNum(cfg.mask);if(g==null||m==null)return R;const n=x=>[Math.floor(x/16777216)%256,Math.floor(x/65536)%256,Math.floor(x/256)%256,x%256].join(".");const sz=4294967296-m,b=g-g%sz;return n(b)+" - "+n(b+sz-1)}
function __mainIpRows(N,y,cfg,loc){const g=__ipNum(cfg.gw);return[["Sr. No.","Item Description","IP Scheme","IP Address","Location"]].concat(N.map((c,k)=>{const ip=__ipNum(c.ip);return[y+k+1,c.name||"",g!=null&&ip!=null?(ip===g?"GW":"GW + "+(ip-g)):"-",c.ip||"",c.port||loc(c.name)]}))}
`;
s = lib.trim() + '\n' + s;
fs.writeFileSync(f, s); console.log('[ip-pdf-layout] applied');
