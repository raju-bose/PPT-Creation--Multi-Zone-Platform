// Correction: CCTV item description by type (NN Ch. NVR / FIXED / VERIFOCAL / DOME CAMERA) in inventory summary + consolidated table.
import fs from 'fs';
import {rep as arep} from './anchor.mjs';
const f='public/assets/app.js';let s=fs.readFileSync(f,'utf8');
if(s.includes('__camType')){console.log('[cctv-item-desc] already applied');process.exit(0)}
const rep=(a,b)=>{s=arep(s,a,b,'cctv-item-desc')};
rep('{{l}}="NVR",{{z}}&&(','{{l}}=__nvrType({{z}}&&{{z}}.model),{{z}}&&(');
rep('{{l}}={{g}}?"IP CAMERA":"-"','{{l}}={{g}}?__camType({{g}}.model):"-"');
rep('item:"CCTV IP Camera",make:{{J}}.make','item:__camType({{J}}.model),make:{{J}}.make');
s='function __camType(m){m=String(m||"").toUpperCase();if(!m||m==="-")return"IP CAMERA";if(/-(VC|DA|DS|VS|DC)\\d|DOME/.test(m))return"DOME CAMERA";if(/-T[A-Z]\\d+Z|VF|VARIFOCAL|VERIFOCAL|\\dZL/.test(m))return"VERIFOCAL CAMERA";return"FIXED CAMERA"}function __nvrType(m){const x=String(m||"").toUpperCase().match(/4K\\d(\\d\\d)\\d|UNR-\\d(\\d\\d)\\d/);const c=x&&(x[1]||x[2]);return c&&+c>=4&&+c<=128?(+c)+" Ch. NVR":"NVR"}\n'+s;
fs.writeFileSync(f,s);console.log('[cctv-item-desc] applied');
