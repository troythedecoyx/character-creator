// Shared look for every Deception Industries set: thick ink outlines, flat fills,
// hard offset shadows. All sets are drawn in a 1920x1080 design space.
import * as PIXI from './pixi.min.mjs';

export { PIXI };

// the vertical Stage (vertical.html?layout=v) is 1080x1920; shared pieces that use W/H (elevator doors, lockdown) fit either
export const VERTICAL = typeof location !== 'undefined' && (new URLSearchParams(location.search).get('layout') === 'v' || /vertical\.html$/.test(location.pathname));   // (the web copy in Meld loads vertical.html without ?layout)
export const W = VERTICAL ? 1080 : 1920, H = VERTICAL ? 1920 : 1080;

// Troy's palette (2026-11-27): five colours, everything else is a tint or shade of them.
//   #413e68 deep   #817bce mid   #c7b9ff light   #f4f2ff pale   #171621 ink
// `accent` is the highlight colour (lit rows, rails, big LED headlines).
export const C = {
  ink: 0x171621,
  purple: 0x413e68,
  purpleLight: 0x817bce,
  lilac: 0xc7b9ff,
  lavender: 0xf4f2ff,
  lavenderDark: 0xe3ddff,
  accent: 0xc7b9ff,
  cream: 0xf4f2ff,
  steel: 0xd2cee8,
  green: 0x3e9b6a,
  greenLight: 0x52b680,
  red: 0xb3261e,
  floorLight: 0xf4f2ff,
  floorDark: 0xd9d1ff,
  glow: 0xf4f2ff,
};

/** Rounded box with ink outline and an optional hard shadow. */
export function box(g, x, y, w, h, { r = 0, fill = C.cream, stroke = 6, shadow = 0 } = {}) {
  if (shadow) g.roundRect(x + shadow, y + shadow, w, h, r).fill(C.ink);
  g.roundRect(x, y, w, h, r).fill(fill);
  if (stroke) g.roundRect(x, y, w, h, r).stroke({ width: stroke, color: C.ink, alignment: 0.5 });
  return g;
}

/** Circle with ink outline and an optional hard shadow. */
export function disc(g, x, y, radius, { fill = C.cream, stroke = 6, shadow = 0 } = {}) {
  if (shadow) g.circle(x + shadow, y + shadow, radius).fill(C.ink);
  g.circle(x, y, radius).fill(fill);
  if (stroke) g.circle(x, y, radius).stroke({ width: stroke, color: C.ink });
  return g;
}

/** Text in one of the two house fonts. Anchor defaults to centre. */
export function label(text, { font = 'Audiowide', size = 32, fill = C.ink, weight = '400', spacing = 0, ax = 0.5, ay = 0.5, x = 0, y = 0 } = {}) {
  const t = new PIXI.Text({
    text,
    style: { fontFamily: font, fontSize: size, fill, fontWeight: weight, letterSpacing: spacing },
    resolution: 2,
  });
  t.anchor.set(ax, ay);
  t.position.set(x, y);
  return t;
}

// ---------- depth (sets are more 3D than the flat avatar) ----------
// One-point perspective: the camera sits a little above centre, looking at the back wall.
export const VP = { x: 960, y: 340 };

/** Point pulled toward the vanishing point: the far end of something sticking out by k. */
export function toVP(x, y, k) {
  return [VP.x + (x - VP.x) / (1 + k), VP.y + (y - VP.y) / (1 + k)];
}

/** Darken (f < 1) or lighten toward white (f > 1) a colour. */
export function shade(c, f) {
  const ch = [(c >> 16) & 255, (c >> 8) & 255, c & 255].map((v) =>
    Math.round(f <= 1 ? v * f : v + (255 - v) * (f - 1)));
  return (ch[0] << 16) | (ch[1] << 8) | ch[2];
}

/**
 * A box seen in perspective. (x, y, w, h) is the face nearest the camera; k is how far the box
 * extends back toward the vanishing point. Only the sides the camera can actually see are drawn.
 */
