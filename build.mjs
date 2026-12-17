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
copy(path.join(stage, 'richText.js'), 'richText.js');   // speech bubbles with emotes (employee3d.js uses it)
// the 3D (PS1) employee the stream draws, and three.js for it
const three = path.join(here, '..', 'app', 'node_modules', 'three', 'build');
copy(path.join(three, 'three.module.js'), 'three.module.js');
copy(path.join(three, 'three.core.js'), 'three.core.js');
copy(path.join(stage, 'three', 'employee3d.js'), 'employee3d.js', (s) => s
  .replace("'../../../node_modules/three/build/three.module.js'", "'./three.module.js'")
  .replace("from '../draw.js'", "from './draw.js'").replace("from '../employee.js'", "from './employee.js'").replace("from '../richText.js'", "from './richText.js'"));
console.log('creator/lib updated');
