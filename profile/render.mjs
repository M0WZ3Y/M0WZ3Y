// Draws every card (light and dark) into profile/cards/ and writes README.md.
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';
import { mascotArt } from './mascot.mjs';

const root = new URL('./', import.meta.url);
const cfg = JSON.parse(await readFile(new URL('config.json', root)));
const require = createRequire(import.meta.url);
const fontFile = (w) => readFile(require.resolve(`@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff2`));
const FONTS = { 400: await fontFile(400), 700: await fontFile(700) };

/* ---------- data ---------- */
const dataFile = new URL('data/github.json', root);
const sample = !existsSync(dataFile);
const gh = sample ? sampleData() : JSON.parse(await readFile(dataFile));

function sampleData() {
  const r = rng('sample'), days = [], end = Date.now();
  for (let i = 364; i >= 0; i--) {
    const level = r() < 0.45 ? 0 : 1 + Math.floor(r() * 4);
    days.push({ date: new Date(end - i * 864e5).toISOString().slice(0, 10), count: level * 3, level });
  }
  return { commits: 320, prs: 24, issues: 12, stars: 40, repos: 8, followers: 0, days,
    languages: { Python: 60, JavaScript: 25, HTML: 15 }, total: days.reduce((n, d) => n + d.count, 0) };
}

/* ---------- helpers ---------- */
function rng(seed) {
  let a = createHash('sha1').update(seed).digest().readUInt32LE(0);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n1 = (v) => +v.toFixed(2);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const fmt = (v) => v.toLocaleString('en-US');
const monthOf = (iso) => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+iso.slice(5, 7) - 1];
const day = (iso) => `${+iso.slice(8)} ${monthOf(iso)}`;
const plural = (n, w) => `${fmt(n)} ${w}${n === 1 ? '' : 's'}`;
const rect = (x, y, w, h, r, fill, extra = '') =>
  `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}" rx="${r}" fill="${fill}"${extra}/>`;
