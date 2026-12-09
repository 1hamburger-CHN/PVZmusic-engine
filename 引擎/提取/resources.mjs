// Build IMAGE_* id -> file map from properties/resources.xml (SetDefaults path/idprefix),
// with a fallback search of reanim/ and images/ for ids the manifest doesn't list.
// usage: node resources.mjs <game_pak dir> <out.json>
import fs from 'node:fs';
import path from 'node:path';

const [, , root, out] = process.argv;
const xml = fs.readFileSync(path.join(root, 'properties/resources.xml'), 'latin1');
const files = new Map(); // lower-case relative path without extension -> actual relative path (with ext)
function walk(dir) {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = dir ? dir + '/' + e.name : e.name;
    if (e.isDirectory()) walk(rel);
    else if (/\.(png|jpg|gif)$/i.test(e.name)) {
      const key = rel.replace(/\.(png|jpg|gif)$/i, '').toLowerCase();
      if (!files.has(key) || /\.png$/i.test(rel) === false) files.set(key, rel); // prefer jpg as base (png may be its alpha)
    }
  }
}
walk('');
const resolveFile = (p) => {
  const key = p.replace(/\\/g, '/').toLowerCase();
  const base = files.get(key);
  if (!base) return null;
  const r = { file: base };
  if (/\.jpg$/i.test(base)) {
    const dir = path.posix.dirname(key), name = path.posix.basename(key);
    const alpha = files.get(dir + '/_' + name) || files.get(dir + '/' + name + '_');
    if (alpha) r.alpha = alpha;
  }
  return r;
};
const map = {};
let pathDef = '', prefix = '';
const re = /<SetDefaults\s+path="([^"]*)"\s+idprefix="([^"]*)"\s*\/>|<Image\s+([^>]*?)\/?>/g;
let m;
while ((m = re.exec(xml))) {
  if (m[1] !== undefined) { pathDef = m[1]; prefix = m[2]; continue; }
  const attrs = Object.fromEntries([...m[3].matchAll(/(\w+)="([^"]*)"/g)].map((a) => [a[1], a[2]]));
  if (!attrs.id || !attrs.path) continue;
  const id = attrs.id.startsWith(prefix) ? attrs.id : prefix + attrs.id;
  const rel = (pathDef ? pathDef + '/' : '') + attrs.path;
  const r = resolveFile(rel);
  if (r) {
    if (attrs.rows) r.rows = +attrs.rows;
    if (attrs.cols) r.cols = +attrs.cols;
    map[id] = r;
  }
}
// fallback for reanim part ids not in the manifest
for (const f of fs.readdirSync(path.join(root, 'reanim'))) {
  const id = 'IMAGE_REANIM_' + f.replace(/\.(png|jpg)$/i, '').toUpperCase();
  if (!map[id]) { const r = resolveFile('reanim/' + f.replace(/\.(png|jpg)$/i, '')); if (r) map[id] = r; }
}
fs.writeFileSync(out, JSON.stringify(map, null, 1));
console.log(Object.keys(map).length, 'image ids');
