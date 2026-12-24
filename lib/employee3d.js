// The employee in 3D, PS1 style (Troy, 2026-11-28, from his reference: "low poly ~300 triangles, flat
// shading; 64-pixel textures painted by code; render small with no smoothing; snap vertices to a grid,
// dither the colours"). Same interface as drawEmployee() in employee.js, so the crowd, the intern and the VIP
// desks use it unchanged: setPose, step, setBubble, react, setLook, setLookUp, setDrowsy, setTagVisible,
// setTagAbove, bubble/bubbleBase, and things hung on it (a carried stack of TPS reports) are Pixi children.
//
//   - geometry: ~20 boxes (~250 triangles): box head, tapered box torso, upper arm / forearm / hand and
//     thigh / shin / shoe on joints (shoulder, elbow, hip, knee) in a relaxed A-pose, hair from boxes
//   - detail lives in 64 x 64 textures painted per person from their !look (resolveLook, every option):
//     the face (eyes, brows, smile, glasses, freckles, Security shades), the shirt front (collar, buttons,
//     lanyard, ID badge, belt; tie / blouse / sweater / hoodie variants), cuffs, trouser creases, shoe soles,
//     hair strands; a little noise on every surface
//   - each character renders at LOW_W x LOW_H with no smoothing, vertices snapped to that pixel grid (the
//     PS1 wobble when they move), then the picture is dithered (4x4 Bayer), its colours reduced, given a
//     1-pixel ink outline, and shown scaled up with hard pixel edges
//
// One shared WebGL renderer draws everyone (browsers allow ~16 WebGL contexts); each employee has its own small
// scene and canvas, redrawn only when something about them changes, so a still crowd costs nothing.
import * as THREE from './three.module.js';
import { PIXI, C, label, bubble as bubbleShape } from './draw.js';
import { layoutRich, hasEmotes } from './richText.js';
import { resolveLook, ceoLook, BUBBLE_Y } from './employee.js';

const W = 190, H = 280, LOOK_Y = 92;               // the character's view, in stage px
const SCREEN_PX = 2;                                // every PS1 pixel is exactly this many stage px, near or far
const PIX = 1.8;                                    // one PS1 pixel = this many stage px (fine enough that faces read at stream size)
const LOW_W = Math.round(W / PIX), LOW_H = Math.round(H / PIX);
const TILT = Math.atan(120 / 500);                  // the camera looks down this much (as the other 3D views)
const HEAD_Y = -127;                                // head centre in 2D terms (zzz, sparkles, tag-above)
const ZZZ_Y = HEAD_Y - 58;                          // the z Z z floats above the head
const BUB_Y = BUBBLE_Y - 30;                         // the bubble's tail stops clear of the (big, round) head
const GOLD = 0xf5b82e, INK = 0x171621;
// role colours (badge band and lanyard): VIP gold, Security red, Investor green; everyone else the company lilac
const ROLE_COLOR = { vip: GOLD, mod: 0xd9483b, sub: 0x3fae6a, ceo: GOLD, raid: 0x37b6d6, raidlead: 0xff7a45, manager: 0x2f6fb3 };   // manager: a channel point promotion   // raid: VISITOR, raidlead: RAID LEADER
const A_POSE = 0.24;                                // arms rest angled this far out from the body (radians)
const TEX = 64;                                     // texture size

// ---------------------------------------------------------------- the shared renderer
let shared = null;
function renderer() {
  if (shared) return shared;
  const canvas = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, preserveDrawingBuffer: true });
  r.setPixelRatio(1);
  r.setSize(LOW_W, LOW_H, false);
  r.setClearColor(0x000000, 0);
  const camera = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 1, 2000);
  camera.position.set(0, LOOK_Y + 120, 500);
  camera.lookAt(0, LOOK_Y, 0);
  shared = { r, camera };
  return shared;
}

// The whole crowd in one go (Troy, 2026-12-23: a packed office dropped frames). Getting a picture off the graphics card
// makes the page wait for it, and everyone moving did that on their own, every frame. Between beginCrowdDraw() and
// endCrowdDraw() (crowd.update) the figures are lined up instead: all drawn onto one sheet, which comes back once.
// Anyone drawn outside that (the LED wall, the creator page) is drawn straight away, as before.
const SHEET = 1024;
const EACH_FRAME = 10;   // more than this many moving: the rest wait one frame, first in line next time (they still glide every frame)
let sheet = null, sheetCtx = null, alone = null, together = false;
const lineup = new Map();
export function beginCrowdDraw() { together = true; }
export function endCrowdDraw() {
  together = false;
  const jobs = [];
  for (const [who, job] of lineup) { if (jobs.length >= EACH_FRAME) break; jobs.push(job); lineup.delete(who); }
  while (jobs.length) {
    const page = [];
    let x = 0, y = 0, row = 0, right = 0;
    while (jobs.length) {
      const { w, h } = jobs[0];
      if (x + w > SHEET) { x = 0; y += row; row = 0; }
      if (y + h > SHEET) break;                            // this sheet is full: the rest go on the next
      page.push({ ...jobs.shift(), x, y });
      x += w; row = Math.max(row, h); right = Math.max(right, x);
    }
    const { r, camera } = shared, bottom = y + row;
    if (!sheet) { sheet = document.createElement('canvas'); sheet.width = sheet.height = SHEET; sheetCtx = sheet.getContext('2d', { willReadFrequently: true }); }
    r.setSize(SHEET, SHEET, false);
    r.setScissorTest(true);
    for (const j of page) {
      r.setViewport(j.x, SHEET - j.y - j.h, j.w, j.h); r.setScissor(j.x, SHEET - j.y - j.h, j.w, j.h);
      snapUniform.value.set(j.w / 2, j.h / 2);
      r.render(j.scene, camera);
    }
    r.setScissorTest(false);
    sheetCtx.clearRect(0, 0, right, bottom);
    sheetCtx.drawImage(r.domElement, 0, 0, right, bottom, 0, 0, right, bottom);
    const all = sheetCtx.getImageData(0, 0, right, bottom).data;   // the one wait
    for (const j of page) {
      const img = new ImageData(j.w, j.h);
      for (let v = 0; v < j.h; v++) { const at = ((j.y + v) * right + j.x) * 4; img.data.set(all.subarray(at, at + j.w * 4), v * j.w * 4); }
      j.finish(img);
    }
  }
}

