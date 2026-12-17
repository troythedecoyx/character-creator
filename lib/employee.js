// Viewer characters for the lobby: little chibi office workers in the house style (ink outlines,
// flat fills). Every piece of a look is chosen on its own (hair, colours, top, tie, bottoms, extras),
// so nobody is a "guy version" or a "girl version"; unset pieces come from a hash of the username,
// so a person looks the same every stream until they change it with !look (see lookOptions.mjs).
// Roles add an accessory: sub = briefcase (Investor), mod = shades + black lanyard (Security),
// vip = gold lanyard and card. role 'ceo' is Troy: the red-reticle visor (nobody else can have one),
// swept auburn hair, beard, purple hoodie, a big grin and a gold THE CEO tag. Optional pronoun tag next to the name. Origin is between the feet;
// about 170 px tall at scale 1.
//
// Poses: 'front' (facing the stream), 'side' (three-quarter turn, dir 1 = right, -1 = left, mirrored),
// 'back' (facing the back wall). setLookUp(true) tilts the face up at the ceiling (the PA speaker).
//
//   const e = drawEmployee('name', { role: 'sub', look });   // a PIXI.Container
//   e.setPose('side', -1); e.step(dt, walking); e.setBubble('hi'); e.react('?'); e.setDrowsy(true);
//   e.setLook(look)   // restyle + a little spin and sparkle to confirm
import { PIXI, C, label, box, shade, bubble as bubbleShape } from './draw.js';
import { HAIR_STYLES, HAIR_COLORS, SKINS, SHIRT_COLORS } from './lookOptions.mjs';

const PANTS = [0x2f2d4a, 0x413e68, 0x3a3f55, 0x4b4453];
const TIE = [0xb3261e, 0x3e9b6a, 0xf5b82e, 0x817bce, 0x2f6fb3];
const HEAD_Y = -112;
export const BUBBLE_Y = HEAD_Y - 48;
const RAD = Math.PI / 180;

