import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../public/soundfonts');
const outFile = path.join(outDir, 'GeneralUser-GS.sf2');
const url = 'https://raw.githubusercontent.com/mrbumpy409/GeneralUser-GS/main/GeneralUser-GS.sf2';

fs.mkdirSync(outDir, { recursive: true });
console.log('Downloading GeneralUser-GS.sf2 (~32MB)...');
const res = await fetch(url);
if (!res.ok) throw new Error(`HTTP ${res.status}`);
const buf = Buffer.from(await res.arrayBuffer());
fs.writeFileSync(outFile, buf);
console.log(`Saved ${outFile} (${(buf.length / 1024 / 1024).toFixed(2)} MB)`);