// PS1 vertex snapping: after projection, round every vertex to the low-res pixel grid
export const snapUniform = { value: new THREE.Vector2(LOW_W / 2, LOW_H / 2) };
export function ps1(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSnap = snapUniform;
    sh.vertexShader = 'uniform vec2 uSnap;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n  gl_Position.xy = floor(gl_Position.xy / gl_Position.w * uSnap + 0.5) / uSnap * gl_Position.w;');
  };
  return mat;
}

// ---------------------------------------------------------------- 64-px textures painted by code
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
export const mul = (n, f) => { const r = Math.min(255, ((n >> 16) & 255) * f) | 0, g = Math.min(255, ((n >> 8) & 255) * f) | 0, b = Math.min(255, (n & 255) * f) | 0; return (r << 16) | (g << 8) | b; };
export function paint(draw, base, noise = 0.06) {
  const c = document.createElement('canvas');
  c.width = c.height = TEX;
  const x = c.getContext('2d');
  x.fillStyle = hex(base); x.fillRect(0, 0, TEX, TEX);
  // a little fabric / skin noise: scattered lighter and darker pixels
  for (let i = 0; i < TEX * TEX * 0.18; i++) {
    x.fillStyle = hex(mul(base, 1 + (Math.random() < 0.5 ? -noise : noise)));
    x.fillRect((Math.random() * TEX) | 0, (Math.random() * TEX) | 0, 1, 1);
  }
  draw?.(x);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const rect = (x, col, a, b, w, h) => { x.fillStyle = hex(col); x.fillRect(a, b, w, h); };

// beard: '' (none), 'stubble', 'mustache', 'goatee', 'full', 'chinstrap'. Painted in the hair colour. Preview
// only for now (beards are not a !look option)
function paintBeard(x, L, beard) {
  const hc = L.beardColor ?? L.hair, dk = mul(hc, 0.8);   // a beard can be its own colour (Troy's is redder than his hair)
  const smileRow = (cb) => { for (let a = 24; a <= 39; a++) cb(a); };
  if (beard === 'stubble') {
    for (let i = 0; i < 260; i++) { const a = 10 + Math.random() * 44, b = 38 + Math.random() * 24; if (Math.hypot((a - 32) / 24, (b - 40) / 22) < 1 && Math.random() < 0.55) rect(x, Math.random() < 0.5 ? hc : dk, a, b, 1, 1); }
  }
  if (beard === 'mustache' || beard === 'goatee' || beard === 'full') {
    rect(x, hc, 24, 42, 16, 3); rect(x, hc, 22, 44, 4, 3); rect(x, hc, 38, 44, 4, 3); rect(x, dk, 24, 44, 16, 1);   // mustache
  }
  if (beard === 'goatee') { rect(x, hc, 27, 52, 10, 9); rect(x, hc, 29, 61, 6, 2); rect(x, dk, 27, 52, 10, 1); }
  if (beard === 'full') {
    // round the jaw from ear to ear, the chin full, a gap left for the smile
    for (let b = 34; b < 64; b++) {
      const half = b < 46 ? 32 : 32 - (b - 46) * 0.9;
      for (let a = 32 - half; a < 32 + half; a++) {
        const inSmile = b >= 45 && b <= 51 && a >= 23 && a <= 40;
        const cheek = b < 44 && a > 13 && a < 51;
        if (!inSmile && !cheek) rect(x, (a + b) % 5 === 0 ? dk : hc, a, b, 1, 1);
      }
    }
  }
  if (beard === 'chinstrap') {
    for (let b = 30; b < 64; b++) { const half = b < 48 ? 31 : 31 - (b - 48) * 1.1; rect(x, hc, 32 - half, b, 3, 1); rect(x, hc, 32 + half - 3, b, 3, 1); }
    rect(x, hc, 18, 58, 28, 3);
  }
  smileRow(() => {});
}
export function faceTexture(L, role, eyes, beard = '', features = true) {
  return paint((x) => {
    if (beard) paintBeard(x, L, beard);
    const ink = INK, cheek = mul(L.skin, 0.9);
    if (!features) { if (L.extras.has('freckles')) for (const [a, b] of [[12, 38], [15, 40], [18, 38], [46, 38], [49, 40], [52, 38]]) rect(x, 0x9c5a3c, a, b, 2, 2); return; }
    // the 2D employee's face (Troy: the big eyes and brows were uncanny): two dot eyes and a small smile
    if (eyes === 'closed') { rect(x, ink, 15, 29, 9, 3); rect(x, ink, 40, 29, 9, 3); }               // dozing: shut
    else if (eyes === 'wide') { rect(x, ink, 15, 23, 9, 12); rect(x, ink, 40, 23, 9, 12); rect(x, ink, 16, 22, 7, 14); rect(x, ink, 41, 22, 7, 14); }   // looking up: a bit bigger
    else { rect(x, ink, 16, 24, 7, 10); rect(x, ink, 41, 24, 7, 10); rect(x, ink, 15, 25, 9, 8); rect(x, ink, 40, 25, 9, 8); }   // round-ish dots
    void cheek;
    for (const [a2, b2] of [[25, 44], [27, 46], [29, 47], [31, 47], [33, 47], [35, 46], [37, 44]]) rect(x, ink, a2, b2, 3, 3);   // small smile
    if (L.extras.has('freckles')) for (const [a, b] of [[12, 38], [15, 40], [18, 38], [46, 38], [49, 40], [52, 38]]) rect(x, 0x9c5a3c, a, b, 2, 2);
    if (L.extras.has('glasses')) {
      for (const ox of [11, 39]) { x.strokeStyle = hex(ink); x.lineWidth = 2; x.strokeRect(ox + 0.5, 20.5, 14, 13); }
      rect(x, ink, 25, 25, 14, 2);
    }
  }, L.skin, 0);
}
function shirtFront(L, role) {
  const dark = mul(L.shirt, 0.74);
  // badge and lanyard: one solid colour (Troy, 2026-12-16), the role's; if it would vanish into their shirt (a lilac
  // badge on the default lilac shirt) it goes darker so it still reads
  const lum = (c) => 0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255);
  const roleCol = ROLE_COLOR[role] ?? C.purpleLight;
  const strap = Math.abs(lum(roleCol) - lum(L.shirt)) < 40 ? mul(roleCol, 0.6) : roleCol;
  return paint((x) => {
    if (L.top === 'shirt' || L.top === 'blouse') {
      rect(x, dark, 26, 0, 12, 4); rect(x, dark, 22, 0, 4, 7); rect(x, dark, 38, 0, 4, 7);   // collar
      rect(x, dark, 30, 4, 4, 50);                                                         // button strip
      for (const b of [12, 24, 36]) rect(x, 0xffffff, 31, b, 2, 2);
      if (L.tie) { rect(x, L.accent, 29, 4, 6, 5); for (let i = 0; i < 28; i++) rect(x, L.accent, 30 - (i > 22 ? i - 22 : 0) / 2, 9 + i, 4 - (i > 22 ? i - 22 : 0), 1); }
    } else if (L.top === 'sweater') {
      rect(x, dark, 20, 0, 24, 4);
      for (let i = 0; i < 64; i += 3) rect(x, dark, i, 54, 2, 6);                           // ribbed hem
    } else if (L.top === 'hoodie') {
      rect(x, dark, 18, 0, 28, 5);
      rect(x, C.cream, 26, 4, 2, 14); rect(x, C.cream, 36, 4, 2, 14);                       // strings
      rect(x, dark, 16, 38, 32, 14);                                                        // pocket
    }
    // lanyard (a V) and the ID badge
    if (role !== 'ceo') {
      // the lanyard and a solid badge in the same colour, outlined, with a clip slot at the top
      for (let i = 0; i < 18; i++) { rect(x, strap, 16 + i * 0.7, i, 3, 1); rect(x, strap, 45 - i * 0.7, i, 3, 1); }
      rect(x, INK, 20, 17, 24, 30); rect(x, strap, 21, 18, 22, 28);
      rect(x, mul(strap, 1.18), 21, 18, 22, 2);                                            // a little light along the top
      rect(x, INK, 28, 20, 8, 2);                                                          // clip slot
    }
    rect(x, 0x2a2833, 0, 56, 64, 8); rect(x, GOLD, 28, 57, 8, 6);                          // belt and buckle
  }, L.shirt);
}
const shirtSide = (L) => paint((x) => { rect(x, 0x2a2833, 0, 56, 64, 8); }, L.shirt);
const sleeve = (L, cuff) => { const c = L.sleeves ?? L.shirt; return paint((x) => { if (cuff) rect(x, mul(c, 0.74), 0, 52, 64, 12); }, c); };
const pants = (L) => paint((x) => { rect(x, mul(L.pants, 0.8), 31, 0, 2, 64); }, L.pants);
const skinTex = (L) => paint(null, L.skin, 0.03);
const shoeTex = () => paint((x) => { rect(x, 0x14121c, 0, 50, 64, 14); rect(x, 0x3a3848, 6, 8, 20, 6); }, 0x2a2833, 0.08);
const hairTex = (L) => paint((x) => { for (let i = 0; i < 70; i++) rect(x, mul(L.hair, 0.78), (Math.random() * 64) | 0, (Math.random() * 64) | 0, 1, 5); }, L.hair, 0.1);
const plainTex = (col) => paint(null, col, 0.05);