function hash(str) {
  let h = 2166136261;
  for (const ch of str.toLowerCase()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

// Default look (Troy, 2026-11-28): until someone customizes, everyone wears the same gender-neutral office
// uniform: no hair (Troy: generic NPCs have no hair), a plain lavender company shirt (no tie: Troy, ties are a
// !look option, not the uniform), lanyard and ID badge, charcoal trousers.
// No gender and no race assigned: the skin is one non-human company lavender-grey for everyone (Troy,
// 2026-11-28); a real tone is the viewer's own pick (!look skin 1-6).
// Once they set anything with !look (or the panel), their own picks apply and unpicked pieces come from
// their username as before. !look reset puts them back in uniform.
const LOOK_KEYS = ['hair', 'hairColor', 'skin', 'top', 'bottom', 'shirt', 'tie', 'extras', 'seed'];
export const isUniform = (look = {}) => !LOOK_KEYS.some((k) => look[k] != null);

// A saved look (may be empty) -> everything needed to draw.
export function resolveLook(name, look = {}) {
  if (isUniform(look)) {
    return {
      skin: 0xd8d2ea, hairStyle: 'bald', hair: HAIR_COLORS.brown,
      shirt: SHIRT_COLORS.lavender, top: 'shirt', tie: false, bottom: 'trousers', extras: new Set(),
      pants: 0x3a3848, accent: 0x5a3a8c, pronouns: look.pronouns || '',
    };
  }
  // every piece someone hasn't picked with !look comes from their username (the same every stream);
  // !look random changes the seed for a fresh roll
  const seed = look.seed == null ? '' : `#${look.seed}`;
  const h = hash(name + seed), h2 = hash(`~${name}${seed}`);
  const natural = ['black', 'brown', 'auburn', 'blonde', 'grey', 'red'];
  const shirts = ['white', 'lavender', 'blue', 'mint', 'peach', 'yellow', 'pink'];
  const tops = ['shirt', 'shirt', 'shirt', 'blouse', 'sweater', 'hoodie'];
  const bottoms = ['trousers', 'trousers', 'trousers', 'skirt', 'skirt', 'shorts'];
  const top = look.top || tops[(h >>> 15) % tops.length];
  const extras = look.extras ? new Set(look.extras.filter((x) => x !== 'beard')) : new Set([
    (h2 >>> 6) % 5 === 0 && 'glasses', (h2 >>> 9) % 8 === 0 && 'freckles', (h2 >>> 12) % 9 === 0 && 'earrings',
    (h2 >>> 18) % 12 === 0 && 'bow',
  ].filter(Boolean));
  return {
    skin: look.skin ? SKINS[look.skin - 1] : SKINS[h % SKINS.length],
    hairStyle: look.hair || HAIR_STYLES[(h >>> 3) % 9],   // random picks stay on the first 9 styles, so nobody's look changed when more were added
    hair: HAIR_COLORS[look.hairColor] ?? HAIR_COLORS[natural[(h >>> 7) % natural.length]],
    shirt: SHIRT_COLORS[look.shirt] ?? SHIRT_COLORS[shirts[(h >>> 11) % shirts.length]],
    top,
    tie: look.tie ?? (top === 'shirt' && h2 % 3 !== 0),
    bottom: look.bottom || bottoms[(h2 >>> 3) % bottoms.length],
    extras,
    pants: PANTS[(h2 >>> 21) % PANTS.length],
    accent: TIE[(h2 >>> 24) % TIE.length],
    pronouns: look.pronouns || '',
  };
}

// the CEO's look comes from Troy's PNGTuber, not from !look
export function ceoLook(L) {
  return { ...L, skin: 0xf1c6a5, hairStyle: 'short', hair: 0xc8743a, shirt: 0x5a3a8c, top: 'hoodie', tie: false,
    bottom: 'trousers', pants: 0x2a2833, extras: new Set(['beard']), pronouns: '' };
}

export function drawEmployee(name, { role = '', look: saved = {}, briefcase = true } = {}) {   // briefcase: false on the work floor
  const isCeo = role === 'ceo';
  let L = isCeo ? ceoLook(resolveLook(name, {})) : resolveLook(name, saved);
  const ink = { width: 4, color: C.ink, join: 'round' };
  const thin = { width: 3, color: C.ink, join: 'round', cap: 'round' };

  const root = new PIXI.Container();
  const shadow = root.addChild(new PIXI.Graphics());
  shadow.ellipse(0, 0, 30, 7).fill({ color: C.ink, alpha: 0.25 });
  const figure = root.addChild(new PIXI.Container()); // flipped for left-facing side pose
  const legL = figure.addChild(new PIXI.Graphics());
  const legR = figure.addChild(new PIXI.Graphics());
  const body = figure.addChild(new PIXI.Container()); // bobs while walking
  const gBack = body.addChild(new PIXI.Graphics());   // hair that hangs behind the head and shoulders
  const g = body.addChild(new PIXI.Graphics());
  const sparkle = root.addChild(new PIXI.Graphics()); // !look confirmation

  // name tag (+ pronouns, + role) under the feet; hidden while they're still in the elevator
  const tags = root.addChild(new PIXI.Container());
  const tag = label(name, { font: 'Exo 2', weight: '800', size: 16, fill: C.cream, y: 22 });
  const tagBg = tags.addChild(new PIXI.Graphics());
  tagBg.roundRect(-tag.width / 2 - 8, 12, tag.width + 16, 22, 11).fill({ color: C.ink, alpha: 0.85 });
  tags.addChild(tag);
  const pronounTag = tags.addChild(new PIXI.Container());
  function drawPronouns() {
    for (const ch of pronounTag.removeChildren()) ch.destroy();
    if (!L.pronouns) return;
    const t = label(L.pronouns, { font: 'Exo 2', weight: '800', size: 13, fill: C.ink, ax: 0, y: 23 });
    const x = tag.width / 2 + 12;
    t.x = x + 7;
    pronounTag.addChild(new PIXI.Graphics()).roundRect(x, 14, t.width + 14, 18, 9).fill(C.lilac);
    pronounTag.addChild(t);
  }
  drawPronouns();
  if (isCeo) {
    tagBg.clear();
    tagBg.roundRect(-tag.width / 2 - 10, 11, tag.width + 20, 24, 12).fill(0xf5b82e).stroke({ width: 3, color: C.ink });
    tag.style.fill = C.ink;
  }
  if (role === 'mod' || role === 'vip' || role === 'sub') {
    const roleTxt = role === 'mod' ? 'SECURITY' : role === 'vip' ? 'VIP' : 'INVESTOR';
    const rl = label(roleTxt, { size: 12, fill: role === 'vip' ? 0xf5b82e : C.cream, spacing: 1, y: 46 });
    const rb = tags.addChild(new PIXI.Graphics());
    rb.roundRect(-rl.width / 2 - 7, 37, rl.width + 14, 18, 9).fill(role === 'sub' ? C.purple : C.ink);
    tags.addChild(rl);
  }

  const zzz = root.addChild(label('z Z z', { font: 'Exo 2', weight: '900', size: 22, fill: C.purple, x: 44, y: HEAD_Y - 36 }));
  zzz.visible = false;

  // speech bubble above the head
  const bubble = root.addChild(new PIXI.Container());
  bubble.y = BUBBLE_Y;
  bubble.visible = false;
  const bubBg = bubble.addChild(new PIXI.Graphics());
  const bubTxt = bubble.addChild(label('', { font: 'Exo 2', weight: '800', size: 20, fill: C.ink, ay: 1 }));
  bubTxt.style.wordWrap = true;
  bubTxt.style.wordWrapWidth = 260;
  bubTxt.style.align = 'center';

  let pose = 'front', dir = 1, look = false, drowsy = false, phase = 0, spin = 0;

  // ---------- legs, shoes, bottoms ----------
  function drawLegs() {
    legL.clear(); legR.clear();
    const xs = pose === 'side' ? [-11, 1] : [-17, 3];
    [legL, legR].forEach((gr, i) => {
      const x = xs[i];
      if (L.bottom === 'trousers') gr.roundRect(x, -34, 14, 34, 6).fill(L.pants).stroke(ink);
      else {
        gr.roundRect(x + 2, -34, 10, 34, 5).fill(L.skin).stroke(ink);
        if (L.bottom === 'shorts') gr.roundRect(x, -34, 14, 15, 5).fill(L.pants).stroke(ink);
      }
      gr.roundRect(pose === 'side' ? x : x - 1, -6, pose === 'side' ? 18 : 16, 8, 4).fill(C.ink); // shoe
    });
  }

  // ---------- hair ----------
  const capFront = (dy) => [-31, HEAD_Y + dy, -24, HEAD_Y - 26, 0, HEAD_Y - 32, 24, HEAD_Y - 26, 31, HEAD_Y + dy, 20, HEAD_Y - 18, -20, HEAD_Y - 18];
  function hairBehind() { // drawn before the body: hangs behind the head and shoulders
    const y = HEAD_Y, s = L.hairStyle;
    if (pose === 'front') {
      if (s === 'long') gBack.roundRect(-35, y - 26, 70, 70, 22).fill(L.hair).stroke(ink);
      else if (s === 'bob') gBack.roundRect(-35, y - 24, 70, 44, 18).fill(L.hair).stroke(ink);
      else if (s === 'ponytail') gBack.ellipse(31, y + 6, 10, 22).fill(L.hair).stroke(ink);
    } else if (pose === 'side') {
      if (s === 'long') gBack.roundRect(-37, y - 20, 32, 66, 16).fill(L.hair).stroke(ink);
      else if (s === 'bob') gBack.roundRect(-36, y - 18, 30, 40, 14).fill(L.hair).stroke(ink);
      else if (s === 'ponytail') gBack.ellipse(-36, y + 8, 9, 22).fill(L.hair).stroke(ink);
    }
  }
  function hairFront() {
    const y = HEAD_Y, s = L.hairStyle;
    if (s === 'short') g.roundRect(-30, y - 33, 60, 22, 10).fill(L.hair).stroke(ink);
    else if (s === 'swoop') g.poly([-31, y - 4, -26, y - 26, -8, y - 34, 22, y - 30, 31, y - 8, 14, y - 20, -14, y - 16]).fill(L.hair).stroke(ink);
    else if (s === 'bun') { g.circle(0, y - 36, 13).fill(L.hair).stroke(ink); g.poly(capFront(-2)).fill(L.hair).stroke(ink); }
    else if (s === 'curly') for (const [x, yy] of [[-22, -22], [-8, -30], [8, -30], [22, -22], [28, -8], [-28, -8]]) g.circle(x, y + yy, 11).fill(L.hair).stroke(thin);
    else if (s === 'long' || s === 'bob') {
      const d = s === 'long' ? 22 : 12;
      g.poly([-31, y + d, -34, y - 6, -27, y - 26, 0, y - 35, 27, y - 26, 34, y - 6, 31, y + d, 23, y + 2, 21, y - 14, 0, y - 20, -21, y - 14, -23, y + 2]).fill(L.hair).stroke(ink);
    } else if (s === 'ponytail') {
      g.poly(capFront(-2)).fill(L.hair).stroke(ink);
      g.circle(29, y - 10, 4).fill(L.accent).stroke({ width: 2, color: C.ink }); // hair tie
    } else if (s === 'buzz') {
      g.moveTo(Math.cos(200 * RAD) * 31, y + Math.sin(200 * RAD) * 31).arc(0, y, 31, 200 * RAD, 340 * RAD)
        .quadraticCurveTo(0, y - 24, Math.cos(200 * RAD) * 31, y + Math.sin(200 * RAD) * 31).closePath()
        .fill({ color: L.hair, alpha: 0.85 }).stroke(thin);
    } else g.circle(-10, y - 16, 6).fill({ color: 0xffffff, alpha: 0.5 }); // bald: a shine
  }
  // three-quarter view (facing right): a cap over the crown and down the back, face left clear
  function hairSide() {
    const y = HEAD_Y, s = L.hairStyle;
    if (s === 'bald') { g.circle(-8, y - 18, 6).fill({ color: 0xffffff, alpha: 0.5 }); return; }
    const a0 = -40 * RAD, a1 = (s === 'buzz' ? 115 : 130) * RAD;
    g.moveTo(Math.cos(a0) * 31, y + Math.sin(a0) * 31).arc(0, y, 31, a0, a1, true)
      .quadraticCurveTo(s === 'buzz' ? -8 : -12, s === 'buzz' ? y - 18 : y - 12, Math.cos(a0) * 31, y + Math.sin(a0) * 31)
      .closePath().fill({ color: L.hair, alpha: s === 'buzz' ? 0.85 : 1 }).stroke(ink);
    if (s === 'short') g.roundRect(-24, y - 37, 46, 14, 7).fill(L.hair).stroke(ink);
    else if (s === 'swoop' || s === 'long' || s === 'bob') g.poly([8, y - 31, 32, y - 12, 15, y - 19]).fill(L.hair).stroke(thin);
    else if (s === 'bun') g.circle(-24, y - 24, 12).fill(L.hair).stroke(ink);
    else if (s === 'ponytail') g.circle(-27, y - 8, 4).fill(L.accent).stroke({ width: 2, color: C.ink });
    else if (s === 'curly') for (const deg of [-60, -100, -140, -180, 150]) g.circle(Math.cos(deg * RAD) * 26, y + Math.sin(deg * RAD) * 26, 10).fill(L.hair).stroke(thin);
  }
  function hairFromBehind() {
    const y = HEAD_Y, s = L.hairStyle;
    if (s === 'bald') { g.circle(-8, y - 14, 6).fill({ color: 0xffffff, alpha: 0.5 }); return; }
    if (s === 'long') g.roundRect(-33, y - 30, 66, 76, 22).fill(L.hair).stroke(ink);
    else if (s === 'bob') g.roundRect(-33, y - 30, 66, 50, 20).fill(L.hair).stroke(ink);
    else g.ellipse(0, y - 5, 31, 27).fill({ color: L.hair, alpha: s === 'buzz' ? 0.85 : 1 }).stroke(ink);
    if (s === 'bun') g.circle(0, y - 20, 13).fill(L.hair).stroke(ink);
    if (s === 'ponytail') { g.circle(0, y + 2, 4).fill(L.accent); g.roundRect(-7, y + 4, 14, 34, 7).fill(L.hair).stroke(ink); }
    if (s === 'curly') for (const [x, yy] of [[-22, -18], [0, -26], [22, -18], [-26, 0], [26, 0], [0, -6]]) g.circle(x, y + yy, 11).fill(L.hair).stroke(thin);
  }

  // ---------- lanyard: two straps in a V to a clip, ID card below ----------
  const strap = role === 'mod' ? C.ink : role === 'vip' || isCeo ? 0xf5b82e : C.purpleLight;
  function idBadge(cx, top, side = false) {
    const st = { width: 4, color: strap, cap: 'round' };
    if (side) { g.moveTo(cx - 6, -83).lineTo(cx - 1, top).stroke(st); g.moveTo(cx + 6, -83).lineTo(cx + 1, top).stroke(st); }
    else { g.moveTo(cx - 12, -83).lineTo(cx - 2, top).stroke(st); g.moveTo(cx + 12, -83).lineTo(cx + 2, top).stroke(st); }
    g.roundRect(cx - 4, top - 2, 8, 6, 2).fill(C.steel).stroke({ width: 2, color: C.ink });
    const w = side ? 14 : 18, hh = 22, x0 = cx - w / 2, y0 = top + 4;
    g.roundRect(x0, y0, w, hh, 3).fill(role === 'vip' || isCeo ? 0xf5b82e : 0xffffff).stroke({ width: 3, color: C.ink });
    g.rect(x0 + 3, y0 + 4, side ? 5 : 7, 8).fill(L.skin);
    g.rect(x0 + 3, y0 + 15, w - 6, 2).fill(C.purpleLight);
    if (!side) g.rect(x0 + 12, y0 + 5, 3, 2).fill(C.purpleLight).rect(x0 + 12, y0 + 9, 3, 2).fill(C.purpleLight);
  }

  // ---------- the whole figure ----------
  function draw() {
    g.clear(); gBack.clear();
    drawLegs();
    figure.scale.x = pose === 'side' ? dir : 1;
    const y = HEAD_Y, side = pose === 'side', back = pose === 'back';
    const dark = shade(L.shirt, 0.78);
    hairBehind();
    // hood sits behind the neck
    if (L.top === 'hoodie' && !back) g.roundRect(side ? -26 : -22, -95, side ? 32 : 44, 18, 9).fill(dark).stroke(ink);
    // skirt (the torso covers its waistband)
    if (L.bottom === 'skirt') g.poly(side ? [-20, -36, 20, -36, 27, -14, -25, -14] : [-25, -36, 25, -36, 31, -14, -31, -14]).fill(L.pants).stroke(ink);
    // arms (front/back: both; side: only the near one, drawn after the torso)
    const arm = (x, yy) => {
      g.roundRect(x, yy, 14, 40, 7).fill(L.shirt).stroke(ink);
      if (L.top === 'sweater' || L.top === 'hoodie') g.rect(x + 2, yy + 31, 10, 5).fill(dark);   // cuff
      g.circle(x + 7, yy + 42, 6).fill(L.skin).stroke(thin);
    };
    if (!side) { arm(-36, -78); arm(22, -78); }
    // torso
    if (side) g.roundRect(-20, -84, 40, 56, 14).fill(L.shirt).stroke(ink);
    else g.roundRect(-25, -84, 50, 56, 14).fill(L.shirt).stroke(ink);
    const cx = side ? 11 : 0;          // centre line of the chest (side view: towards the front)
    if (L.top === 'sweater' || L.top === 'hoodie') g.rect(side ? -19 : -24, -38, side ? 38 : 48, 7).fill(dark); // ribbed hem
    if (back) {
      if (L.top === 'hoodie') g.roundRect(-20, -97, 40, 26, 10).fill(dark).stroke(ink);
      else g.moveTo(-11, -82).quadraticCurveTo(0, -77, 11, -82).stroke(thin);
    } else {
      if (L.top === 'shirt') g.poly([cx - 9, -84, cx, -74, cx + 9, -84]).fill(0xffffff).stroke(thin);
      if (L.top === 'blouse') {
        g.ellipse(cx - 6, -82, 7, 5).fill(0xffffff).stroke({ width: 2, color: C.ink });
        g.ellipse(cx + 6, -82, 7, 5).fill(0xffffff).stroke({ width: 2, color: C.ink });
        for (const by of [-72, -62, -52]) g.circle(cx, by, 1.8).fill(C.ink);
      }
      if (L.top === 'sweater') g.ellipse(cx, -84, 11, 5).fill(dark).stroke({ width: 2, color: C.ink });
      if (L.top === 'hoodie') {
        g.roundRect(cx - 15, -54, 30, 13, 5).fill(dark).stroke({ width: 2, color: C.ink });   // pocket
        g.moveTo(cx - 5, -83).lineTo(cx - 6, -68).moveTo(cx + 5, -83).lineTo(cx + 6, -68).stroke({ width: 2, color: C.cream, cap: 'round' });
      }
      if (L.tie && (L.top === 'shirt' || L.top === 'blouse')) {
        g.poly(side ? [8, -76, 14, -76, 15, -52, 11, -45, 7, -52] : [-4, -76, 4, -76, 6, -50, 0, -42, -6, -50]).fill(L.accent).stroke(thin);
      }
      idBadge(cx, -61, side);
    }
    if (side) arm(-15, -79);
    // head
    g.circle(0, y, 31).fill(L.skin).stroke(ink);
    if (back) hairFromBehind();
    else if (side) hairSide();
    else hairFront();
    // face and extras
    if (!back) {
      const fy = look ? -9 : 0;
      const ex = side ? [6, 20] : [-11, 11];
      const mx = side ? 15 : 0;
      if (false && L.extras.has('beard')) {   // beards are off for 2D characters (they don't read well)
        // a jawline beard: a thin crescent along the chin that stays clear of the mouth
        const [b0, b1] = side ? [0, 112] : [25, 155];
        g.moveTo(Math.cos(b0 * RAD) * 31, y + Math.sin(b0 * RAD) * 31).arc(0, y, 31, b0 * RAD, b1 * RAD)
          .quadraticCurveTo(side ? 12 : 0, y + 27, Math.cos(b0 * RAD) * 31, y + Math.sin(b0 * RAD) * 31).closePath().fill(L.hair).stroke(thin);
      }
      if (L.extras.has('freckles')) {
        const pts = side ? [[22, 7], [26, 10], [3, 8], [7, 11]] : [[-19, 6], [-15, 9], [-21, 10], [15, 9], [19, 6], [21, 10]];
        for (const [x, yy] of pts) g.circle(x, y + yy, 1.6).fill({ color: 0x9c5a3c, alpha: 0.7 });
      }
      if (isCeo) {
        // the visor: steel frame, dark red lens, glowing reticle
        const vx = side ? -3 : -31, vw = side ? 35 : 62, cxv = side ? 15 : 0;
        g.roundRect(vx, y - 15 + fy, vw, 24, 11).fill(C.steel).stroke({ width: 4, color: C.ink });
        g.roundRect(vx + 5, y - 11 + fy, vw - 10, 16, 7).fill(0x4a0c14);
        g.circle(cxv, y - 3 + fy, 6).stroke({ width: 2, color: 0xff3a48 });
        g.moveTo(vx + 7, y - 3 + fy).lineTo(vx + vw - 7, y - 3 + fy).stroke({ width: 2, color: 0xff3a48 });
        g.moveTo(cxv, y - 10 + fy).lineTo(cxv, y + 4 + fy).stroke({ width: 2, color: 0xff3a48 });
        g.circle(cxv, y - 3 + fy, 2).fill(0xff8a92);
        if (!side) g.circle(-34, y - 3 + fy, 7).fill(C.steel).stroke({ width: 3, color: C.ink }); // ear piece
      } else if (role === 'mod') {
        if (side) g.roundRect(-2, y - 6 + fy, 32, 13, 5).fill(C.ink);
        else g.roundRect(ex[0] - 13, y - 6 + fy, ex[1] - ex[0] + 26, 13, 5).fill(C.ink);
        g.rect(ex[0] - 7, y - 4 + fy, 8, 3).fill({ color: 0xffffff, alpha: 0.6 });
      } else {
        if (drowsy && !look) for (const x of ex) g.moveTo(x - 4, y).lineTo(x + 4, y).stroke({ width: 3, color: C.ink, cap: 'round' });
        else for (const x of ex) {
          g.circle(x, y - 1 + fy, look ? 4.5 : 3.5).fill(look ? 0xffffff : C.ink);
          if (look) g.circle(x, y - 3 + fy, 2.5).fill(C.ink).circle(x, y - 1 + fy, 4.5).stroke({ width: 2, color: C.ink });
        }
        if (L.extras.has('glasses')) {
          for (const x of ex) g.circle(x, y - 1 + fy, 8).fill({ color: 0xffffff, alpha: 0.18 }).stroke({ width: 3, color: C.ink });
          g.moveTo(ex[0] + 8, y - 2 + fy).lineTo(ex[1] - 8, y - 2 + fy).stroke({ width: 3, color: C.ink });
          if (side) g.moveTo(ex[0] - 8, y - 2 + fy).lineTo(-12, y - 4).stroke({ width: 3, color: C.ink });
        }
      }
      if (isCeo && !look) { g.moveTo(mx - 10, y + 11).quadraticCurveTo(mx, y + 24, mx + 10, y + 11).closePath().fill(0x7a2430).stroke({ width: 3, color: C.ink, join: 'round' }); }
      else if (look) g.circle(mx, y + 11 + fy, 4).fill(C.ink);
      else if (drowsy) g.ellipse(mx, y + 14, 5, 4).fill(C.ink);
      else g.moveTo(mx - 6, y + 13).quadraticCurveTo(mx, y + 18, mx + 6, y + 13).stroke({ width: 3, color: C.ink, cap: 'round' });
      if (L.extras.has('earrings')) for (const x of side ? [-14] : [-30, 30]) g.circle(x, y + 14, 3.5).fill(0xf5b82e).stroke({ width: 2, color: C.ink });
    }
    if (L.extras.has('bow')) {
      const [bx, by] = back ? [12, y - 28] : side ? [-6, y - 33] : [17, y - 29];
      g.poly([bx, by, bx - 13, by - 8, bx - 13, by + 8]).fill(L.accent).stroke({ width: 2, color: C.ink });
      g.poly([bx, by, bx + 13, by - 8, bx + 13, by + 8]).fill(L.accent).stroke({ width: 2, color: C.ink });
      g.circle(bx, by, 4).fill(L.accent).stroke({ width: 2, color: C.ink });
    }
    // briefcase for subs (Investors)
    if (role === 'sub' && briefcase) {
      const bx = side ? -25 : 30;
      g.roundRect(bx, -46, 34, 26, 4).fill(0x6b4a2e).stroke(ink);
      g.roundRect(bx + 10, -52, 14, 8, 3).stroke(thin);
      g.rect(bx, -36, 34, 3).fill(0xf5b82e);
    }
  }
  draw();

  let reactTimer = 0, savedBubble = '';
  function showBubble(text) {
    bubTxt.text = text.length > 80 ? text.slice(0, 79).trimEnd() + '…' : text;
    bubTxt.y = -14;
    const w = Math.max(56, bubTxt.width + 28), hh = bubTxt.height + 20;
    bubBg.clear();
    bubbleShape(bubBg, -w / 2, -hh - 4, w, hh, { r: 14, tailX: 0, tipY: 10, half: 10, stroke: 4, shadow: 4 });
    bubble.visible = true;
  }

  return Object.assign(root, {
    bubble,
    tags,
    get pose() { return pose; },
    setPose(p, d = dir) { if (p === pose && d === dir) return; pose = p; dir = d; draw(); },
    setTagVisible(on) { tags.visible = on; },
    // something in front (a desk, the shredder) would hide the tag at their feet: show it above their head
    // instead, and lift the speech bubble clear of it
    setTagAbove(on) {
      if (on === !!root.tagAbove) return;
      root.tagAbove = on;
      tags.y = on ? HEAD_Y - 92 : 0;
      root.bubbleBase = on ? BUBBLE_Y - 62 : undefined;
      bubble.y = root.bubbleBase ?? BUBBLE_Y;
      zzz.y = on ? HEAD_Y - 36 - 62 : HEAD_Y - 36;
    },
    setLookUp(on) { if (on === look) return; look = on; draw(); },
    setDrowsy(on) { if (on === drowsy) return; drowsy = on; zzz.visible = on; draw(); },
    setBubble(text) { savedBubble = text || ''; if (reactTimer > 0) return; if (text) showBubble(text); else bubble.visible = false; },
    // restyle (from !look / !pronouns) with a quick spin and sparkle to confirm
    setLook(newLook, { celebrate = true } = {}) {
      if (isCeo) return;
      L = resolveLook(name, newLook || {});
      drawPronouns();
      draw();
      if (celebrate) spin = 0.9;
    },
    // a quick reaction ("?", "…") that replaces the bubble for a moment
    react(text, secs = 1.6) { reactTimer = secs; showBubble(text); },
    step(dt, walking) {
      if (reactTimer > 0) { reactTimer -= dt; if (reactTimer <= 0) { if (savedBubble) showBubble(savedBubble); else bubble.visible = false; } }
      if (walking) {
        phase += dt * 9;
        legL.y = -Math.max(0, Math.sin(phase)) * 5;
        legR.y = -Math.max(0, -Math.sin(phase)) * 5;
        legL.x = pose === 'side' ? Math.sin(phase) * 5 : 0;
        legR.x = pose === 'side' ? -Math.sin(phase) * 5 : 0;
        body.y = -Math.abs(Math.sin(phase)) * 3;
      } else {
        legL.y = legR.y = 0;
        legL.x = legR.x = 0;
        body.y = drowsy ? Math.sin(phase += dt * 1.5) * 1.5 + 2 : 0;
      }
      if (zzz.visible) zzz.alpha = 0.5 + 0.5 * Math.sin(phase * 0.7);
      // confirmation spin: a full turn plus sparkles around the head
      sparkle.clear();
      if (spin > 0) {
        spin = Math.max(0, spin - dt);
        const k = 1 - spin / 0.9;
        const base = pose === 'side' ? dir : 1;
        figure.scale.x = spin > 0 ? base * Math.cos(k * Math.PI * 2) : base;
        for (let i = 0; i < 6; i++) {
          const a = k * 4 + (i / 6) * Math.PI * 2;
          sparkle.star(Math.cos(a) * 52, HEAD_Y + Math.sin(a) * 40, 4, 9, 3).fill({ color: 0xf5b82e, alpha: 1 - k });
        }
      }
    },
  });
}