export function prism(g, x, y, w, h, { k = 0.08, fill = C.cream, top, side, bottom, stroke = 6, r = 0 } = {}) {
  const x2 = x + w, y2 = y + h;
  const b = (px, py) => toVP(px, py, k);
  const face = (pts, color) => g.poly(pts).fill(color).stroke({ width: stroke, color: C.ink, join: 'round' });
  if (y > VP.y) face([x, y, x2, y, ...b(x2, y), ...b(x, y)], top ?? shade(fill, 1.18));
  if (y2 < VP.y) face([x, y2, x2, y2, ...b(x2, y2), ...b(x, y2)], bottom ?? shade(fill, 0.68));
  if (x > VP.x) face([x, y, x, y2, ...b(x, y2), ...b(x, y)], side ?? shade(fill, 0.78));
  if (x2 < VP.x) face([x2, y, x2, y2, ...b(x2, y2), ...b(x2, y)], side ?? shade(fill, 0.78));
  g.roundRect(x, y, w, h, r).fill(fill).stroke({ width: stroke, color: C.ink, alignment: 0.5 });
  return g;
}

export const ease = {
  outBack: (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
};

export const clamp01 = (v) => Math.max(0, Math.min(1, v));

/**
 * The lobby cactus (also its Employee of the Month portrait). Origin is where the plant meets the
 * soil; the flower sits at y = -250. Drawn as ink tubes, then green tubes on the same paths, so the
 * arms join seamlessly.
 */
export function cactus(gr) {
  const trunk = (p) => p.moveTo(0, -10).lineTo(0, -214);
  const armL = (p) => p.moveTo(0, -104).lineTo(-60, -104).lineTo(-60, -168);
  const armR = (p) => p.moveTo(0, -72).lineTo(54, -72).lineTo(54, -126);
  const tube = (path, width, color) => path(gr).stroke({ width, color, cap: 'round', join: 'round' });
  tube(armL, 44, C.ink); tube(armR, 44, C.ink); tube(trunk, 70, C.ink);
  tube(armL, 34, C.green); tube(armR, 34, C.green); tube(trunk, 60, C.green);
  // ribs and highlights
  gr.moveTo(-12, -24).lineTo(-12, -204).stroke({ width: 4, color: 0x2f7d55, cap: 'round' });
  gr.moveTo(12, -24).lineTo(12, -204).stroke({ width: 4, color: 0x2f7d55, cap: 'round' });
  gr.moveTo(-22, -40).lineTo(-22, -180).stroke({ width: 5, color: C.greenLight, cap: 'round' });
  gr.moveTo(-60, -116).lineTo(-60, -160).stroke({ width: 4, color: 0x2f7d55, cap: 'round' });
  gr.moveTo(54, -84).lineTo(54, -118).stroke({ width: 4, color: 0x2f7d55, cap: 'round' });
  // spines
  for (const [x, y, dx] of [[-31, -60, -1], [31, -40, 1], [-31, -150, -1], [31, -170, 1], [31, -110, 1], [-31, -200, -1],
    [-78, -140, -1], [-42, -150, 1], [72, -110, 1], [36, -100, -1]]) {
    gr.moveTo(x, y).lineTo(x + dx * 10, y - 5).stroke({ width: 3, color: C.ink, cap: 'round' });
    gr.moveTo(x, y + 8).lineTo(x + dx * 10, y + 12).stroke({ width: 3, color: C.ink, cap: 'round' });
  }
  // flower on top
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    disc(gr, Math.cos(a) * 13, -250 + Math.sin(a) * 13, 11, { fill: 0xf08bb4, stroke: 4 });
  }
  disc(gr, 0, -250, 8, { fill: C.accent, stroke: 4 });
  return gr;
}

/** The cactus's pot, same origin as cactus(): rim at y -10..18, base at y 104. */
export function cactusPot(gr) {
  gr.poly([-52, 10, 52, 10, 38, 104, -38, 104]).fill(C.accent).stroke({ width: 5, color: C.ink, join: 'round' });
  box(gr, -62, -10, 124, 28, { r: 8, fill: C.accent, stroke: 5 });
  return gr;
}

/**
 * Speech bubble drawn as ONE outline: a rounded box whose top or bottom edge runs out to the tail's
 * point and back, so the tail is part of the bubble rather than a separate shape stuck on.
 *   bubble(g, left, top, w, h, { r, tailX, tipY, half, fill, stroke, shadow })
 * tipY above the box = tail on the top edge; below the box = tail on the bottom edge.
 */