// a low-poly round head (10 sides round, 8 up, flat-shaded so the facets show). Two parts: the back and sides
// (group 0, skin) and the front (group 1), whose UVs are projected straight from the front so the painted face
// sits flat and centred instead of wrapping round
function roundHead(w, h, d) {
  const g = new THREE.SphereGeometry(0.5, 10, 8).scale(w, h, d).toNonIndexed();
  const p = g.attributes.position, uv = g.attributes.uv;
  const tris = [];
  for (let i = 0; i < p.count; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(p, i), b = new THREE.Vector3().fromBufferAttribute(p, i + 1), c = new THREE.Vector3().fromBufferAttribute(p, i + 2);
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    tris.push({ i, front: n.z > 0.3 });
  }
  // reorder: back/side triangles first, then the front ones, so each set is one draw group
  const order = [...tris.filter((t) => !t.front), ...tris.filter((t) => t.front)];
  const pos = new Float32Array(p.count * 3), uvs = new Float32Array(p.count * 2);
  order.forEach((t, k) => {
    for (let j = 0; j < 3; j++) {
      const src = t.i + j, dst = k * 3 + j;
      const x = p.getX(src), y = p.getY(src), z = p.getZ(src);
      pos.set([x, y, z], dst * 3);
      uvs.set(t.front ? [x / w + 0.5, y / h + 0.5] : [uv.getX(src), uv.getY(src)], dst * 2);
    }
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  out.computeVertexNormals();
  const nBack = tris.filter((t) => !t.front).length * 3;
  out.addGroup(0, nBack, 0);
  out.addGroup(nBack, p.count - nBack, 1);
  g.dispose();
  return out;
}
// part of a low-poly dome over the head: thetaTo = how far down from the crown, phi = which way round
const dome = (w, h, d, thetaTo, phiStart = 0, phiLen = Math.PI * 2) => new THREE.SphereGeometry(0.5, 10, 6, phiStart, phiLen, 0, thetaTo).scale(w, h, d);

// ---------------------------------------------------------------- build a character from a resolved look
export function buildModel(L, role, briefcase) {
  const texes = [], geos = [], mats = [];
  const keep = (t) => { texes.push(t); return t; };
  const mat = (t) => { const m = ps1(new THREE.MeshLambertMaterial({ map: t, flatShading: true })); mats.push(m); return m; };
  // a box with one texture all round, or [side, front] textures (front = the +Z face, toward the camera)
  const blk = (group, w, h, d, tex, pos, front = null, taper = 1) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (taper !== 1) {   // narrower at the bottom (the torso)
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { p.setX(i, p.getX(i) * taper); p.setZ(i, p.getZ(i) * (0.5 + taper / 2)); }
      g.computeVertexNormals();
    }
    geos.push(g);
    const side = mat(tex), fr = front ? mat(front) : side;
    // one draw for a plain box, three with its own front: a draw per face was 112 a person (2026-12-23)
    if (front) { g.clearGroups(); g.addGroup(0, 24, 0); g.addGroup(24, 6, 1); g.addGroup(30, 6, 0); }   // faces: 4 sides, front, back
    const m = new THREE.Mesh(g, front ? [side, fr] : side);
    m.position.set(...pos);
    group.add(m);
    return m;
  };

  const shape = (group, g, tex, pos, rot = null) => {
    geos.push(g);
    const m = new THREE.Mesh(g, Array.isArray(tex) ? tex : mat(tex));
    m.position.set(...pos);
    if (rot) m.rotation.set(...rot);
    group.add(m);
    return m;
  };
  const model = new THREE.Group(), body = new THREE.Group();
  model.add(body);
  const tSkin = keep(skinTex(L)), tPants = keep(pants(L)), tShoe = keep(shoeTex()), tSleeve = keep(sleeve(L, false)), tCuff = keep(sleeve(L, true));

  // legs: hip (thigh) and knee (shin + shoe)
  const legs = [], knees = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(sx * 9.5, 40, 0);
    const knee = new THREE.Group(); knee.position.set(0, -21, 0); hip.add(knee);
    const legT = L.bottom === 'trousers' ? tPants : tSkin;
    const wide = L.bottom === 'skirt' ? 10 : 14;
    blk(hip, wide, 23, wide + 1, L.bottom === 'shorts' ? tPants : legT, [0, -10, 0]);
    blk(knee, wide - 1, 21, wide, legT, [0, -9, 0]);
    blk(knee, 14, 8, 22, tShoe, [0, -15, 3]);
    model.add(hip); legs.push(hip); knees.push(knee);
  }
  if (L.bottom === 'skirt') blk(body, 50, 22, 34, tPants, [0, 31, 0], null, 1.25);

  // torso: wider at the chest than the waist; the front carries collar, buttons, lanyard, badge, belt
  blk(body, 50, 56, 32, keep(shirtSide(L)), [0, 63, 0], keep(shirtFront(L, role)), 0.86);
  if (L.top === 'hoodie') blk(body, 38, 16, 18, keep(plainTex(mul(L.shirt, 0.74))), [0, 92, -10]);

  // arms: shoulder (upper arm) and elbow (forearm with a cuff, hand), relaxed A-pose; each sleeve starts
  // inside the shirt's top corner so it comes out from under the shoulder
  const arms = [], elbows = [];
  for (const sx of [-1, 1]) {
    const shoulder = new THREE.Group(); shoulder.position.set(sx * 21, 85, 0); shoulder.rotation.z = sx * A_POSE;
    const elbow = new THREE.Group(); elbow.position.set(0, -24, 0); shoulder.add(elbow);
    blk(shoulder, 11, 27, 11, tSleeve, [0, -11, 0]);
    blk(elbow, 10, 22, 10, tCuff, [0, -10, 0]);
    blk(elbow, 9, 10, 8, tSkin, [0, -26, 0.5]);
    body.add(shoulder); arms.push(shoulder); elbows.push(elbow);
  }

  // neck and head (pivot at the top of the neck); the face is a texture on the head's front
  blk(body, 13, 12, 13, tSkin, [0, 95, 0]);
  const head = new THREE.Group(); head.position.set(0, 99, 0); body.add(head);
  const hy = 127 - 99;
  const faces = { open: keep(faceTexture(L, role, 'open', L.beard || '', false)), closed: keep(faceTexture(L, role, 'closed', L.beard || '', false)), wide: keep(faceTexture(L, role, 'wide', L.beard || '', false)) };
  const faceMat = mat(faces.open);
  const headMesh = shape(head, roundHead(64, 63, 58), [mat(tSkin), faceMat], [0, hy + 2, 0]);   // a touch big: room for a readable face
  // where the eyes and mouth sit on the face (they're stamped as exact pixels after rendering, see stampFace)
  const anchor = (x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); head.add(o); return o; };
  const featureAt = { eyeL: anchor(-12, hy + 5, 26), eyeR: anchor(12, hy + 5, 26), mouth: anchor(0, hy - 11, 26.5), glasses: L.extras.has('glasses'), shades: L.perks?.wear === 'sunglasses' };
  // no ears (Troy, 2026-11-28): just the round head
  if (L.extras.has('earrings')) for (const sx of [-1, 1]) blk(head, 4, 4, 4, keep(plainTex(GOLD)), [sx * 29, hy - 10, 1]);
  // hair from boxes
  const tHair = keep(hairTex(L)), s = L.hairStyle;
  // hair: a dome over the crown (stops above the brows at the front) and lower round the back
  const cap = () => { shape(head, dome(68, 67, 62, Math.PI * 0.36), tHair, [0, hy + 3, 0]); shape(head, dome(68, 67, 62, Math.PI * 0.62, Math.PI, Math.PI), tHair, [0, hy + 3, -0.5]); };
  if (s === 'short') cap();
  else if (s === 'buzz') shape(head, dome(66, 65, 60, Math.PI * 0.3), tHair, [0, hy + 3, 0]);
  else if (s === 'swoop') { cap(); blk(head, 36, 9, 14, tHair, [6, hy + 22, 22]).rotation.z = -0.25; }
  else if (s === 'bun') { cap(); blk(head, 18, 16, 16, tHair, [0, hy + 38, -10]); }
  else if (s === 'curly') { cap(); for (const [a, b, c] of [[-22, 30, 10], [0, 34, 14], [22, 30, 10], [-26, 18, -8], [26, 18, -8], [0, 32, -14]]) blk(head, 14, 12, 14, tHair, [a, hy + b, c]); }
  else if (s === 'long') { cap(); blk(head, 58, 64, 10, tHair, [0, hy - 12, -24]); for (const sx of [-1, 1]) blk(head, 7, 52, 30, tHair, [sx * 29, hy - 6, -6]); }
  else if (s === 'bob') { cap(); blk(head, 60, 30, 10, tHair, [0, hy - 2, -24]); for (const sx of [-1, 1]) blk(head, 7, 36, 34, tHair, [sx * 29.5, hy + 2, -4]); }
  else if (s === 'ponytail') { cap(); blk(head, 12, 36, 12, tHair, [0, hy - 6, -32]).rotation.x = 0.3; blk(head, 6, 6, 6, keep(plainTex(L.accent)), [0, hy + 12, -29]); }
  // simple ones (Troy, 2026-11-28): a few boxes or one dome each, nothing fiddly
  else if (s === 'afro') { shape(head, dome(86, 82, 80, Math.PI * 0.4), tHair, [0, hy + 6, 0]); shape(head, dome(86, 82, 80, Math.PI * 0.66, Math.PI, Math.PI), tHair, [0, hy + 6, -1]); }
  else if (s === 'mohawk') { shape(head, dome(66, 65, 60, Math.PI * 0.3), keep(plainTex(mul(L.hair, 0.7))), [0, hy + 3, 0]); blk(head, 10, 16, 58, tHair, [0, hy + 37, -2]); }
  else if (s === 'spiky') { cap(); for (const [x, z, r] of [[-18, 8, 0.35], [0, 12, 0], [18, 8, -0.35], [-10, -12, 0.2], [10, -12, -0.2]]) blk(head, 11, 14, 11, tHair, [x, hy + 37, z]).rotation.z = r; }
  else if (s === 'pigtails') { cap(); for (const sx of [-1, 1]) { blk(head, 12, 30, 12, tHair, [sx * 37, hy - 6, -8]); blk(head, 7, 6, 7, keep(plainTex(L.accent)), [sx * 34, hy + 10, -8]); } }
  else if (s === 'flattop') { shape(head, dome(66, 65, 60, Math.PI * 0.32), tHair, [0, hy + 3, 0]); blk(head, 50, 10, 50, tHair, [0, hy + 29, -1]); }
  if (L.extras.has('bow')) blk(head, 20, 9, 6, keep(plainTex(L.accent)), [17, hy + 31, 12]);
  // bought upgrades (Decoy Dollars shop): one worn thing at a time
  const wear = L.perks?.wear;
  if (wear === 'headphones') {
    blk(head, 60, 6, 8, keep(plainTex(0x2a2833)), [0, hy + 36, 0]);                                         // the band over the top
    for (const sx of [-1, 1]) blk(head, 9, 20, 18, keep(plainTex(0xd9483b)), [sx * 32, hy + 2, 0]);          // the ear cups
  } else if (wear === 'partyhat') {
    const cone = new THREE.ConeGeometry(14, 30, 6);
    shape(head, cone, keep(plainTex(0xf08bb4)), [6, hy + 50, 0], [0, 0, -0.18]);
    blk(head, 6, 6, 6, keep(plainTex(0xf5b82e)), [9, hy + 66, 0]);
  } else if (wear === 'crown') {
    blk(head, 44, 10, 40, keep(plainTex(GOLD)), [0, hy + 34, 0]);
    for (const [x, z] of [[-16, 14], [0, 18], [16, 14], [-16, -14], [16, -14]]) blk(head, 7, 12, 7, keep(plainTex(GOLD)), [x, hy + 44, z]);
    blk(head, 6, 6, 4, keep(plainTex(0xd9483b)), [0, hy + 34, 21]);
  }

  return {
    model, body, head, arms, elbows, legs, knees, featureAt,
    setFace(which) { if (faceMat.map !== faces[which]) { faceMat.map = faces[which]; faceMat.needsUpdate = true; } },
    dispose() { for (const g of geos) g.dispose(); for (const m of mats) m.dispose(); for (const t of texes) t.dispose(); },
  };
}

