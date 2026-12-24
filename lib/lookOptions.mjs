// What viewers can change about their lobby employee, and the parser for the chat commands.
// Shared by the core (validates and saves looks) and the Stage (draws them).
//
//   !look hair long          !look hair pink         !look skin 3        !look top hoodie
//   !look tie off            !look bottom skirt      !look shirt mint    !look add glasses
//   !look remove bow         !look extras none       !look random        !look default
//   Several at once work too: "!look long pink hair skirt glasses". Colours need to say what they're for
//   ("pink hair" / "hair pink", "mint shirt" / "shirt mint") because hair and shirt share colour names.
//   !pronouns she/her  (or he/him, they/them, she/they, he/they, any/all, xe/xem, ze/hir, it/its, ask; clear)
//
// Nothing is tied to gender: every piece is chosen on its own, and unset pieces are picked at random
// (from the username) piece by piece.

export const HAIR_STYLES = ['short', 'swoop', 'bun', 'curly', 'bald', 'long', 'bob', 'ponytail', 'buzz', 'afro', 'mohawk', 'spiky', 'pigtails', 'flattop'];
export const HAIR_COLORS = {
  black: 0x2b1d16, brown: 0x5a3a22, auburn: 0x9a5b2e, blonde: 0xd9a55b, grey: 0x8a8a96, white: 0xeeeef2,
  red: 0xc2453d, pink: 0xf08bb4, blue: 0x4f7fd6, purple: 0x817bce, green: 0x3e9b6a,
};
export const SKINS = [0xffe0c7, 0xf6d3b3, 0xe8b48f, 0xc98e66, 0x9c6644, 0x6e4630]; // !look skin 1..6, light to deep
export const TOPS = ['shirt', 'blouse', 'sweater', 'hoodie'];
export const BOTTOMS = ['trousers', 'skirt', 'shorts'];
export const SHIRT_COLORS = {
  white: 0xf4f2ff, lavender: 0xc7b9ff, blue: 0xbfe3f2, mint: 0xc8ecd6, peach: 0xffd9c2, yellow: 0xfff1b8,
  pink: 0xf9c6dc, grey: 0xc9c6d6, navy: 0x3a4a7a, black: 0x2a2833, red: 0xd9534f, green: 0x5fae7f, purple: 0x8a6cc9,
};
export const EXTRAS = ['glasses', 'earrings', 'bow', 'freckles'];   // no beards on 2D characters
export const PRONOUNS = ['she/her', 'he/him', 'they/them', 'she/they', 'he/they', 'any/all', 'xe/xem', 'ze/hir', 'it/its', 'ask'];

const ALIAS = { gray: 'grey', pants: 'trousers', slacks: 'trousers', colour: 'color', haircolour: 'haircolor', tshirt: 'shirt', jumper: 'sweater' };
const norm = (w) => ALIAS[w] || w;

// Returns { look, changed }. `current` is the saved look (may be {}).
export function parseLook(text, current = {}) {
  const w = String(text).toLowerCase().replace(/[,;]/g, ' ').split(/\s+/).filter(Boolean).map(norm);
  const look = { ...current };
  let changed = false;
  const set = (k, v) => { look[k] = v; changed = true; };
  // extras are only written into the look once someone actually changes them (otherwise their random ones stay)
  const extras = () => (look.extras = [...(look.extras || [])]);
  const addExtra = (x) => { const e = extras(); if (!e.includes(x)) e.push(x); changed = true; };
  for (let i = 0; i < w.length; i++) {
    const a = w[i], b = w[i + 1];
    if (a === 'random') return { look: { seed: Math.floor(Math.random() * 1e6), pronouns: look.pronouns }, changed: true };
    if (a === 'default' || a === 'reset' || a === 'uniform') return { look: { pronouns: look.pronouns }, changed: true };
    if (a === 'hair' && b) {
      if (HAIR_STYLES.includes(b)) { set('hair', b); i++; continue; }
      if (b in HAIR_COLORS) { set('hairColor', b); i++; continue; }
    }
    if (a === 'haircolor' && b in HAIR_COLORS) { set('hairColor', b); i++; continue; }
    if (a === 'skin' && /^[1-6]$/.test(b || '')) { set('skin', Number(b)); i++; continue; }
    if (a === 'top' && TOPS.includes(b)) { set('top', b); i++; continue; }
    if (a === 'bottom' && BOTTOMS.includes(b)) { set('bottom', b); i++; continue; }
    if (a === 'tie' && (b === 'on' || b === 'off')) { set('tie', b === 'on'); i++; continue; }
    if ((a === 'shirt' || a === 'color') && b in SHIRT_COLORS) { set('shirt', b); i++; continue; }
    if ((a === 'add' || a === 'extras' || a === 'extra') && b) {
      if (b === 'none') { set('extras', []); i++; continue; }
      if (EXTRAS.includes(b)) { addExtra(b); i++; continue; }
    }
    if ((a === 'remove' || a === 'no') && EXTRAS.includes(b)) { set('extras', extras().filter((x) => x !== b)); i++; continue; }
    // natural order: "pink hair", "mint shirt"
    if (a in HAIR_COLORS && b === 'hair') { set('hairColor', a); i++; continue; }
    if (a in SHIRT_COLORS && (b === 'shirt' || TOPS.includes(b))) { set('shirt', a); if (TOPS.includes(b)) set('top', b); i++; continue; }
    // bare words that can only mean one thing
    if (HAIR_STYLES.includes(a)) set('hair', a);
    else if (TOPS.includes(a)) set('top', a);
    else if (BOTTOMS.includes(a)) set('bottom', a);
    else if (EXTRAS.includes(a)) addExtra(a);
    else if (a === 'tie') set('tie', true);
    else if (a === 'notie') set('tie', false);
  }
  return { look, changed };
}

// "She/Her", "she her", "they" -> a listed pronoun set; '' = clear; null = not recognised
export function parsePronouns(text) {
  const t = String(text).toLowerCase().trim().replace(/\s*[\s/,]\s*/g, '/');
  if (['clear', 'none', 'remove', 'off'].includes(t)) return '';
  if (PRONOUNS.includes(t)) return t;
  const short = { she: 'she/her', he: 'he/him', they: 'they/them', any: 'any/all', xe: 'xe/xem', ze: 'ze/hir', it: 'it/its' };
  if (short[t]) return short[t];
  const found = PRONOUNS.find((p) => p.split('/')[0] === t.split('/')[0] && p.split('/')[1] === t.split('/')[1]);
  return found || null;
}