export function bubble(g, left, top, w, h, { r = 16, tailX, tipY, half = 18, fill = C.cream, stroke = 5, shadow = 6 } = {}) {
  const right = left + w, bottom = top + h;
  const tx = Math.min(right - r - half, Math.max(left + r + half, tailX ?? left + w / 2));
  const onTop = tipY < top;
  const path = (dx, dy) => {
    g.moveTo(left + r + dx, top + dy);
    if (onTop) g.lineTo(tx - half + dx, top + dy).lineTo(tx + dx, tipY + dy).lineTo(tx + half + dx, top + dy);
    g.lineTo(right - r + dx, top + dy).arcTo(right + dx, top + dy, right + dx, top + r + dy, r)
      .lineTo(right + dx, bottom - r + dy).arcTo(right + dx, bottom + dy, right - r + dx, bottom + dy, r);
    if (!onTop) g.lineTo(tx + half + dx, bottom + dy).lineTo(tx + dx, tipY + dy).lineTo(tx - half + dx, bottom + dy);
    g.lineTo(left + r + dx, bottom + dy).arcTo(left + dx, bottom + dy, left + dx, bottom - r + dy, r)
      .lineTo(left + dx, top + r + dy).arcTo(left + dx, top + dy, left + r + dx, top + dy, r)
      .closePath();
  };
  if (shadow) { path(shadow, shadow); g.fill(C.ink); }
  path(0, 0);
  g.fill(fill).stroke({ width: stroke, color: C.ink, join: 'round' });
  return g;
}

// ---------- lived-in pass (2026-12-04) ----------
// Troy: "polish the design of our scenes to make them less AI looking". The ink outlines and hard shadows stay;
// rooms get real materials (warm wood, brass, plaster) next to the brand purples, light that falls somewhere,
// and a little grain so the flat fills stop looking like clip-art.
export const M = {
  wood: 0x9a6a48, woodLight: 0xb98660, woodDark: 0x6b4430, woodGrain: 0x7f5539,
  brass: 0xcaa25e, brassDark: 0x8f6d35,
  plaster: 0xebe5ef, plasterShade: 0xd9d1e3,
  stone: 0xd6cfd8, stoneDark: 0xc3bacb, grout: 0x9f95ab,
  warmLight: 0xfff1d6,
  paper: 0xfbf8f1,
  leaf: 0x3f8a5c, leafDark: 0x2e6a45,
};

/** Soft light (or shadow) pool: a blurred ellipse. mode 'add' for light, 'normal' for shadow. */
export function pool(parent, x, y, rx, ry, { color = M.warmLight, alpha = 0.25, blur = 40, add = true } = {}) {
  const gr = parent.addChild(new PIXI.Graphics());
  gr.ellipse(x, y, rx, ry).fill(color);
  gr.filters = [new PIXI.BlurFilter({ strength: blur })];
  gr.alpha = alpha;
  if (add) gr.blendMode = 'add';
  return gr;
}

/** A light cone from a ceiling fixture down to the floor (very faint, additive). */
export function cone(parent, x, yTop, wTop, yBot, wBot, { color = M.warmLight, alpha = 0.07 } = {}) {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const cx = c.getContext('2d');
  const gr = cx.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  cx.fillStyle = gr; cx.fillRect(0, 0, 4, 256);
  const g = parent.addChild(new PIXI.Graphics());
  g.poly([x - wTop / 2, yTop, x + wTop / 2, yTop, x + wBot / 2, yBot, x - wBot / 2, yBot])
    .fill({ texture: PIXI.Texture.from(c), color, textureSpace: 'local' });
  g.alpha = alpha;
  g.blendMode = 'add';
  return g;
}

/** Film grain over the whole set: breaks up the perfectly flat fills. Static, cheap. */
export function grain(parent, { alpha = 0.06 } = {}) {
  const S = 256, c = document.createElement('canvas');
  c.width = S; c.height = S;
  const cx = c.getContext('2d'), img = cx.createImageData(S, S);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  cx.putImageData(img, 0, 0);
  const t = PIXI.Texture.from(c);
  t.source.addressMode = 'repeat';
  const s = parent.addChild(new PIXI.TilingSprite({ texture: t, width: W, height: H }));
  s.alpha = alpha;
  s.blendMode = 'overlay';
  return s;
}

/** Deterministic little random (so a set's "wear" is the same every launch). */
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/**
 * The CEO's desk, drawn in the house style (2026-12-04; replaces the 3D render props/ceo-desk.png).
 * Origin = the centre of the desk's feet on the floor; at scale 1 it matches the old sprite at 0.854:
 * desktop at y -194, 618 wide. The THE CEO plaque is added by each scene at y -92 (inside the middle panel).
 */