const mix = (a, b, t) => '#' + [1, 3, 5].map((i) =>
  Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');

/* Every card loops for LOOP seconds: build, hold, clear. Elements are drawn in
   their finished state, so without animation the card is simply complete. */
const LOOP = 14;
const KEYFRAMES = `
@keyframes pop{0%{opacity:0;transform:scale(0)}2.5%{opacity:1;transform:scale(1.18)}4%,86%{opacity:1;transform:scale(1)}89%,100%{opacity:0;transform:scale(0)}}
@keyframes drop{0%{opacity:0;transform:translateY(-70px)}3%{opacity:1;transform:translateY(4px)}4%,86%{opacity:1;transform:none}89%,100%{opacity:0;transform:none}}
@keyframes flip{0%{opacity:0;transform:scaleX(0)}3%{opacity:1;transform:scaleX(1.06)}4.5%,86%{opacity:1;transform:none}89%,100%{opacity:0;transform:scaleX(0)}}
@keyframes show{0%{opacity:0}4%,86%{opacity:1}89%,100%{opacity:0}}
@keyframes slide{0%{opacity:0;transform:translateX(-14px)}4%,86%{opacity:1;transform:none}89%,100%{opacity:0;transform:none}}
@keyframes grow{0%{transform:scaleY(0)}16%,86%{transform:none}89%{transform:none;opacity:1}90%,100%{opacity:0;transform:scaleY(0)}}
@keyframes cover{0%,1%{opacity:1}4%,86%{opacity:0}90%,100%{opacity:1}}
@keyframes crest{0%{transform:scaleY(0)}4%{transform:scaleY(1.12)}6%,34%{transform:none}37%{transform:scaleY(.45)}42%{transform:scaleY(.6)}46%{transform:scaleY(1.1)}49%,80%{transform:none}84%,100%{transform:scaleY(0)}}
@keyframes sip{0%,11%{opacity:0;transform:none}14%,50%{opacity:1;transform:none}60%,82%{opacity:1;transform:scaleY(.6)}85%,100%{opacity:0;transform:scaleY(.6)}}
@keyframes eye{0%,9%{opacity:0;transform:none}11%,30%{opacity:1;transform:none}31%{transform:scaleY(.1)}32%,64%{transform:none}65%{transform:scaleY(.1)}66%,82%{opacity:1;transform:none}84%,100%{opacity:0;transform:none}}
@keyframes sweep{0%,20%{transform:translateX(-160px);opacity:1}38%{transform:translateX(960px);opacity:1}39%,100%{transform:translateX(960px);opacity:0}}`;

class Card {
  constructor(theme, w, h, title) {
    Object.assign(this, { theme, c: cfg.colors[theme], w, h, title, body: '', defs: '', used: { 400: new Set(), 700: new Set() }, delays: new Set() });
  }
  add(...parts) { this.body += parts.join(''); return this; }
  // Animation class list for a name and a delay in seconds.
  anim(name, delay) {
    const d = Math.round(delay * 25);
    this.delays.add(d);
    return `a ${name} d${d}`;
  }
  text(x, y, str, { size = 20, weight = 400, fill = this.c.text, anchor, cls } = {}) {
    for (const ch of String(str)) this.used[weight].add(ch);
    return `<text x="${n1(x)}" y="${n1(y)}" font-size="${size}"${weight === 700 ? ' font-weight="700"' : ''} fill="${fill}"` +
      `${anchor ? ` text-anchor="${anchor}"` : ''}${cls ? ` class="${cls}"` : ''}>${esc(str)}</text>`;
  }
  sampleLabel() {
    if (sample) this.add(this.text(this.w - 24, this.h - 16, 'Sample data', { size: 14, fill: this.c.muted, anchor: 'end' }));
    return this;
  }
  async svg() {
    let faces = '';
    for (const w of [400, 700]) {
      if (!this.used[w].size) continue;
      const buf = await subsetFont(FONTS[w], [...this.used[w]].join(''), { targetFormat: 'woff2' });
      faces += `@font-face{font-family:JBM;font-weight:${w};src:url(data:font/woff2;base64,${buf.toString('base64')}) format("woff2")}`;
    }
    const names = [...new Set([...this.body.matchAll(/class="a (\w+) /g)].map((m) => m[1]))];
    const kf = KEYFRAMES.trim().split('\n').filter((l) => names.some((k) => l.startsWith(`@keyframes ${k}{`))).join('');
    const css = `${faces}text{font-family:JBM,ui-monospace,monospace;font-variant-ligatures:none;white-space:pre}` +
      `.a{transform-box:fill-box;transform-origin:center}.grow{transform-origin:top}.crest,.sip{transform-origin:bottom}.cover,.sweep{opacity:0}` +
      `${kf}@media(prefers-reduced-motion:no-preference){.a{animation:${LOOP}s ease-out infinite both}` +
      names.map((k) => `.${k}{animation-name:${k}}`).join('') +
      [...this.delays].sort((a, b) => a - b).map((d) => `.d${d}{animation-delay:${n1(d / 25)}s}`).join('') + '}';
    const { w, h, c } = this;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img"><title>${esc(this.title)}</title>` +
      `<style>${css}</style>${this.defs ? `<defs>${this.defs}</defs>` : ''}` +
      rect(1, 1, w - 2, h - 2, 18, c.card, ` stroke="${c.border}" stroke-width="2"`) + this.body + '</svg>\n';
  }
}

/* ---------- icons ---------- */
const LINE = {
  tree: '<path d="M12 21V11M12 15l-5-4M12 13l5-4M7 11V7M17 9V5M12 11V4"/><circle cx="7" cy="5.5" r="1.5"/><circle cx="17" cy="3.5" r="1.5"/><circle cx="12" cy="2.8" r="1.3"/>',
  linkedin: '<rect x="2.5" y="2.5" width="19" height="19" rx="3"/><path d="M7.5 10.5V17M7.5 7v.2M11.5 17v-6.5M11.5 13.5c0-4 5-4 5 0V17"/>',
  box: '<path d="M12 2.5l8.5 4.7v9.6L12 21.5l-8.5-4.7V7.2zM3.5 7.2L12 12l8.5-4.8M12 12v9.5"/>',
};
function icon(id, x, y, size, color) {
  const at = `transform="translate(${n1(x)} ${n1(y)}) scale(${n1(size / 24 * 100) / 100})"`;
  const si = Object.values(simpleIcons).find((i) => i.slug === id);
  if (si) return `<path ${at} fill="${color}" d="${si.path}"/>`;
  const line = LINE[id.replace('line:', '')] ?? LINE.box;
  return `<g ${at} fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${line}</g>`;
}

/* ---------- 5x7 pixel font ---------- */
const GLYPHS = Object.fromEntries(`
A 01110 10001 10001 11111 10001 10001 10001
B 11110 10001 10001 11110 10001 10001 11110
C 01110 10001 10000 10000 10000 10001 01110
D 11110 10001 10001 10001 10001 10001 11110
E 11111 10000 10000 11110 10000 10000 11111
F 11111 10000 10000 11110 10000 10000 10000
G 01110 10001 10000 10111 10001 10001 01111
H 10001 10001 10001 11111 10001 10001 10001
I 11111 00100 00100 00100 00100 00100 11111
J 00111 00010 00010 00010 00010 10010 01100
K 10001 10010 10100 11000 10100 10010 10001
L 10000 10000 10000 10000 10000 10000 11111
M 10001 11011 10101 10101 10001 10001 10001
N 10001 11001 10101 10011 10001 10001 10001
O 01110 10001 10001 10001 10001 10001 01110
P 11110 10001 10001 11110 10000 10000 10000
Q 01110 10001 10001 10001 10101 10010 01101
R 11110 10001 10001 11110 10100 10010 10001
S 01111 10000 10000 01110 00001 00001 11110
T 11111 00100 00100 00100 00100 00100 00100
U 10001 10001 10001 10001 10001 10001 01110
V 10001 10001 10001 10001 10001 01010 00100
W 10001 10001 10001 10101 10101 11011 10001
X 10001 10001 01010 00100 01010 10001 10001
Y 10001 10001 01010 00100 00100 00100 00100
Z 11111 00001 00010 00100 01000 10000 11111
0 01110 10001 10011 10101 11001 10001 01110
1 00100 01100 00100 00100 00100 00100 01110
2 01110 10001 00001 00110 01000 10000 11111
3 11110 00001 00001 01110 00001 00001 11110
4 00010 00110 01010 10010 11111 00010 00010
5 11111 10000 11110 00001 00001 10001 01110
6 01110 10000 10000 11110 10001 10001 01110
7 11111 00001 00010 00100 01000 01000 01000
8 01110 10001 10001 01110 10001 10001 01110
9 01110 10001 10001 01111 00001 00001 01110
- 00000 00000 00000 11111 00000 00000 00000`.trim().split('\n').map((l) => { const [k, ...rows] = l.split(' '); return [k, rows]; }));
GLYPHS[' '] = Array(7).fill('00000');

/* ---------- photo ---------- */
const N = 40;
async function portrait() {
  const img = sharp(await readFile(new URL('avatar.jpg', root))).rotate().flatten({ background: '#fff' });
  const { data, info } = await img.resize(N * 4, N * 4, { fit: 'cover' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = N * 4, ch = info.channels;
  const isBg = (i) => Math.min(data[i * ch], data[i * ch + 1], data[i * ch + 2]) > 232;
  // Background = light pixels connected to the border, so a bright forehead or teeth stay in.
  const bg = new Uint8Array(W * W), queue = [];
  const push = (x, y) => { const i = y * W + x; if (x >= 0 && y >= 0 && x < W && y < W && !bg[i] && isBg(i)) { bg[i] = 1; queue.push(i); } };
  for (let k = 0; k < W; k++) { push(k, 0); push(k, W - 1); push(0, k); push(W - 1, k); }
  while (queue.length) { const i = queue.pop(), x = i % W, y = (i / W) | 0; push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1); }
  // Drop the blended edge pixels too, or they outline the head.
  const edge = bg.slice();
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (edge[y * W + x])
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < W) bg[(y + dy) * W + x + dx] = 1;
  const cells = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    let sum = 0, count = 0;
    for (let y = r * 4; y < r * 4 + 4; y++) for (let x = c * 4; x < c * 4 + 4; x++) {
      const i = y * W + x;
      if (bg[i]) continue;
      sum += 0.299 * data[i * ch] + 0.587 * data[i * ch + 1] + 0.114 * data[i * ch + 2];
      count++;
    }
    cells.push(count >= 8 ? sum / count : null);
  }
  // Boost local contrast so eyes, brows and mouth survive at 40x40.
  const sharpCells = cells.map((v, i) => {
    if (v === null) return null;
    let s = 0, n = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = i % N + dx, y = ((i / N) | 0) + dy, q = x >= 0 && y >= 0 && x < N && y < N ? cells[y * N + x] : null;
      if (q !== null) { s += q; n++; }
    }
    return v + 0.7 * (v - s / n);
  });
  cells.splice(0, cells.length, ...sharpCells);
  // Blend plain stretch with rank equalisation so mid-tones on the face separate.
  const vals = cells.filter((v) => v !== null).sort((a, b) => a - b);
  const lo = vals[Math.floor(vals.length * 0.02)], hi = vals[Math.floor(vals.length * 0.98)];
  return cells.map((v) => {
    if (v === null) return null;
    const lin = Math.min(1, Math.max(0, (v - lo) / (hi - lo))) ** 0.85;
    const rank = vals.findIndex((q) => q >= v) / vals.length;
    return Math.min(6, Math.floor((0.85 * lin + 0.15 * rank) * 7));
  });
}
const face = cfg.portrait === 'mascot' ? Array(N * N).fill(null) : await portrait();
// Index 0 = darkest part of the photo, 6 = brightest.
const SHADES = {
  dark: (l) => [mix(l[0], l[1], 0.55), l[1], mix(l[1], l[2], 0.75), mix(l[2], l[3], 0.6), mix(l[3], l[4], 0.5), mix(l[4], '#ffffff', 0.3), mix(l[4], '#ffffff', 0.68)],
  light: (l) => [mix(l[4], '#000000', 0.55), l[4], mix(l[4], l[3], 0.7), mix(l[3], l[2], 0.55), l[2], mix(l[2], l[1], 0.6), l[1]],
};

/* ---------- cards ---------- */
function header(theme) {
  const k = new Card(theme, 1280, 420, `${cfg.name}: ${cfg.role}, ${cfg.location}`);
  const { c } = k, r = rng('header');
  // Portrait, built in ripples from the centre.
  const P = 9, px = 32, py = 30, groups = new Map();
  const useMascot = cfg.portrait === 'mascot';
  face.forEach((v, i) => {
    if (useMascot) v = null;
    const x = i % N, y = (i / N) | 0;
    const fill = v === null ? c.levels[0] : SHADES[theme](c.levels)[v];
    const q = rect(px + x * P, py + y * P, P - 1.5, P - 1.5, 1.8, fill, v === null && theme === 'dark' ? ' opacity=".7"' : '');
    const d = Math.round((Math.hypot(x - 20, y - 20) / 28 * 1.7 + r() * 0.7) * 12.5) / 12.5;
    groups.set(d, (groups.get(d) ?? '') + q);
  });
  for (const [d, q] of groups) k.add(`<g class="${k.anim('show', d)}">${q}</g>`);
  if (useMascot) mascotArt(k, { C: P, ox: px - 3 * P, oy: py - P, view: [3, 1, 42, 40] });
  // Name on a contribution grid.
  const name = cfg.name.toUpperCase().slice(0, 8), cols = 53, rows = 9, S = 15.4, gx = 432, gy = 74;
  const start = Math.floor((cols - (name.length * 6 - 1)) / 2);
  const lit = new Set();
  [...name].forEach((ch, i) => (GLYPHS[ch] ?? GLYPHS[' ']).forEach((row, y) => [...row].forEach((b, x) => b === '1' && lit.add(`${start + i * 6 + x},${y + 1}`))));
  const on = theme === 'dark' ? c.levels[4] : c.levels[3];
  let base = '', clip = '';
  const covers = Array.from({ length: cols }, () => '');
  for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) {
    const isLit = lit.has(`${x},${y}`), X = gx + x * S, Y = gy + y * S, w = S - 3;
    base += rect(X, Y, w, w, 2.6, isLit ? on : c.levels[0]);
    if (isLit) clip += rect(X, Y, w, w, 2.6, '#fff');
    covers[x] += rect(X, Y, w, w, 2.6, c.levels[r() < 0.45 ? 0 : 1 + Math.floor(r() * 3)]);
  }
  k.defs += `<clipPath id="n">${clip}</clipPath><linearGradient id="s"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
  k.add(base);
  covers.forEach((q, x) => k.add(`<g class="${k.anim('cover', 0.5 + x * 0.036)}">${q}</g>`));
  k.add(`<g clip-path="url(#n)"><rect class="${k.anim('sweep', 0)}" x="${gx}" y="${gy}" width="150" height="${rows * S}" fill="url(#s)"/></g>`);
  k.add(k.text(gx, 274, cfg.role, { size: 34, weight: 700, cls: k.anim('slide', 1.6) }));
  if (cfg.tagline) k.add(k.text(gx, 314, cfg.tagline, { size: 22, fill: c.muted, cls: k.anim('slide', 1.8) }));
  k.add(`<g class="${k.anim('slide', 2)}">${rect(gx, 341, 13, 13, 2.6, on)}${k.text(gx + 25, 355, cfg.location, { size: 22, fill: c.muted })}</g>`);
  return k;
}

function prompt(k, cmd) {
  const { c } = k;
  return k.add(k.text(36, 50, '$', { size: 20, weight: 700, fill: c.levels[3] }), k.text(60, 50, cmd, { size: 20, fill: c.muted }));
}

function about(theme) {
  const rowH = 54, h = 96 + cfg.about.length * rowH;
  const k = prompt(new Card(theme, 1280, h, `About: ${cfg.about.map((a) => `${a.message} (${a.date})`).join('; ')}`), 'git log --graph --oneline');
  const { c } = k, x = 50, y0 = 104, accent = theme === 'dark' ? c.levels[4] : c.levels[3];
  k.add(`<rect class="${k.anim('grow', 0.2)}" x="${x - 1.5}" y="${y0}" width="3" height="${(cfg.about.length - 1) * rowH}" fill="${c.levels[2]}"/>`);
  cfg.about.forEach((a, i) => {
    const y = y0 + i * rowH, d = 0.3 + i * 0.6, hash = createHash('sha1').update(a.message).digest('hex').slice(0, 7);
    k.add(rect(x - 9, y - 9, 18, 18, 4, i ? c.levels[3] : accent, ` class="${k.anim('pop', d)}"`));
    let tx = 192, head = '';
    if (!i) { head = k.text(tx, y + 7, '(HEAD -> main)', { size: 21, weight: 700, fill: accent }); tx += 14 * 12.6 + 14; }
    k.add(`<g class="${k.anim('slide', d + 0.1)}">${k.text(84, y + 7, hash, { size: 21, fill: accent })}${head}` +
      k.text(tx, y + 7, a.message, { size: 21 }) + k.text(1244, y + 7, a.date, { size: 18, fill: c.muted, anchor: 'end' }) + '</g>');
  });
  return k;
}

function stack(theme) {
  const items = cfg.stack.slice(0, 16), rows = Math.ceil(items.length / 8), T = 138, G = 14.86;
  const k = prompt(new Card(theme, 1280, 78 + rows * (T + G) + 20, `Stack: ${items.map((s) => s.name).join(', ')}`), 'ls ./stack');
  const { c } = k;
  items.forEach((s, i) => {
    const x = 36 + (i % 8) * (T + G + 0.01), y = 78 + ((i / 8) | 0) * (T + G);
    k.add(`<g class="${k.anim('flip', 0.15 + i * 0.13)}">${rect(x, y, T, T, 14, c.levels[0], ` stroke="${c.border}" stroke-width="1.5"`)}` +
      icon(s.icon, x + T / 2 - 25, y + 26, 50, theme === 'dark' ? c.levels[4] : c.levels[3]) +
      k.text(x + T / 2, y + 112, s.name, { size: 16, anchor: 'middle' }) + '</g>');
  });
  return k;
}

const HALF_H = 420;
function stats(theme) {
  const items = [['commits', gh.commits], ['PRs', gh.prs], ['issues', gh.issues], ['stars', gh.stars], ['repos', gh.repos]];
  const k = prompt(new Card(theme, 630, HALF_H, `Stats: ${items.map(([l, v]) => `${fmt(v)} ${l}`).join(', ')}`), 'git shortlog -s');
  const { c } = k, bottom = 352, B = 19, max = Math.log10(Math.max(10, ...items.map(([, v]) => v)) + 1);
  items.forEach(([label, v], i) => {
    const cx = 36 + 56 + i * 111.5, h = v ? Math.max(1, Math.round(Math.log10(v + 1) / max * 11)) : 0, lead = i * 0.22;
    k.add(rect(cx - 38, bottom, 76, 4, 2, c.levels[1]));
    for (let j = 0; j < h; j++) for (let q = 0; q < 4; q++)
      k.add(rect(cx - 38 + q * B, bottom - 4 - (j + 1) * B + 3, B - 3, B - 3, 3.5, c.levels[1 + Math.min(3, Math.floor(j / Math.max(h, 4) * 4))], ` class="${k.anim('drop', lead + j * 0.12 + q * 0.04)}"`));
    k.add(k.text(cx, bottom - 18 - h * B, fmt(v), { size: 24, weight: 700, anchor: 'middle', cls: k.anim('show', lead + h * 0.12 + 0.2) }));
    k.add(k.text(cx, bottom + 32, label, { size: 17, fill: c.muted, anchor: 'middle' }));
  });
  return k.sampleLabel();
}

// Whole percentages that add up to exactly 100; small languages fold into "Other".
function languageShares() {
  const all = Object.entries(gh.languages).sort((a, b) => b[1] - a[1]), sum = all.reduce((n, [, v]) => n + v, 0);
  if (!sum) return [];
  const top = all.slice(0, 5).filter(([, v]) => v / sum >= 0.01), rest = sum - top.reduce((n, [, v]) => n + v, 0);
  if (rest / sum >= 0.005) top.push(['Other', rest]);
  const parts = top.map(([name, v]) => ({ name, exact: v / sum * 100, pct: Math.floor(v / sum * 100) }));
  let left = 100 - parts.reduce((n, p) => n + p.pct, 0);
  for (const p of [...parts].sort((a, b) => (b.exact - b.pct) - (a.exact - a.pct))) if (left-- > 0) p.pct++;
  return parts.filter((p) => p.pct);
}
function languages(theme) {
  const parts = languageShares();
  const k = prompt(new Card(theme, 630, HALF_H, `Languages: ${parts.map((p) => `${p.name} ${p.pct}%`).join(', ')}`), 'languages --squares 100');
  const { c } = k, l = c.levels, S = 30, gx = 36, gy = 84;
  const pal = theme === 'dark' ? [l[4], l[3], l[2], mix(l[4], '#ffffff', 0.6), l[1], c.muted] : [l[3], l[4], l[2], mix(l[4], '#000000', 0.6), l[1], c.muted];
  const cells = parts.flatMap((p, i) => Array(p.pct).fill(pal[i]));
  for (let i = 0; i < 100; i++) {
    const x = gx + (i % 10) * S, y = gy + ((i / 10) | 0) * S;
    k.add(rect(x, y, S - 4, S - 4, 5, l[0]));
    if (cells[i]) k.add(rect(x, y, S - 4, S - 4, 5, cells[i], ` class="${k.anim('pop', i * 0.025)}"`));
  }
  parts.forEach((p, i) => {
    const y = 100 + i * 47;
    k.add(`<g class="${k.anim('slide', 0.3 + i * 0.35)}">${rect(364, y, 16, 16, 4, pal[i])}${k.text(392, y + 14, p.name === 'Jupyter Notebook' ? 'Jupyter' : p.name, { size: 18 })}` +
      k.text(594, y + 14, `${p.pct}%`, { size: 18, weight: 700, anchor: 'end' }) + '</g>');
  });
  return k.sampleLabel();
}

function streaks() {
  const days = gh.days;
  let best = [0, 0], from = 0;
  days.forEach((d, i) => { if (!d.count) from = i + 1; else if (i + 1 - from > best[1] - best[0]) best = [from, i + 1]; });
  let end = days.length;
  if (end && !days[end - 1].count) end--; // today may simply not have started yet
  let start = end;
  while (start > 0 && days[start - 1].count) start--;
  return { best, current: [start, end] };
}
function streak(theme) {
  const { days } = gh, { best, current } = streaks();
  const span = ([a, b]) => (b > a ? (b - a === 1 ? day(days[a].date) : `${day(days[a].date)} - ${day(days[b - 1].date)}`) : null);
  const long = best[1] - best[0], cur = current[1] - current[0], last = days.findLast((d) => d.count);
  const k = prompt(new Card(theme, 1280, 290, `Past year: ${plural(gh.total, 'contribution')}, current streak ${plural(cur, 'day')}, longest streak ${plural(long, 'day')}`), 'git log --since="1 year ago"');
  const { c } = k, S = 16, gx = 36, gy = 106, first = new Date(`${days[0].date}T00:00:00Z`).getUTCDay();
  const glow = theme === 'dark' ? '#FFFFFF' : c.text;
  let month = -1, lastX = -99;
  days.forEach((d, i) => {
    const col = ((i + first) / 7) | 0, row = (i + first) % 7, x = gx + col * S, y = gy + row * S;
    const m = +d.date.slice(5, 7);
    if (m !== month && row === 0) {
      if (x - lastX > 40) { k.add(k.text(x, gy - 10, monthOf(d.date), { size: 13, fill: c.muted })); lastX = x; }
      month = m;
    }
    k.add(rect(x, y, S - 3, S - 3, 3, c.levels[0]));
    if (d.level) k.add(rect(x, y, S - 3, S - 3, 3, c.levels[d.level], ` class="${k.anim('pop', col * 0.03)}"`));
    if (i >= best[0] && i < best[1]) k.add(`<rect class="${k.anim('pop', 1.9 + (i - best[0]) * Math.min(0.2, 1.6 / long))}" x="${x - 1}" y="${y - 1}" width="${S - 1}" height="${S - 1}" rx="3.5" fill="none" stroke="${glow}" stroke-width="2.2"/>`);
  });
  k.add(rect(gx, 242, 11, 11, 3, 'none', ` stroke="${glow}" stroke-width="2"`), k.text(gx + 22, 253, 'longest streak', { size: 15, fill: c.muted }));
  [[fmt(gh.total), 'contributions', 'past year'],
    [String(cur), cur === 1 ? 'day now' : 'days now', span(current) ?? (last ? `last active ${day(last.date)}` : '')],
    [String(long), long === 1 ? 'day longest' : 'days longest', span(best) ?? '']].forEach(([num, label, sub], i) => {
    const y = 100 + i * 66;
    k.add(`<g class="${k.anim('slide', 1 + i * 0.35)}">${k.text(1010, y, num, { size: 36, weight: 700, fill: theme === 'dark' ? c.levels[4] : c.levels[3], anchor: 'end' })}` +
      k.text(1026, y - 13, label, { size: 18 }) + k.text(1026, y + 8, sub, { size: 15, fill: c.muted }) + '</g>');
  });
  return k.sampleLabel();
}

const projectsHead = (theme) => prompt(new Card(theme, 1280, 80, 'Projects'), 'ls ./projects');

function wrap(str, max) {
  const lines = [''];
  for (const w of str.split(' ')) {
    const cur = lines.at(-1);
    if (cur && cur.length + 1 + w.length > max) lines.push(w); else lines[lines.length - 1] = cur ? `${cur} ${w}` : w;
  }
  return lines;
}
const project = (p, i) => (theme) => {
  const k = new Card(theme, 630, 220, `${p.name}: ${p.description}`), { c } = k, d = i * 0.2, r = rng(p.name);
  const accent = theme === 'dark' ? c.levels[4] : c.levels[3];
  for (let q = 0; q < 12; q++) k.add(rect(540 + (q % 4) * 14, 30 + ((q / 4) | 0) * 14, 11, 11, 2.5, c.levels[1 + Math.floor(r() * 4)], ` class="${k.anim('pop', d + r() * 1.2)}"`));
  k.add(k.text(32, 54, p.name, { size: 25, weight: 700, fill: accent, cls: k.anim('slide', d + 0.2) }));
  wrap(p.description, 44).slice(0, 3).forEach((l, j) => k.add(k.text(32, 98 + j * 28, l, { size: 19, cls: k.anim('slide', d + 0.4 + j * 0.15) })));
  const y = 184;
  k.add(`<g class="${k.anim('show', d + 0.9)}">${rect(32, y - 12, 13, 13, 3, accent)}${k.text(54, y, p.language, { size: 17, fill: c.muted })}</g>`);
  let x = 598;
  [...p.tags].reverse().forEach((t, j) => {
    const w = t.length * 9.6 + 24;
    x -= w;
    k.add(`<g class="${k.anim('pop', d + 1 + j * 0.15)}">${rect(x, y - 21, w, 30, 8, c.levels[0], ` stroke="${c.border}"`)}${k.text(x + w / 2, y - 0.5, t, { size: 16, anchor: 'middle' })}</g>`);
    x -= 10;
  });
  return k;
};

const link = (l, i) => (theme) => {
  const k = new Card(theme, 300, 84, l.name), { c } = k;
  const w = 32 + 14 + l.name.length * 13.2, x = 150 - w / 2;
  return k.add(`<g class="${k.anim('flip', i * 0.25)}">${icon(l.icon, x, 26, 32, theme === 'dark' ? c.levels[4] : c.levels[3])}${k.text(x + 46, 50, l.name, { size: 22, weight: 700 })}</g>`);
};

function footer(theme) {
  const k = prompt(new Card(theme, 1280, 170, 'git push origin main: Everything up-to-date'), 'git push origin main'), { c } = k;
  const n = 60, S = 1208 / n;
  for (let i = 0; i < n; i++) {
    const x = 36 + i * S;
    k.add(rect(x, 76, S - 4, S - 4, 3.5, c.levels[0]), rect(x, 76, S - 4, S - 4, 3.5, c.levels[1 + Math.floor(i / n * 4)], ` class="${k.anim('pop', 0.2 + i * 0.04)}"`));
  }
  return k.add(k.text(36, 136, 'Everything up-to-date', { size: 20, weight: 700, cls: k.anim('show', 2.8) }));
}

/* ---------- write files ---------- */
const cards = [
  ['header', header, '100%'], ['about', about, '100%'], ['stack', stack, '100%'],
  ['stats', stats, '49%'], ['languages', languages, '49%'], ['streak', streak, '100%'], ['projects', projectsHead, '100%'],
  ...cfg.projects.map((p, i) => [`project-${i + 1}-${slug(p.name)}`, project(p, i), '49%', p.url]),
  ...cfg.links.map((l, i) => [`link-${slug(l.name)}`, link(l, i), '23%', l.url]),
  ['footer', footer, '100%'],
];
const out = new URL('cards/', root);
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
let md = '<!-- Generated by profile/render.mjs. Edit profile/config.json instead. -->\n<div align="center">\n', prev = '100%';
for (const [name, draw, width, url] of cards) {
  let alt;
  for (const theme of ['light', 'dark']) {
    const k = draw(theme);
    alt = k.title;
    await writeFile(new URL(`${name}-${theme}.svg`, out), await k.svg());
  }
  const pic = `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg">` +
    `<img src="profile/cards/${name}-light.svg" width="${width}" alt="${esc(alt)}"></picture>`;
  if (width === '100%' || width !== prev) md += '\n';
  md += (url ? `<a href="${esc(url)}">${pic}</a>` : pic) + '\n';
  prev = width;
}
await writeFile(new URL('../README.md', root), `${md}\n</div>\n`);
console.log(`Drew ${cards.length} cards in light and dark${sample ? ' with SAMPLE data' : ''}.`);
