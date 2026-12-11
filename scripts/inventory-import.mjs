// Turns the East Region NRO Site inventory Excel into public/materials/inventory.json for the
// Material Reconciliation page (/materials).  Run after the sheet changes:
//   node scripts/inventory-import.mjs [path/to/inventory.xlsx]
import fs from 'node:fs';
import XLSX from 'xlsx';

const src = process.argv[2] || 'data/east-region-nro-site-inventory.xlsx';
const wb = XLSX.read(fs.readFileSync(src), { type: 'buffer', cellDates: true });
const a = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true });
const clean = (v) => String(v ?? '').replace(/ /g, ' ').trim();
const fmt = (v) => {
  if (v instanceof Date) {
    const d = new Date(v.getTime() + 12 * 3600e3); // SheetJS dates can sit a few seconds before midnight
    return [d.getUTCDate(), d.getUTCMonth() + 1].map((x) => String(x).padStart(2, '0')).join('-') + '-' + d.getUTCFullYear();
  }
  return clean(v);
};
const h = a.findIndex((r) => r.some((c) => /ro\s*code/i.test(clean(c))));
const H = a[h].map((c) => clean(c).toLowerCase());
const ix = (re) => H.findIndex((x) => re.test(x));
const want = [/^state/, /ro\s*code/, /ro\s*name/, /otp\s*status/, /otp\s*date/, /ro\s*type/, /material\s*desc/, /mat\w*\s*code/, /^make/, /^model/, /serial/, /^ip/, /install/, /^project/, /^region/];
const cols = want.map(ix);
if (cols.some((c) => c < 0)) throw new Error('Missing column(s): ' + want.filter((_, i) => cols[i] < 0).join(', '));
const rows = a.slice(h + 1)
  .filter((r) => { const d = clean(r[cols[6]]); return d && d !== '#N/A'; })
  .map((r) => cols.map((c) => fmt(r[c])));
const out = { cols: ['State', 'RO Code', 'RO Name', 'OTP Status', 'OTP Date', 'RO Type', 'Material Description', 'Material Code', 'Make', 'Model', 'Serial No', 'IP address', 'Installation Status', 'Project', 'Region'], rows };
fs.writeFileSync('public/materials/inventory.json', JSON.stringify(out));
console.log(rows.length + ' rows → public/materials/inventory.json');
