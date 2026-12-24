// Copies the Stage's own character code into creator/lib so the character creator page draws employees
// exactly like the stream does. Run after changing employee.js, draw.js, lookOptions.mjs or creator.js:
//   node creator/build.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const stage = path.join(here, '..', 'app', 'src', 'stage');
const lib = path.join(here, 'lib');
fs.mkdirSync(lib, { recursive: true });

const copy = (from, to, fix = (s) => s) => fs.writeFileSync(path.join(lib, to), fix(fs.readFileSync(from, 'utf8')));
copy(path.join(here, '..', 'app', 'node_modules', 'pixi.js', 'dist', 'pixi.min.mjs'), 'pixi.min.mjs');
copy(path.join(stage, 'draw.js'), 'draw.js', (s) => s.replace("'../../node_modules/pixi.js/dist/pixi.min.mjs'", "'./pixi.min.mjs'"));
copy(path.join(stage, 'employee.js'), 'employee.js');
copy(path.join(stage, 'lookOptions.mjs'), 'lookOptions.mjs');
copy(path.join(stage, 'richText.js'), 'richText.js');   // speech bubbles with emotes (employee3d.js uses it)
// the 3D (PS1) employee the stream draws, and three.js for it
const three = path.join(here, '..', 'app', 'node_modules', 'three', 'build');
copy(path.join(three, 'three.module.js'), 'three.module.js');
copy(path.join(three, 'three.core.js'), 'three.core.js');
copy(path.join(stage, 'three', 'employee3d.js'), 'employee3d.js', (s) => s
  .replace("'../../../node_modules/three/build/three.module.js'", "'./three.module.js'")
  .replace("from '../draw.js'", "from './draw.js'").replace("from '../employee.js'", "from './employee.js'").replace("from '../richText.js'", "from './richText.js'"));
// every script's address carries a version made from its contents, so a browser that saved an older copy fetches the new one
// (Troy's browser ran the new page with the old script, 2026-12-24)
const v = (f) => `./${f}?v=${crypto.createHash('sha1').update(fs.readFileSync(path.join(here, f), 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 8)}`;
const files = ['creator.js', ...fs.readdirSync(lib).sort().map((f) => `lib/${f}`)];
const map = `<script type="importmap">${JSON.stringify({ imports: Object.fromEntries(files.map((f) => [`./${f}`, v(f)])) })}</script>\n<script type="module">import './creator.js';</script>`;
const page = path.join(here, 'index.html'), html = fs.readFileSync(page, 'utf8');
const out = html.replace(/(<script type="importmap">[^]*?<\/script>\s*<script type="module">[^]*?<\/script>|<script type="module" src="creator\.js"><\/script>)/, () => map);
if (!out.includes(map)) throw new Error('index.html: no place for the scripts');
fs.writeFileSync(page, out);
console.log('creator/lib updated, scripts stamped');