export function ceoDesk() {
  const v = new PIXI.Container();
  const g = v.addChild(new PIXI.Graphics());
  const o = (w = 5) => ({ width: w, color: C.ink, join: 'round' });
  // the desktop: its top surface (y -196..-188: everything on the desk stands on this) and its front edge
  g.roundRect(-312, -198, 624, 24, 6).fill(M.wood).stroke(o(6));
  g.rect(-306, -196, 612, 8).fill(M.woodLight);
  g.moveTo(-312, -187).lineTo(312, -187).stroke(o(3));
  // on the desk (Troy, 2026-12-15): only the PA clock radio (left, drawn by the scene), the coffee (middle, by the scene) and this lamp (right)
  // a jointed desk lamp in mustard enamel (Troy, 2026-12-22: "redesign the desk lamp"; it was a green banker's lamp),
  // leaning in over the desk. Thick base with the arm's joint tucked behind it; no bulb and no beam of light (Troy, same day). (its elbow stays left of the desk's end, clear of the game window)
  const EN = 0xf0b03a, ED = 0xc98a22, A = [252, -214], B = [288, -268], D = [232, -322];
  const rod = (p, q, d) => { const n = Math.hypot(q[0] - p[0], q[1] - p[1]), ux = ((p[1] - q[1]) / n) * d, uy = ((q[0] - p[0]) / n) * d;
    for (const s of [-1, 1]) g.moveTo(p[0] + ux * s, p[1] + uy * s).lineTo(q[0] + ux * s, q[1] + uy * s).stroke({ width: 8, color: C.ink, cap: 'round' }).moveTo(p[0] + ux * s, p[1] + uy * s).lineTo(q[0] + ux * s, q[1] + uy * s).stroke({ width: 3.5, color: C.steel, cap: 'round' }); };
  rod(A, B, 5); rod(B, D, 5);
  for (let i = 0; i < 7; i++) { const t = 0.2 + i * 0.07, x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t; g.moveTo(x - 7, y - 4).lineTo(x + 7, y + 3).stroke({ width: 3, color: C.ink, cap: 'round' }); }   // the spring
  g.circle(B[0], B[1], 8).fill(ED).stroke(o(4));                                                      // the elbow
  // the base, in front of the arm: a heavy two-step foot
  g.roundRect(228, -232, 48, 20, 9).fill(EN).stroke(o(5));
  g.roundRect(200, -219, 104, 25, 9).fill(EN).stroke(o(5)).roundRect(205, -205, 94, 8, 4).fill(ED);
  g.moveTo(212, -211).lineTo(262, -211).stroke({ width: 4, color: 0xffe0a0, cap: 'round' });
  // the shade: a bell tipped toward the desk, a cap on top
  const S = v.addChild(new PIXI.Container()), h = S.addChild(new PIXI.Graphics()); S.position.set(D[0], D[1]); S.rotation = 0.55;
  h.roundRect(-13, -14, 26, 20, 6).fill(ED).stroke(o(4));
  h.moveTo(-15, 4).quadraticCurveTo(-20, 28, -42, 48).lineTo(42, 48).quadraticCurveTo(20, 28, 15, 4).closePath().fill(EN).stroke(o(5));
  h.moveTo(-10, 13).quadraticCurveTo(-13, 28, -25, 40).stroke({ width: 4, color: 0xffe0a0, cap: 'round' });
  const f = v.addChild(new PIXI.Graphics());
  // body: the FRONT of the desk (the side facing the room; the drawers are on Troy's side): three raised wood
  // panels with a moulding, the middle one wider for the plaque
  f.rect(-298, -174, 596, 174).fill(M.wood).stroke(o(6));            // stands straight on the floor
  f.rect(-292, -172, 584, 8).fill({ color: C.ink, alpha: 0.18 });   // shadow under the lip
  for (const [x1, x2] of [[-282, -150], [-134, 134], [150, 282]]) {
    f.roundRect(x1, -154, x2 - x1, 132, 8).fill(shade(M.wood, 0.9)).stroke(o(4));
    f.roundRect(x1 + 10, -144, x2 - x1 - 20, 112, 5).fill(shade(M.wood, 1.06)).stroke({ width: 2, color: M.woodGrain });
  }
  return v;
}