// ---------------------------------------------------------------- the face, stamped as exact pixels
// Painted on the round head, small eyes came out lumpy and uneven. Instead each figure's eyes and smile are
// hand-made pixel patterns put straight into the finished low-res picture, at the spot the head's anchors
// project to, only while that side of the face looks toward the camera. They stay crisp at any angle.
const _v = new THREE.Vector3(), _n = new THREE.Vector3();
export function stampFace(ctx, w, h, M, camera, face = 'open', given = null) {   // given: work on this picture instead of the canvas's
  M.model.updateMatrixWorld(true);
  const at = (o) => { o.getWorldPosition(_v).project(camera); return [Math.round((_v.x + 1) / 2 * w), Math.round((1 - _v.y) / 2 * h)]; };
  const facing = (o, side) => { _n.set(side * 0.4, 0, 0.92).transformDirection(o.parent.matrixWorld); return _n.z; };
  const img = given || ctx.getImageData(0, 0, w, h), d = img.data;
  const put = (x, y, c = 0x171621) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const i = (y * w + x) * 4; if (d[i + 3] === 0) return; d[i] = c >> 16; d[i + 1] = (c >> 8) & 255; d[i + 2] = c & 255; };
  // the stamp grows in whole-pixel steps with the head: 1 at stream size (eyes 2 x 3), 2-3 on big renders
  const [lx] = at(M.featureAt.eyeL), [rx] = at(M.featureAt.eyeR);
  const k = Math.max(1, Math.round(Math.abs(rx - lx) / 13));
  let ox = 0, oy = 0;
  const dot = (x, y, c) => { for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) put(ox + (x - ox) * k + a, oy + (y - oy) * k + b, c); };
  const glassEyes = [];
  const front = facing(M.featureAt.mouth, 0);
  for (const [o, side] of [[M.featureAt.eyeL, -1], [M.featureAt.eyeR, 1]]) {
    const f = facing(o, side);
    if (f < 0.2) continue;                                   // that eye is round the side of the head
    const [x, y] = at(o), narrow = f < 0.55;
    ox = x; oy = y;                                          // scale the pattern about the eye's centre
    if (face === 'closed') { for (let k = -1; k <= 1; k++) if (!narrow || k !== 1) dot(x + k, y + 1); }
    else {
      // the same 2x3 eyes whether looking ahead or up (Troy: looking-up eyes stood out more than the rest)
      const tall = 3, wide = narrow ? 1 : 2;
      for (let yy = 0; yy < tall; yy++) for (let xx = 0; xx < wide; xx++) dot(x - 1 + xx, y - 1 + yy);
    }
    if ((M.featureAt.glasses || M.featureAt.shades) && !narrow) glassEyes.push([x, y, side]);
  }
  // glasses (Troy's: chunky dark rectangular frames): a pale lens round each eye, a thick top rim, thin sides and
  // bottom, a bridge between the lenses and a stub of the arm at each outer edge
  for (const [x, y, side] of glassEyes) {
    ox = x; oy = y;
    for (let yy = -2; yy <= 2; yy++) for (let xx = -3; xx <= 2; xx++) if (M.featureAt.shades || !(xx >= -1 && xx <= 0 && yy >= -1 && yy <= 1)) dot(x + xx, y + yy, M.featureAt.shades ? 0x22202e : 0xd9e6f5);   // lens (sunglasses: dark, eyes hidden)
    if (M.featureAt.shades) dot(x - 2, y - 1, 0x6a6880);   // a glint
    for (let xx = -4; xx <= 3; xx++) { dot(x + xx, y - 3); dot(x + xx, y - 4); dot(x + xx, y + 3); }                      // top rim (thick), bottom rim
    for (let yy = -2; yy <= 2; yy++) { dot(x - 4, y + yy); dot(x + 3, y + yy); }                                          // sides
    dot(x + (side < 0 ? -5 : 4), y - 3); dot(x + (side < 0 ? -6 : 5), y - 3);                                             // arm
  }
  // the bridge: a solid 2-pixel bar joining the two frames across the nose (Troy: they didn't look connected)
  if (glassEyes.length === 2) {
    const [[lx2, ly2], [rx2]] = glassEyes;
    ox = lx2; oy = ly2;
    const from = lx2 + 4, to = lx2 + Math.round((rx2 - lx2) / k) - 4;   // inner edges of the two frames, in stamp pixels
    for (let xx = from; xx < to; xx++) { dot(xx, ly2 - 3); dot(xx, ly2 - 2); }
  }
  if (front > 0.45) {                                         // the smile: a little pixel U
    const [x, y] = at(M.featureAt.mouth);
    ox = x; oy = y;
    for (const [dx, dy] of [[-2, 0], [2, 0], [-1, 1], [0, 1], [1, 1]]) dot(x + dx, y + dy);
  }
  if (!given) ctx.putImageData(img, 0, 0);
}

