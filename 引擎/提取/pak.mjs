// PopCap main.pak reader: whole file XOR 0xF7, header 0xBAC04AC0 + version,
// then entries {flags u8, nameLen u8, name, size u32, filetime u64} until flags & 0x80,
// then the file bodies in entry order.
// usage: node pak.mjs <main.pak> list [filter]
//        node pak.mjs <main.pak> extract <outDir> <regex>
import fs from 'node:fs';
import path from 'node:path';

const [, , pakPath, cmd = 'list', a1 = '', a2 = ''] = process.argv;
const buf = fs.readFileSync(pakPath);
for (let i = 0; i < buf.length; i++) buf[i] ^= 0xf7;

let p = 0;
const magic = buf.readUInt32LE(p); p += 4;
const version = buf.readUInt32LE(p); p += 4;
if (magic !== 0xbac04ac0) throw new Error('bad magic ' + magic.toString(16));
const entries = [];
for (;;) {
  const flags = buf[p++];
  if (flags & 0x80) break;
  const n = buf[p++];
  const name = buf.subarray(p, p + n).toString('latin1'); p += n;
  const size = buf.readUInt32LE(p); p += 4;
  p += 8; // FILETIME
  entries.push({ name, size });
}
let off = p;
for (const e of entries) { e.offset = off; off += e.size; }
if (off !== buf.length) console.error(`warning: data ends at ${off}, file is ${buf.length}`);

if (cmd === 'list') {
  const re = a1 ? new RegExp(a1, 'i') : null;
  for (const e of entries) if (!re || re.test(e.name)) console.log(String(e.size).padStart(10), e.name);
  console.error(`${entries.length} entries, version ${version}`);
} else if (cmd === 'extract') {
  const re = new RegExp(a2, 'i');
  let n = 0;
  for (const e of entries) {
    if (!re.test(e.name)) continue;
    const out = path.join(a1, ...e.name.split(/[\\/]/));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, buf.subarray(e.offset, e.offset + e.size));
    n++;
  }
  console.log(`extracted ${n} files to ${a1}`);
}
