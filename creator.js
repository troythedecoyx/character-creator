// Character creator: the same drawing code as the stream (lib/ is copied from app/src/stage by build.mjs),
// so the preview is exactly what shows in the lobby. Builds the !look / !pronouns chat commands.
import { PIXI, C } from './lib/draw.js';
import { drawEmployee3d as drawEmployee } from './lib/employee3d.js';   // the same 3D employee as the stream
import { HAIR_STYLES, HAIR_COLORS, SKINS, TOPS, BOTTOMS, SHIRT_COLORS, EXTRAS, PRONOUNS } from './lib/lookOptions.mjs';

const $ = (id) => document.getElementById(id);
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

// ---------- state: only what the viewer picked; undefined = Random (from the username); nothing picked = uniform ----------
let pick = {};
let pose = 'front', walking = false;

// ---------- form ----------
const RAND = '__rand__';
const SKIN_NAMES = ['Lightest', 'Light', 'Medium', 'Tan', 'Brown', 'Deep'];
const groups = {
  hair: { items: HAIR_STYLES.map((v) => [v, v]) },
  hairColor: { swatch: true, items: Object.entries(HAIR_COLORS).map(([k, c]) => [k, k, c]) },
  skin: { swatch: true, items: SKINS.map((c, i) => [i + 1, SKIN_NAMES[i], c]) },
  top: { items: TOPS.map((v) => [v, v]) },
  tie: { items: [[true, 'On'], [false, 'Off']] },
  shirt: { swatch: true, items: Object.entries(SHIRT_COLORS).map(([k, c]) => [k, k, c]) },
  bottom: { items: BOTTOMS.map((v) => [v, v]) },
  pronouns: { none: 'None', items: PRONOUNS.map((v) => [v, v]) },
  extras: { multi: true, items: EXTRAS.map((v) => [v, v]) },
};
const buttons = {};
for (const [key, gdef] of Object.entries(groups)) {
  const row = document.querySelector(`[data-key="${key}"]`);
  const list = [];
  const add = (value, text, color) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.value = String(value);
    if (color != null && value !== RAND) {
      b.className = 'sw';
      b.style.background = hex(color);
      b.title = text;
      b.setAttribute('aria-label', `${text}`);
    } else {
      b.className = value === RAND ? 'chip rand' : 'chip';
      b.textContent = text;
    }
    b.addEventListener('click', () => choose(key, value));
    row.appendChild(b);
    list.push([value, b]);
  };
  add(RAND, gdef.none ?? 'Random');
  for (const [value, text, color] of gdef.items) add(value, text, gdef.swatch ? color : null);
  buttons[key] = list;
}

function choose(key, value) {
  if (key === 'extras') {
    if (value === RAND) delete pick.extras;
    else {
      const cur = new Set(pick.extras ?? []);
      cur.has(value) ? cur.delete(value) : cur.add(value);
      pick.extras = [...cur];
    }
  } else if (value === RAND) delete pick[key];
  else pick[key] = value;
  refresh(true);
}

function syncButtons() {
  for (const [key, list] of Object.entries(buttons)) {
    for (const [value, b] of list) {
      let on;
      if (key === 'extras') on = value === RAND ? pick.extras == null : (pick.extras ?? []).includes(value);
      else on = value === RAND ? pick[key] == null : pick[key] === value;
      b.setAttribute('aria-pressed', String(on));
    }
  }
}

// ---------- commands (in the words the chat parser understands) ----------
function commands() {
  const p = [];
  if (pick.hair) p.push(`hair ${pick.hair}`);
  if (pick.hairColor) p.push(`hair ${pick.hairColor}`);
  if (pick.skin) p.push(`skin ${pick.skin}`);
  if (pick.top) p.push(`top ${pick.top}`);
  if (pick.shirt) p.push(`shirt ${pick.shirt}`);
  if (pick.tie != null) p.push(`tie ${pick.tie ? 'on' : 'off'}`);
  if (pick.bottom) p.push(`bottom ${pick.bottom}`);
  if (pick.extras) { p.push('extras none'); for (const x of pick.extras) p.push(`add ${x}`); }
  return {
    look: p.length ? `!look ${p.join(' ')}` : '!look reset',
    pronouns: pick.pronouns ? `!pronouns ${pick.pronouns}` : '',
  };
}

