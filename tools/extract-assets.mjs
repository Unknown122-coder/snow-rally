// One-time: unpack the pictures, models and fonts that are embedded in the kit's finished game.
// Usage: node tools/extract-assets.mjs <path to finished-game.html> [output folder]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const [source, out = 'public/media'] = process.argv.slice(2);
if (!source) {
  console.error('Usage: node tools/extract-assets.mjs <finished-game.html> [output folder]');
  process.exit(1);
}

const SKIP = new Set(['race.bin']); // the recorded race of the kit's film mode
const html = await readFile(source, 'utf8');
const start = html.indexOf('window.ASSETS = {');
if (start < 0) throw new Error('No window.ASSETS block found');

await mkdir(out, { recursive: true });
const entry = /"([\w.-]+)"\s*:\s*"data:([^;,"]+);base64,([A-Za-z0-9+/=]+)"/g;
entry.lastIndex = start;
let total = 0;
for (let m; (m = entry.exec(html)); ) {
  const [, name, type, data] = m;
  if (SKIP.has(name)) continue;
  const file = path.basename(type === 'font/ttf' ? `${name}.ttf` : name);
  const bytes = Buffer.from(data, 'base64');
  await writeFile(path.join(out, file), bytes);
  total += bytes.length;
  console.log(file.padEnd(22), `${Math.round(bytes.length / 1024)} KB`);
}
console.log('total'.padEnd(22), `${(total / 1048576).toFixed(1)} MB`);