// A wire waste basket with crumpled memos settled inside it (Troy, 2026-12-16: the trash sits in the basket, not on
// top of it). The balls are dropped in one at a time and come to rest on the bottom, the sloped sides and each other,
// then the front of the mesh is drawn over them. Local coordinates: (0, 0) is the middle of the basket's base on the
// floor; it's 112 wide and 118 tall at scale 1.
export function wasteBasket({ balls = 5, seed = 5 } = {}) {
  const g = new PIXI.Graphics();
  const ink = C.ink, fy = 0, top = -118, wT = 56, wB = 42;
  const halfW = (y) => wT + ((wB - wT) * (y - top)) / (fy - top);   // inside half-width at height y
  g.ellipse(0, fy, 58, 10).fill({ color: ink, alpha: 0.2 });
  // the inside: the back of the basket, darker
  g.poly([-wT, top, wT, top, wB, fy, -wB, fy]).fill(0x2b2940);
  const back = { width: 2, color: 0x6f6a8a };
  for (let i = 1; i < 8; i++) { const t = i / 8; g.moveTo(-wT + 2 * wT * t, top + 6).lineTo(-wB + 2 * wB * t, fy - 4).stroke(back); }
  // drop the memos in: each falls straight down, rolls down the side of whatever it lands on, and stops where it
  // can't go down any further (the bottom, the sloped sides, or two memos under it)
  const r = rng(seed), rest = [];
  const free = (x, y, rad) => y + rad <= fy - 7 && Math.abs(x) + rad <= halfW(y + rad) - 4 && rest.every((b) => Math.hypot(b.x - x, b.y - y) >= b.rad + rad - 2);
  for (let n = 0; n < balls; n++) {
    const rad = 10 + r() * 4;
    let x = (r() * 2 - 1) * (wB - rad - 8), y = top - rad, side = r() < 0.5 ? -1 : 1;
    for (let step = 0; step < 800; step++) {
      if (free(x, y + 1, rad)) { y += 1; continue; }
      const under = rest.filter((b) => Math.hypot(b.x - x, b.y - (y + 1)) < b.rad + rad - 2);
      const onSide = Math.abs(x) + rad > halfW(y + rad + 1) - 5;
      if (!under.length || under.length >= 2 || (onSide && under.length)) break;   // the bottom, a cradle of two, or a ball and the side
      if (Math.abs(x - under[0].x) > 0.5) side = Math.sign(x - under[0].x);         // roll away from its top
      if (free(x + side * 0.8, y, rad)) { x += side * 0.8; continue; }
      if (free(x - side * 0.8, y, rad)) { side = -side; x += side * 0.8; continue; }
      break;
    }
    rest.push({ x, y, rad });
  }
  const PAPER = [M.paper, 0xf6f3ee, 0xe9e4da];
  rest.forEach((b, i) => {
    g.circle(b.x, b.y, b.rad).fill(PAPER[i % 3]).stroke({ width: 3, color: ink });
    // creases
    const a = r() * Math.PI;
    g.moveTo(b.x + Math.cos(a) * b.rad * 0.55, b.y + Math.sin(a) * b.rad * 0.55).lineTo(b.x - Math.cos(a + 0.6) * b.rad * 0.3, b.y - Math.sin(a + 0.6) * b.rad * 0.3)
      .lineTo(b.x - Math.cos(a - 0.4) * b.rad * 0.6, b.y - Math.sin(a - 0.4) * b.rad * 0.6).stroke({ width: 2, color: shade(M.paper, 0.68) });
  });
  // the front of the mesh, over the memos
  const mesh = { width: 2.5, color: 0x9d99b5 };
  for (let i = 1; i < 8; i++) { const t = i / 8; g.moveTo(-wT + 2 * wT * t, top + 6).lineTo(-wB + 2 * wB * t, fy - 4).stroke(mesh); }
  for (let j = 1; j < 4; j++) { const y = top + ((fy - top) * j) / 4, w = halfW(y); g.moveTo(-w, y).lineTo(w, y).stroke(mesh); }
  g.poly([-wT, top, wT, top, wB, fy, -wB, fy]).stroke({ width: 5, color: ink, join: 'round' });
  g.roundRect(-wT - 6, top - 6, 2 * wT + 12, 12, 6).fill(0x9d99b5).stroke({ width: 4, color: ink });   // the rim
  g.roundRect(-wB - 2, fy - 8, 2 * wB + 4, 8, 4).fill(0x8d89a6).stroke({ width: 3, color: ink });    // the base
  return g;
}
