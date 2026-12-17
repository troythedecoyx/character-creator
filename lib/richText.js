// Chat text with emotes for speech bubbles (Troy, 2026-11-29). The core marks each emote inline as
// \u0001<image url>\u0001 (from Streamer.bot's message parts: Twitch, BTTV, 7TV, FFZ); this lays words and emote
// images out in centred, wrapped lines. A message that's only emotes (up to 3) shows them bigger.
//
//   await layoutRich(container, text, { maxW: 260, style, emote: 30 })  ->  { width, height }  (or null: plain text)
import { PIXI } from './draw.js';

const EMOTE_RE = /\u0001(https:\/\/[^\u0001\s]+)\u0001/g;
const HOSTS = /^https:\/\/(static-cdn\.jtvnw\.net|cdn\.betterttv\.net|cdn\.7tv\.app|cdn\.frankerfacez\.com)\//;
const cache = new Map();   // url -> Promise<Texture|null>

export const hasEmotes = (text) => /\u0001https:/.test(String(text || ''));
// the text without emote markers (for lengths, the PA, logs): emotes become a space
export const plainOf = (text) => String(text || '').replace(EMOTE_RE, ' ').replace(/\s+/g, ' ').trim();

function texture(url) {
  if (!HOSTS.test(url)) return Promise.resolve(null);
  if (!cache.has(url)) cache.set(url, PIXI.Assets.load({ src: url, loadParser: 'loadTextures' }).catch(() => null));
  if (cache.size > 400) cache.delete(cache.keys().next().value);
  return cache.get(url);
}

export async function layoutRich(box, text, { maxW = 260, style, emote = 30, maxChars = 80 } = {}) {
  const s = String(text || '');
  if (!hasEmotes(s)) return null;
  // tokens: words and emotes, in order
  const tokens = [];
  let last = 0, m, chars = 0;
  EMOTE_RE.lastIndex = 0;
  while ((m = EMOTE_RE.exec(s))) {
    for (const w of s.slice(last, m.index).split(/\s+/).filter(Boolean)) tokens.push({ word: w });
    tokens.push({ url: m[1] });
    last = m.index + m[0].length;
  }
  for (const w of s.slice(last).split(/\s+/).filter(Boolean)) tokens.push({ word: w });
  const onlyEmotes = tokens.every((t) => t.url) && tokens.length <= 3;
  const size = onlyEmotes ? Math.round(emote * 1.8) : emote;
  const texes = await Promise.all(tokens.map((t) => (t.url ? texture(t.url) : null)));
  box.removeChildren().forEach((c) => c.destroy());
  // build the pieces (words capped at maxChars in total, like plain bubbles)
  const pieces = [];
  tokens.forEach((t, i) => {
    if (t.url) {
      const tex = texes[i];
      if (!tex) return;
      const sp = new PIXI.Sprite(tex);
      const h = size, w = Math.round(h * (tex.width / tex.height || 1));
      sp.width = w; sp.height = h;
      pieces.push({ node: sp, w, h });
    } else {
      if (chars >= maxChars) return;
      const word = chars + t.word.length > maxChars ? `${t.word.slice(0, Math.max(1, maxChars - chars))}…` : t.word;
      chars += word.length + 1;
      const lb = new PIXI.Text({ text: word, style });
      pieces.push({ node: lb, w: lb.width, h: lb.height, text: true });
    }
  });
  if (!pieces.length) return null;
  // wrap into lines
  const gap = 6, lines = [[]];
  let lw = 0;
  for (const p of pieces) {
    if (lw && lw + gap + p.w > maxW) { lines.push([]); lw = 0; }
    lines[lines.length - 1].push(p); lw += (lw ? gap : 0) + p.w;
  }
  let y = 0, width = 0;
  for (const line of lines) {
    const w = line.reduce((a, p, i) => a + p.w + (i ? gap : 0), 0), h = Math.max(...line.map((p) => p.h));
    let x = -w / 2;
    for (const p of line) { p.node.x = x; p.node.y = y + (h - p.h) / 2; box.addChild(p.node); x += p.w + gap; }
    width = Math.max(width, w); y += h + 4;
  }
  return { width, height: y - 4 };
}
