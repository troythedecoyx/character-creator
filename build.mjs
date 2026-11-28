// Copies the Stage's own character code into creator/lib so the character creator page draws employees
// exactly like the stream does. Run after changing employee.js, draw.js or lookOptions.mjs:
//   node creator/build.mjs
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
console.log('creator/lib updated');
