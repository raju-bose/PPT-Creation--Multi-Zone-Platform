// Anchors for patches that run on the minified app.js.
// The minifier picks short names (a, Tn, w0 ...) from the whole file, so any change anywhere in the
// front end can rename them. Write an anchor with {{x}} where a minified name stands; the same {{x}}
// twice must be the same name. find() returns the names it matched, fill() puts them into new code.
const ID = '[A-Za-z_$][\\w$]*';
const esc = s => s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');

export function pattern(tpl) {
  const names = [];
  let re = '';
  let last = 0;
  for (const m of tpl.matchAll(/\{\{(\w+)\}\}/g)) {
    re += esc(tpl.slice(last, m.index));
    const k = names.indexOf(m[1]);
    if (k >= 0) re += '\\k<' + m[1] + '>';
    else { names.push(m[1]); re += '(?<' + m[1] + '>' + ID + ')'; }
    last = m.index + m[0].length;
  }
  re += esc(tpl.slice(last));
  return new RegExp('(?<![\\w$])' + re, 'g');
}

// every match of tpl in s: [{index, text, names}]
export function findAll(s, tpl) {
  return [...s.matchAll(pattern(tpl))].map(m => ({ index: m.index, text: m[0], names: { ...m.groups } }));
}

export function fill(tpl, names) {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in names)) throw new Error('no name for {{' + k + '}}');
    return names[k];
  });
}

// replace the one match of tpl in s with fill(to, names + extra); stop the build when it is not found exactly once
export function rep(s, tpl, to, tag, extra = {}) {
  const all = findAll(s, tpl);
  if (all.length !== 1) {
    console.error('[' + tag + '] anchor found ' + all.length + ' times: ' + tpl.slice(0, 70));
    process.exit(1);
  }
  const { index, text, names } = all[0];
  return s.slice(0, index) + fill(to, { ...extra, ...names }) + s.slice(index + text.length);
}

// the minified name of a function, read from a call with a fixed text: probe(s,'{{f}}("photoUrls"','f')
export function probe(s, tpl, key, tag) {
  const got = new Set(findAll(s, tpl).map(m => m.names[key]));
  if (got.size !== 1) {
    console.error('[' + tag + '] name for {{' + key + '}} not found once: ' + [...got].join(','));
    process.exit(1);
  }
  return [...got][0];
}