// ---------------------------------------------------------------- the PS1 picture: dither, fewer colours, outline
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const LV = 40;                                     // 40 levels per channel: texture without eating the small details
const DITHER = new Uint8ClampedArray(16 * 256);    // [dither step][colour] -> the colour it becomes, worked out once
for (let b = 0; b < 16; b++) for (let c = 0; c < 256; c++) DITHER[b * 256 + c] = Math.max(0, Math.min(255, Math.round((c + (BAYER[b] / 16 - 0.5) * (255 / LV)) / (255 / LV)) * (255 / LV)));
function ps1Picture(img, LOW_W, LOW_H) {
  const d = img.data;
  const solid = new Uint8Array(LOW_W * LOW_H);
  for (let y = 0; y < LOW_H; y++) for (let x = 0; x < LOW_W; x++) {
    const i = (y * LOW_W + x) * 4;
    if (d[i + 3] < 110) { d[i + 3] = 0; continue; }                          // hard edges: no half-transparent pixels
    solid[y * LOW_W + x] = 1;
    d[i + 3] = 255;
    const t = ((y & 3) * 4 + (x & 3)) * 256;                                 // ordered dither
    d[i] = DITHER[t + d[i]]; d[i + 1] = DITHER[t + d[i + 1]]; d[i + 2] = DITHER[t + d[i + 2]];
  }
  // a 1-pixel ink outline round the figure
  for (let y = 0; y < LOW_H; y++) for (let x = 0; x < LOW_W; x++) {
    if (solid[y * LOW_W + x]) continue;
    const n = (x > 0 && solid[y * LOW_W + x - 1]) || (x < LOW_W - 1 && solid[y * LOW_W + x + 1]) || (y > 0 && solid[(y - 1) * LOW_W + x]) || (y < LOW_H - 1 && solid[(y + 1) * LOW_W + x]);
    if (n) { const i = (y * LOW_W + x) * 4; d[i] = 0x17; d[i + 1] = 0x16; d[i + 2] = 0x21; d[i + 3] = 255; }
  }
}

