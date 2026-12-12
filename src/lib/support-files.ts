import * as XLSX from 'xlsx';

/** Turns a file attached in PPT Support into Gemini parts: images and PDFs go inline, Office files as extracted text. */
export const MAX_FILE_BYTES = 3 * 1024 * 1024;
const MAX_TEXT = 60000;

const xmlText = (xml: string) => xml
  .replace(/<\/(w:p|a:p)>/g, '\n').replace(/<(w:tab|w:br|a:br)\b[^>]*\/>/g, ' ')
  .replace(/<[^>]+>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
  .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

function zipEntries(buf: Buffer) {
  const z: any = XLSX.CFB.read(buf, { type: 'buffer' });
  return (z.FullPaths as string[]).map((p, i) => ({ path: p.replace(/^Root Entry\//, '').replace(/^\//, ''), file: z.FileIndex[i] }));
}
const entryText = (e: any) => Buffer.from(e.file.content || []).toString('utf8');

function docxText(buf: Buffer) {
  const es = zipEntries(buf);
  const main = es.find((e) => /(^|\/)word\/document\.xml$/.test(e.path));
  if (!main) throw new Error('not a .docx file');
  return xmlText(entryText(main));
}

function pptxText(buf: Buffer) {
  const n = (p: string) => parseInt(p.match(/(\d+)\.xml$/)?.[1] || '0', 10);
  const es = zipEntries(buf);
  const slides = es.filter((e) => /(^|\/)ppt\/slides\/slide\d+\.xml$/.test(e.path)).sort((a, b) => n(a.path) - n(b.path));
  if (!slides.length) throw new Error('not a .pptx file');
  const notes = new Map(es.filter((e) => /notesSlide\d+\.xml$/.test(e.path)).map((e) => [n(e.path), xmlText(entryText(e))]));
  return slides.map((s) => {
    const k = n(s.path); const nt = notes.get(k);
    return `--- Slide ${k} ---\n${xmlText(entryText(s))}${nt ? `\n(Notes: ${nt})` : ''}`;
  }).join('\n\n');
}

function sheetText(buf: Buffer) {
  const wb = XLSX.read(buf, { type: 'buffer' });
  return wb.SheetNames.map((nm) => `--- Sheet: ${nm} ---\n${XLSX.utils.sheet_to_csv(wb.Sheets[nm], { blankrows: false })}`).join('\n\n');
}

export function fileParts(f: any): any[] {
  const name = String(f?.name || 'file').slice(0, 120);
  const data = String(f?.data || '');
  const buf = Buffer.from(data, 'base64');
  if (!buf.length) return [];
  if (buf.length > MAX_FILE_BYTES) throw new Error(`"${name}" is larger than 3 MB.`);
  const ext = (name.split('.').pop() || '').toLowerCase();
  const type = String(f?.type || '');
  if (/^image\/(png|jpe?g|webp|heic|heif)$/.test(type)) return [{ text: `[Attached image: ${name}]` }, { inlineData: { mimeType: type, data } }];
  if (ext === 'pdf' || type === 'application/pdf') return [{ text: `[Attached PDF: ${name}]` }, { inlineData: { mimeType: 'application/pdf', data } }];
  let text: string;
  try {
    if (ext === 'docx') text = docxText(buf);
    else if (ext === 'pptx') text = pptxText(buf);
    else if (['xlsx', 'xls', 'xlsm', 'csv'].includes(ext)) text = sheetText(buf);
    else if (ext === 'txt') text = buf.toString('utf8');
    else throw new Error('unsupported');
  } catch (e: any) {
    if (String(e?.message) === 'unsupported' || ext === 'doc' || ext === 'ppt')
      throw new Error(`"${name}": this file type is not supported. Use PDF, Word (.docx), Excel (.xlsx/.xls/.csv), PowerPoint (.pptx) or an image.`);
    throw new Error(`Could not read "${name}". Is the file damaged?`);
  }
  const cut = text.length > MAX_TEXT;
  return [{ text: `[Attached file: ${name} — extracted content${cut ? ' (first part only)' : ''}]\n${text.slice(0, MAX_TEXT)}\n[End of ${name}]` }];
}
