// Turns the Device Make/Model master Excel into public/materials/device-master.json,
// which the Material Reconciliation page (/materials) uses for its Make and Model lists.
// Run after the master sheet changes:  node scripts/device-master-import.mjs [path/to/master.xlsx]
import fs from 'node:fs';
import XLSX from 'xlsx';

const src = process.argv[2] || 'data/device-make-model-master.xlsx';
const wb = XLSX.read(fs.readFileSync(src), { type: 'buffer' });
const a = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
const clean = (v) => String(v ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
const h = a.findIndex((r) => r.some((c) => /model\s*name/i.test(clean(c))));
if (h < 0) throw new Error('No "Model Name" header row found in ' + src);
const H = a[h].map((c) => clean(c).toLowerCase());
const ix = (re) => H.findIndex((x) => re.test(x));
const c = { model: ix(/model/), oem: ix(/oem|make/), dev: ix(/^device/), sub: ix(/sub\s*device/) };

const byKey = new Map();
for (const r of a.slice(h + 1)) {
  const oem = clean(r[c.oem]).toUpperCase();
  let dev = clean(r[c.dev]);
  let sub = clean(r[c.sub]);
  if (!dev) [dev, sub] = [sub, ''];
  if (sub.toUpperCase() === dev.toUpperCase() || sub.toUpperCase() === oem) sub = '';
  // A row without a model name (e.g. a monitor) uses its device name as the model, like the KMS/AMS rows do.
  const model = clean(r[c.model]) || dev.toUpperCase();
  if (!oem || !model) continue;
  const key = oem + '|' + model.toUpperCase();
  const had = byKey.get(key);
  if (!had) byKey.set(key, { make: oem, model, device: dev, sub });
  else {
    // The same model listed twice (e.g. "L2 - 1" and "L2 - 2"): keep one entry, join the sub types.
    if (dev && had.device.toUpperCase() !== dev.toUpperCase()) had.device += ' / ' + dev;
    if (sub && !had.sub.split(' / ').includes(sub)) had.sub = had.sub ? had.sub + ' / ' + sub : sub;
  }
}
// devices added by hand (not in the master Excel): kept on every re-import
const EXTRA = [{ make: 'INNOTRONIX', model: 'ILT-JIOBP-MASTER V2', device: 'EPS - Controller Unit', sub: 'Master (Innotronix Labs & Trading Pvt. Ltd., Pune)' }];
for (const e of EXTRA) if (!byKey.has(e.make + '|' + e.model.toUpperCase())) byKey.set(e.make + '|' + e.model.toUpperCase(), e);
const devices = [...byKey.values()];
devices.sort((x, y) => x.make.localeCompare(y.make) || x.model.localeCompare(y.model));
const out = { source: src.split('/').pop(), updated: new Date().toISOString().slice(0, 10), cols: ['make', 'model', 'device', 'sub'], devices };
fs.writeFileSync('public/materials/device-master.json', JSON.stringify(out).replace(/\},\{/g, '},\n{') + '\n');
console.log(devices.length + ' devices, ' + new Set(devices.map((d) => d.make)).size + ' makes → public/materials/device-master.json');