// ---------------------------------------------------------------- the character (same interface as 2D)
export function drawEmployee3d(name, { role = '', look: saved = {}, briefcase = true } = {}) {
  const sh = renderer();
  // the CEO's look is Troy's (hoodie, swoop hair, beard, glasses), not from !look
  const lookOf = (lk) => (role === 'ceo' ? { ...ceoLook(resolveLook(name, {})), extras: new Set(['beard', 'glasses']), beard: 'full', sleeves: 0x2b2a33, beardColor: 0xa8432a }
    : role === 'manager' ? { ...resolveLook(name, lk), tie: true, accent: 0x2f6fb3 }   // promoted: a blue tie
    : resolveLook(name, lk));
  const withPerks = (lk) => ({ ...lookOf(lk), perks: lk?.perks || {} });
  let L = withPerks(saved);

  const root = new PIXI.Container();
  const shadow = root.addChild(new PIXI.Graphics());
  shadow.ellipse(0, 0, 30, 7).fill({ color: C.ink, alpha: 0.25 });

  // this character's scene: flat, even light like the old consoles
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-120, 260, 300);
  scene.add(key);
  let M = buildModel(L, role, briefcase);
  scene.add(M.model);
  // The picture is redrawn at the size the figure is shown at. A new size gets a new canvas and texture: resizing
  // one texture in place sometimes left a stale, smaller picture on the GPU (a sitter drawn smaller than the
  // people beside them at the same depth), so a texture is never resized.
  let pic, ctx, tex;
  const newPicture = (w, h) => {
    pic = document.createElement('canvas');
    pic.width = w; pic.height = h;
    ctx = pic.getContext('2d', { willReadFrequently: true });
    tex = new PIXI.Texture({ source: new PIXI.CanvasSource({ resource: pic, scaleMode: 'nearest' }) });   // big, hard pixels: no smoothing
    return tex;
  };
  const sprite = root.addChild(new PIXI.Sprite(newPicture(LOW_W, LOW_H)));
  sprite.anchor.set(0.5, 0.5);
  sprite.width = W; sprite.height = H;
  sprite.y = -LOOK_Y * Math.cos(TILT);                     // feet on the container's origin
  const sparkle = root.addChild(new PIXI.Graphics());

  // ---- name tag (+ pronouns, + role) under the feet, as in 2D ----
  const tags = root.addChild(new PIXI.Container());
  const tag = label(name, { font: 'Exo 2', weight: '800', size: 16, fill: C.cream, y: 22 });
  const tagBg = tags.addChild(new PIXI.Graphics()).roundRect(-tag.width / 2 - 8, 12, tag.width + 16, 22, 11).fill({ color: C.ink, alpha: 0.85 });
  // Under the name, ONE more pill (Troy, 2026-12-16: only two pills on a character): it cycles through what they have:
  // their role (INVESTOR, VIP, SECURITY...), their pronouns, and a bought title.
  const drawFlair = () => {   // a bought upgrade on the tag: a gold border
    tagBg.clear().roundRect(-tag.width / 2 - 8, 12, tag.width + 16, 22, 11).fill({ color: C.ink, alpha: 0.85 });
    if (L.perks?.flair) tagBg.roundRect(-tag.width / 2 - 8, 12, tag.width + 16, 22, 11).stroke({ width: 3, color: GOLD });
  };
  tags.addChild(tag);
  const ROLE_TAG = { mod: 'SECURITY', vip: 'VIP', sub: 'INVESTOR', raid: 'VISITOR', raidlead: 'RAID LEADER', manager: 'MANAGEMENT' };
  const sub = tags.addChild(new PIXI.Container());
  let subItems = [], subT = 0, titleHidden = false;   // panic hides viewer-written titles
  const pill = (text, { font = 'Audiowide', weight = '400', size = 12, spacing = 1, fill, bg }) => {
    const c = sub.addChild(new PIXI.Container());
    const t = label(text, { font, weight, size, fill, spacing, y: 46 });
    c.addChild(new PIXI.Graphics()).roundRect(-t.width / 2 - 7, 37, t.width + 14, 18, 9).fill(bg);
    c.addChild(t);
    return c;
  };
  const drawPronouns = () => {   // (re)builds the cycling pill: role, pronouns, title
    for (const ch of sub.removeChildren()) ch.destroy({ children: true });
    subItems = [];
    if (ROLE_TAG[role]) subItems.push(pill(ROLE_TAG[role], { fill: role === 'vip' ? GOLD : C.cream, bg: role === 'sub' ? C.purple : role === 'raid' ? 0x1f6f84 : role === 'raidlead' ? 0xb8452a : role === 'manager' ? 0x2f6fb3 : C.ink }));
    if (L.pronouns) subItems.push(pill(L.pronouns, { font: 'Exo 2', weight: '800', size: 13, spacing: 0, fill: C.ink, bg: C.lilac }));
    if (L.perks?.title && !titleHidden) subItems.push(pill(L.perks.title, { font: 'Exo 2', weight: '800', size: 12, spacing: 0, fill: GOLD, bg: { color: C.ink, alpha: 0.85 } }));
    subItems.forEach((c, i) => { c.alpha = i ? 0 : 1; });
    subT = Math.random() * 3;   // so a room full of people doesn't flip all at once
    placeTags?.();
  };
  // above the head (Troy, 2026-12-16): the pills sit just over the head; with no second pill the name drops into its
  // place, so it stays close to the head
  const TAG_ABOVE_Y = HEAD_Y - 92, NO_SUB_DROP = 25;
  let placeTags = null;
  const SUB_SECS = 3.5, SUB_FADE = 0.3;
  const stepSub = (dt) => {
    if (subItems.length < 2) return;
    subT += dt;
    const n = subItems.length, cyc = subT / SUB_SECS, i = Math.floor(cyc) % n, f = cyc - Math.floor(cyc);
    const into = Math.max(0, (f * SUB_SECS - (SUB_SECS - SUB_FADE)) / SUB_FADE);   // fading to the next one at the end of each turn
    // out, then in: never both words on top of each other (Troy's Lobby test, 2026-12-16)
    subItems.forEach((c, k) => { c.alpha = k === i ? 1 - Math.min(1, into * 2) : k === (i + 1) % n ? Math.max(0, into * 2 - 1) : 0; });
  };
  drawPronouns();
  drawFlair();
  const zzz = root.addChild(label('z Z z', { font: 'Exo 2', weight: '900', size: 22, fill: C.purple, x: -40, y: ZZZ_Y }));
  zzz.visible = false;

  // ---- speech bubble ----
  const bubble = root.addChild(new PIXI.Container());
  bubble.y = BUB_Y;
  root.bubbleBase = BUB_Y;
  // the bubble sits above the head: higher with the name tag above the head, and up/down with a seat's lift
  placeTags = () => { tags.y = root.tagBaseY = root.tagAbove ? TAG_ABOVE_Y + (subItems.length ? 0 : NO_SUB_DROP) : 0; placeBubble(); };
  const placeBubble = () => {
    root.bubbleBase = (root.tagAbove ? BUB_Y - 62 + (subItems.length ? 0 : NO_SUB_DROP) : BUB_Y) - (sit ? sitLift * Math.cos(TILT) : 0);
    bubble.y = root.bubbleBase;
  };
  bubble.visible = false;
  const bubBg = bubble.addChild(new PIXI.Graphics());
  const bubTxt = bubble.addChild(label('', { font: 'Exo 2', weight: '800', size: 20, fill: C.ink, ay: 1 }));
  bubTxt.style.wordWrap = true;
  bubTxt.style.wordWrapWidth = 260;
  bubTxt.style.align = 'center';
  const richBox = bubble.addChild(new PIXI.Container());
  let bubbleSeq = 0;
  const drawBubbleBg = (w, hh) => { bubBg.clear(); bubbleShape(bubBg, -w / 2, -hh - 4, w, hh, { r: 14, tailX: 0, tipY: 10, half: 10, stroke: 4, shadow: 4 }); };
  const showBubble = (text) => {
    const seq = ++bubbleSeq;
    if (hasEmotes(text)) {
      bubTxt.text = '';
      layoutRich(richBox, text, { maxW: 260, style: bubTxt.style, emote: 30 }).then((r) => {
        if (seq !== bubbleSeq || !r) return;
        richBox.y = -14 - r.height - 2;
        drawBubbleBg(Math.max(56, r.width + 28), r.height + 20);
        bubble.visible = true;
      });
      return;
    }
    richBox.removeChildren().forEach((c) => c.destroy());
    bubTxt.text = text.length > 80 ? text.slice(0, 79).trimEnd() + '…' : text;
    bubTxt.y = -14;
    const w = Math.max(56, bubTxt.width + 28), hh = bubTxt.height + 20;
    bubBg.clear();
    bubbleShape(bubBg, -w / 2, -hh - 4, w, hh, { r: 14, tailX: 0, tipY: 10, half: 10, stroke: 4, shadow: 4 });
    bubble.visible = true;
  };

  // ---- animation ----
  let pose = 'front', dir = 1, yaw = 0, phase = 0, walking = false, drowsy = false, lookUp = 0, lookTarget = 0, spin = 0, sit = false, sitLift = 0;
  let reactTimer = 0, savedBubble = '', lastKey = '';
  const yawFor = () => (pose === 'back' ? Math.PI : pose === 'side' ? dir * Math.PI / 2 : 0);
  let curS = 0;
  function draw() {
    const { r, camera } = sh;
    // render at the size this figure is shown at (its depth scale), so its pixels are all SCREEN_PX wide
    const s = Math.max(0.3, Math.abs(root.scale.x) || 1);
    const lw = Math.max(24, Math.round((W * s) / SCREEN_PX)), lh = Math.max(36, Math.round((H * s) / SCREEN_PX));
    if (together && lw <= SHEET && lh <= SHEET) { lineup.set(root, { scene, w: lw, h: lh, finish }); return; }
    if (r.domElement.width !== lw || r.domElement.height !== lh) r.setSize(lw, lh, false);
    r.setViewport(0, 0, lw, lh);
    snapUniform.value.set(lw / 2, lh / 2);
    r.render(scene, camera);
    alone ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    if (alone.canvas.width !== lw || alone.canvas.height !== lh) { alone.canvas.width = lw; alone.canvas.height = lh; }
    alone.clearRect(0, 0, lw, lh);
    alone.drawImage(r.domElement, 0, 0, lw, lh);
    finish(alone.getImageData(0, 0, lw, lh));
  }
  function finish(img) {   // the drawn figure -> their own little picture, with the PS1 look and the face
    const w = img.width, h = img.height, s = Math.max(0.3, Math.abs(root.scale.x) || 1);
    if (pic.width !== w || pic.height !== h) {   // swapped in only once it's drawn, so nobody blinks
      const old = tex;
      sprite.texture = newPicture(w, h);
      old.destroy(true);
      curS = NaN;                                          // the sprite's size goes with the new texture
    }
    if (s !== curS) { curS = s; sprite.width = (w * SCREEN_PX) / s; sprite.height = (h * SCREEN_PX) / s; }
    ps1Picture(img, w, h);
    stampFace(null, w, h, M, sh.camera, drowsy && lookUp < 0.5 ? 'closed' : lookUp > 0.5 ? 'wide' : 'open', img);
    ctx.putImageData(img, 0, 0);
    tex.source.update();
  }
  function apply() {
    const sw = walking ? Math.sin(phase) : 0;
    const sitting = sit && !walking;
    // sitting on a chair: thighs straight out toward the camera, shins down, the whole figure lowered onto the
    // seat, forearms forward as if resting on the table
    M.legs[0].rotation.x = sitting ? -Math.PI / 2 : sw * 0.5; M.legs[1].rotation.x = sitting ? -Math.PI / 2 : -sw * 0.5;   // thighs level
    M.knees[0].rotation.x = sitting ? Math.PI / 2 : walking ? Math.max(0, -sw) * 0.9 : 0;
    M.knees[1].rotation.x = sitting ? Math.PI / 2 : walking ? Math.max(0, sw) * 0.9 : 0;
    M.model.position.y = sitting ? sitLift : 0;   // lift: how far the hips go up (+) or down (-) from standing
    M.arms[0].rotation.x = sitting ? -0.45 : -sw * 0.4; M.arms[1].rotation.x = sitting ? -0.45 : sw * 0.4;
    for (const e of M.elbows) e.rotation.x = sitting ? -0.9 : walking ? -0.35 : -0.08;
    M.body.position.y = walking ? Math.abs(Math.sin(phase)) * 3 : drowsy ? -1.5 + Math.sin(phase) : 0;
    M.body.rotation.x = walking ? 0.06 : drowsy ? 0.05 : 0;
    M.head.rotation.x = -lookUp * 0.35 + (drowsy ? 0.22 : 0);
    M.setFace(drowsy && lookUp < 0.5 ? 'closed' : lookUp > 0.5 ? 'wide' : 'open');
    M.model.rotation.y = yaw + (spin > 0 ? (1 - spin / 0.9) * Math.PI * 2 : 0);
  }
  apply(); draw();

  const destroy = root.destroy.bind(root);
  return Object.assign(root, {
    bubble,
    tags,   // the crowd spreads tags apart and draws them above everyone (it was never exposed: the spreader skipped everybody)
    get pose() { return pose; },
    setPose(p, d = dir) { pose = p; dir = d; },
    setTagVisible(on) { tags.visible = on; },
    setTitleHidden(on) { if (titleHidden !== !!on) { titleHidden = !!on; drawPronouns(); } },   // panic: viewer-written titles hidden
    setTagAbove(on) {
      if (on === !!root.tagAbove) return;
      root.tagAbove = on;
      placeTags();
      zzz.y = on ? ZZZ_Y - 62 : ZZZ_Y;
    },
    setLookUp(on) { lookTarget = on ? 1 : 0; },
    setDrowsy(on) { drowsy = on; zzz.visible = on; },
    setSit(on, lift = -19) { if (sit === !!on && sitLift === lift) return; sit = !!on; sitLift = lift; placeBubble(); },
    // line the picture up with the stage's pixel grid (SCREEN_PX) so every PS1 pixel is the same crisp size;
    // off-grid, nearest sampling makes some pixels wider than others and some faces look softer
    snap() {
      const s = Math.abs(root.scale.x) || 1, hw = (sprite.width * s) / 2, hh = (sprite.height * s) / 2;
      const cx = root.x, cy = root.y - LOOK_Y * Math.cos(TILT) * s;
      const left = Math.round((cx - hw) / SCREEN_PX) * SCREEN_PX, top = Math.round((cy - hh) / SCREEN_PX) * SCREEN_PX;
      sprite.x = (left + hw - root.x) / s; sprite.y = (top + hh - root.y) / s;
    },
    setBubble(text) { savedBubble = text || ''; if (reactTimer > 0) return; if (text) showBubble(text); else bubble.visible = false; },
    setLook(newLook, { celebrate = true } = {}) {
      L = withPerks(newLook || {});
      scene.remove(M.model); M.dispose();
      M = buildModel(L, role, briefcase);
      scene.add(M.model);
      drawPronouns();
      drawFlair();
      lastKey = '';
      if (celebrate) spin = 0.9;
    },
    celebrate() { spin = 0.9; },
    react(text, secs = 1.6) { reactTimer = secs; showBubble(text); },
    step(dt, isWalking) {
      stepSub(dt);
      if (reactTimer > 0) { reactTimer -= dt; if (reactTimer <= 0) { if (savedBubble) showBubble(savedBubble); else bubble.visible = false; } }
      walking = isWalking;
      if (walking) phase += dt * 9; else if (drowsy) phase += dt * 1.5; else phase = 0;
      let d = yawFor() - yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      yaw += d * Math.min(1, dt * 12);
      if (Math.abs(d) < 0.002) yaw = yawFor();
      lookUp += (lookTarget - lookUp) * Math.min(1, dt * 8);
      if (Math.abs(lookTarget - lookUp) < 0.01) lookUp = lookTarget;
      if (zzz.visible) {
        zzz.alpha = 0.5 + 0.5 * Math.sin(phase * 0.7 + 1);
        zzz.x = pose === 'back' ? 40 : pose === 'side' ? -dir * 30 : -40;   // off to their own right (our left when they face us)
      }
      sparkle.clear();
      if (spin > 0) {
        spin = Math.max(0, spin - dt);
        const k = 1 - spin / 0.9;
        for (let i = 0; i < 6; i++) {
          const a = k * 4 + (i / 6) * Math.PI * 2;
          sparkle.star(Math.cos(a) * 52, HEAD_Y + Math.sin(a) * 40, 4, 9, 3).fill({ color: GOLD, alpha: 1 - k });
        }
      }
      // redraw only when something visible changed (the picture is tiny, so this is cheap)
      const keyNow = `${walking ? phase.toFixed(2) : 0}|${yaw.toFixed(3)}|${lookUp.toFixed(2)}|${drowsy ? phase.toFixed(1) : 0}|${spin.toFixed(3)}|${root.scale.x.toFixed(2)}|${sit}|${sitLift}`;
      if (keyNow !== lastKey && root.visible) { lastKey = keyNow; apply(); draw(); }
    },
    destroy(opts) { lineup.delete(root); M.dispose(); tex.destroy(true); destroy(opts); },
  });
}
