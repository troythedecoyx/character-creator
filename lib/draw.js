// Shared look for every Deception Industries set: thick ink outlines, flat fills,
// hard offset shadows. All sets are drawn in a 1920x1080 design space.
import * as PIXI from './pixi.min.mjs';

export { PIXI };

export const W = 1920, H = 1080;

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