// ---------- preview (PixiJS, same renderer as the stream) ----------
await Promise.all([document.fonts.load('400 40px "Audiowide"'), document.fonts.load('800 40px "Exo 2"'), document.fonts.load('900 40px "Exo 2"')]).catch(() => {});
const app = new PIXI.Application();
await app.init({ width: 400, height: 440, background: C.purple, antialias: true, resolution: Math.min(2, window.devicePixelRatio || 1), autoDensity: true });
$('stage').appendChild(app.canvas);
// a strip of the lobby: back wall and the checker floor
const room = app.stage.addChild(new PIXI.Graphics());
room.rect(0, 0, 400, 300).fill(0x2a2846);
room.rect(0, 296, 400, 6).fill(C.purpleLight);
for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) {
  room.rect(c * 50 - (r % 2) * 25, 302 + r * 36, 50, 36).fill((r + c) % 2 ? 0xe3ddff : 0xf4f2ff);
}
let emp = null;
function rebuild() {
  if (emp) emp.destroy({ children: true });
  const name = ($('name').value.trim() || 'NewHire_42').slice(0, 25);
  emp = drawEmployee(name, { role: $('role').value, look: lookForPreview() });
  emp.position.set(200, 372);
  emp.scale.set(1.75);
  emp.setPose(pose, 1);
  app.stage.addChild(emp);
}
const lookForPreview = () => ({ ...pick });
app.ticker.add((t) => emp?.step(t.deltaMS / 1000, walking));

function refresh(celebrate = false) {
  syncButtons();
  const { look, pronouns } = commands();
  $('lookCmd').textContent = look;
  $('pronCmd').textContent = pronouns;
  $('pronCmd').hidden = !pronouns;
  $('cmdHint').textContent = Object.keys(pick).filter((k) => k !== 'pronouns').length
    ? 'Send it in Troy\'s chat. Your character changes on stream with a little spin.'
    : 'Nothing picked yet: this is the standard company uniform.';
  if (emp && celebrate) emp.setLook(lookForPreview()); else rebuild();
  $('toast').textContent = '';
}

// ---------- controls ----------
document.querySelectorAll('[data-pose]').forEach((b) => b.addEventListener('click', () => {
  pose = b.dataset.pose;
  $('poseLabel').textContent = b.textContent;
  emp.setPose(pose, 1);
}));
$('walk').addEventListener('click', () => { walking = !walking; $('walk').setAttribute('aria-pressed', String(walking)); $('walk').textContent = walking ? 'Stop' : 'Walk'; });
$('name').addEventListener('input', () => rebuild());
$('role').addEventListener('change', () => rebuild());
$('reset').addEventListener('click', () => { pick = {}; refresh(); });
$('copy').addEventListener('click', async () => {
  const { look, pronouns } = commands();
  const text = pronouns ? `${look}\n${pronouns}` : look;
  try {
    await navigator.clipboard.writeText(pronouns ? look : text);
    $('toast').textContent = pronouns ? 'Copied the !look command. Send it, then copy and send the !pronouns line too.' : 'Copied. Paste it in chat.';
  } catch {
    const r = document.createRange();
    r.selectNodeContents($('lookCmd'));
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    $('toast').textContent = 'Selected. Press Ctrl+C (or long-press and copy).';
  }
});
// clicking the pronouns line copies it
$('pronCmd').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('pronCmd').textContent); $('toast').textContent = 'Copied the !pronouns command.'; } catch {}
});

// opens with nothing picked: the preview shows the company uniform everyone starts in
refresh();
