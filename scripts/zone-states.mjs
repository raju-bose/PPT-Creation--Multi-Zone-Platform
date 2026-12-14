// Site folder form: North Zone states were missing (the list only had East states), and a new site created
// under "All zones" was always filed as East. Now the State list shows both zones in groups, the current zone
// first, and the site's zone is set from the state picked (create and edit). Marker __zoneStates.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__zoneStates')) { console.log('[zone-states] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[zone-states] anchor not found once: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, b); };
const north = ['Punjab', 'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir', 'Ladakh', 'Rajasthan', 'Uttar Pradesh', 'Uttarakhand', 'Delhi', 'Chandigarh', 'Madhya Pradesh'];
const east = ['Odisha', 'West Bengal', 'Bihar', 'Jharkhand', 'Assam', 'Meghalaya', 'Tripura', 'Arunachal Pradesh', 'Nagaland', 'Manipur', 'Mizoram', 'Sikkim'];
rep('const STATES = ["Odisha","West Bengal","Bihar","Jharkhand","Assam","Meghalaya","Tripura","Arunachal Pradesh","Nagaland","Manipur","Mizoram","Sikkim","Other"];',
  `/*__zoneStates*/const ZONE_STATES={north:${JSON.stringify(north)},east:${JSON.stringify(east)}};
const STATES = ZONE_STATES.north.concat(ZONE_STATES.east,["Other"]);
function zoneForState(st){ for(const z in ZONE_STATES) if(ZONE_STATES[z].indexOf(st)>=0) return z; return ""; }
function stateOpts(sel){ const zs=(S.region==="east")?["east","north"]:["north","east"]; const L={north:"North Zone",east:"East Zone"};
  const o=x=>'<option'+(x===sel?' selected':'')+'>'+esc(x)+'</option>';
  return (sel?'':'<option value="" selected disabled>— select state —</option>')+zs.map(z=>'<optgroup label="'+L[z]+'">'+ZONE_STATES[z].map(o).join("")+'</optgroup>').join("")+o("Other")+((sel&&STATES.indexOf(sel)<0)?o(sel):""); }`);
rep(`<select id="m-state" name="state">'+STATES.map(s=>'<option>'+s+'</option>').join("")`, `<select id="m-state" name="state" required>'+stateOpts("")`);
rep(`STATES.map(x=>'<option'+(x===site.state?' selected':'')+'>'+x+'</option>').join("")`, `stateOpts(site.state||"")`);
rep(`if(action==='createSite'){ body.site=body.site||{}; if(!body.site.region){ body.site.region=(S.region==='all'?'east':S.region); } }`,
  `if(action==='createSite'||action==='updateSite'){ body.site=body.site||{}; const zz=(typeof zoneForState==='function')?zoneForState(body.site.state):''; if(zz) body.site.region=zz; else if(!body.site.region&&action==='createSite'){ body.site.region=(S.region==='all'?'east':S.region); } }`);
fs.writeFileSync(p, s);
console.log('[zone-states] North + East states in the site form; zone follows the state');
