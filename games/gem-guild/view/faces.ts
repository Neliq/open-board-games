import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { mulberry32, hashSeed } from '@obg/renderer';
import { GEMS, GOLD, type CardProps, type Gem, type Level, type NobleProps, type Token } from '../src';
import { SCENES_PER_LEVEL, drawScene } from './illustrations';
import { drawPortrait } from './portraits';
import { INK, LEVEL_BACK, TABLE, TOKEN_HEX } from './theme';

type Ctx = CanvasRenderingContext2D;

const cache = new Map<string, CanvasTexture | null>();

/** A lazily drawn, shared canvas texture; null where there is no canvas (node tests, SSR). */
function texture(key: string, w: number, h: number, draw: (ctx: Ctx) => void, repeat = false): CanvasTexture | null {
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let tex: CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      draw(ctx);
      tex = new CanvasTexture(canvas);
      tex.colorSpace = SRGBColorSpace;
      tex.anisotropy = 8;
      if (repeat) tex.wrapS = tex.wrapT = RepeatWrapping;
    }
  }
  cache.set(key, tex);
  return tex;
}

/** A heavy industrial face for numerals, falling back to whatever bold sans the system has. */
const STENCIL = '"Arial Black", "Helvetica Neue", Arial, sans-serif';

/** A brilliant-cut gem seen from the side: flat table, crown facets and a pointed pavilion. */
function gem(ctx: Ctx, cx: number, cy: number, r: number, color: string): void {
  const top = cy - 0.72 * r;
  const girdle = cy - 0.2 * r;
  const tip = cy + 0.9 * r;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - r, girdle);
  ctx.lineTo(cx - 0.55 * r, top);
  ctx.lineTo(cx + 0.55 * r, top);
  ctx.lineTo(cx + r, girdle);
  ctx.lineTo(cx, tip);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.clip();
  // Facets: lit on the left, shaded on the right.
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.beginPath();
  ctx.moveTo(cx - r, girdle);
  ctx.lineTo(cx - 0.55 * r, top);
  ctx.lineTo(cx - 0.15 * r, girdle);
  ctx.lineTo(cx, tip);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.moveTo(cx + r, girdle);
  ctx.lineTo(cx + 0.55 * r, top);
  ctx.lineTo(cx + 0.2 * r, girdle);
  ctx.lineTo(cx, tip);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.beginPath();
  ctx.moveTo(cx - r, girdle);
  ctx.lineTo(cx + r, girdle);
  ctx.moveTo(cx - 0.55 * r, top);
  ctx.lineTo(cx - 0.15 * r, girdle);
  ctx.lineTo(cx, tip);
  ctx.moveTo(cx + 0.55 * r, top);
  ctx.lineTo(cx + 0.2 * r, girdle);
  ctx.lineTo(cx, tip);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(cx - r, girdle);
  ctx.lineTo(cx - 0.55 * r, top);
  ctx.lineTo(cx + 0.55 * r, top);
  ctx.lineTo(cx + r, girdle);
  ctx.lineTo(cx, tip);
  ctx.closePath();
  ctx.strokeStyle = 'rgba(20,14,10,0.7)';
  ctx.lineWidth = Math.max(1.5, r * 0.08);
  ctx.stroke();
}

/** A five-point crown, the guild's mark and the gold token's emblem. */
function crown(ctx: Ctx, cx: number, cy: number, w: number, color: string, outline: string): void {
  const h = w * 0.62;
  const x0 = cx - w / 2;
  const y0 = cy + h / 2;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x0, cy - h * 0.15);
  ctx.lineTo(x0 + w * 0.22, cy + h * 0.12);
  ctx.lineTo(cx, cy - h / 2);
  ctx.lineTo(x0 + w * 0.78, cy + h * 0.12);
  ctx.lineTo(x0 + w, cy - h * 0.15);
  ctx.lineTo(x0 + w, y0);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = Math.max(1.5, w * 0.05);
  ctx.stroke();
}

/** A numeral with a contrasting outline, centred on (x, y). */
function numeral(ctx: Ctx, text: string, x: number, y: number, size: number, fill: string, outline: string): void {
  ctx.font = `900 ${size}px ${STENCIL}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.16;
  ctx.strokeStyle = outline;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

const outlineFor = (t: Token) => (t === 'white' || t === GOLD ? 'rgba(255,255,255,0.75)' : 'rgba(0,0,0,0.6)');

/** A hexagon path, flat side up, centred on (cx, cy). */
function hexPath(ctx: Ctx, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    if (k === 0) ctx.moveTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
    else ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  ctx.closePath();
}

/**
 * A cost or need badge in the gem colour with its count: a hex nut with a steel rim (cost), or
 * a little card (noble need).
 */
function badge(ctx: Ctx, g: Gem, n: number, cx: number, cy: number, r: number, shape: 'disc' | 'card'): void {
  if (shape === 'disc') {
    hexPath(ctx, cx, cy, r * 1.08);
    ctx.fillStyle = '#5b6068';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(20,22,26,0.9)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.84, 0, Math.PI * 2);
  } else {
    ctx.beginPath();
    ctx.roundRect(cx - r * 0.78, cy - r, r * 1.56, r * 2, r * 0.28);
  }
  const grd = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 1, cx, cy, r);
  grd.addColorStop(0, 'rgba(255,255,255,0.35)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = TOKEN_HEX[g];
  ctx.fill();
  ctx.fillStyle = grd;
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.1);
  ctx.strokeStyle = 'rgba(20,22,26,0.85)';
  ctx.stroke();
  numeral(ctx, String(n), cx, cy + r * 0.06, r * 1.15, INK[g], outlineFor(g));
}

export const FACE_W = 200;
export const FACE_H = 280;

/** A brushed aluminium plate with a few scuffs and grime at the edges, seeded so every face is stable. */
function metal(ctx: Ctx, w: number, h: number, seed: number, tint = '#c9cdd2'): void {
  const grd = ctx.createLinearGradient(0, 0, w, h);
  grd.addColorStop(0, shadeHex(tint, 1.08));
  grd.addColorStop(0.5, tint);
  grd.addColorStop(1, shadeHex(tint, 0.86));
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, w, h);
  const rng = mulberry32(seed);
  // Brushing.
  for (let i = 0; i < 90; i++) {
    ctx.strokeStyle = rng() < 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.05)';
    ctx.lineWidth = 1;
    const y = rng() * h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y + (rng() - 0.5) * 2);
    ctx.stroke();
  }
  // Scuffs.
  for (let i = 0; i < 8; i++) {
    ctx.strokeStyle = `rgba(60,64,70,${0.08 + rng() * 0.1})`;
    ctx.lineWidth = 0.8;
    const x = rng() * w;
    const y = rng() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rng() - 0.5) * 30, y + (rng() - 0.5) * 12);
    ctx.stroke();
  }
  // Grime gathering at the edges.
  const edge = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  edge.addColorStop(0, 'rgba(50,45,40,0)');
  edge.addColorStop(1, 'rgba(50,45,40,0.28)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
}

/** A domed rivet at (x, y). */
function rivet(ctx: Ctx, x: number, y: number, r = 3.2): void {
  ctx.beginPath();
  ctx.arc(x + 0.8, y + 1, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, 0.5, x, y, r);
  g.addColorStop(0, '#f2f4f6');
  g.addColorStop(1, '#7d828a');
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
}

/** A dark steel frame round the plate, bevelled, with a rivet in each corner. */
function frame(ctx: Ctx, w: number, h: number, t = 7): void {
  ctx.lineWidth = t;
  ctx.strokeStyle = '#4a4e55';
  ctx.strokeRect(t / 2, t / 2, w - t, h - t);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.strokeRect(t + 0.5, t + 0.5, w - 2 * t - 1, h - 2 * t - 1);
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.strokeRect(1, 1, w - 2, h - 2);
  for (const [x, y] of [
    [t + 6, t + 6],
    [w - t - 6, t + 6],
    [t + 6, h - t - 6],
    [w - t - 6, h - t - 6],
  ] as const)
    rivet(ctx, x, y);
}

/** `hex` scaled in brightness by `k`. */
function shadeHex(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

/**
 * A development card's face, a riveted aluminium plate: an enamelled band in the bonus colour
 * with the prestige (top left) and the bonus gem in a steel hex socket (top right), a picture
 * of a mine, a ship or an outpost by level, the level as little lamps, and the cost as hex-nut
 * badges up the lower left.
 */
export function cardFace(p: CardProps): CanvasTexture | null {
  const cost = GEMS.filter((g) => (p.cost[g] ?? 0) > 0);
  const key = `face|${p.level}|${p.bonus}|${p.points}|${cost.map((g) => `${g}${p.cost[g]}`).join(',')}`;
  return texture(key, FACE_W, FACE_H, (ctx) => {
    const W = FACE_W;
    const H = FACE_H;
    const seed = hashSeed(key);
    metal(ctx, W, H, seed);
    const hue = TOKEN_HEX[p.bonus];
    // The enamel band, inset from the frame, with a lit top edge and a shadowed lip.
    const band = { x: 7, y: 7, w: W - 14, h: 60 };
    ctx.fillStyle = hue;
    ctx.fillRect(band.x, band.y, band.w, band.h);
    const shade = ctx.createLinearGradient(0, band.y, 0, band.y + band.h);
    shade.addColorStop(0, 'rgba(255,255,255,0.28)');
    shade.addColorStop(0.45, 'rgba(255,255,255,0.04)');
    shade.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = shade;
    ctx.fillRect(band.x, band.y, band.w, band.h);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(band.x, band.y + band.h, band.w, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(band.x, band.y + band.h + 3, band.w, 1);
    if (p.points > 0) numeral(ctx, String(p.points), 38, band.y + band.h / 2 + 2, 50, INK[p.bonus], outlineFor(p.bonus));
    // The bonus gem in a steel hex socket.
    const gx = W - 40;
    const gy = band.y + band.h / 2;
    hexPath(ctx, gx, gy, 27);
    ctx.fillStyle = '#8d939b';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(20,22,26,0.9)';
    ctx.stroke();
    hexPath(ctx, gx, gy, 21);
    ctx.fillStyle = '#23262b';
    ctx.fill();
    gem(ctx, gx, gy + 1, 17, hue);
    // The picture, set in a screen.
    const pic = { x: 64, y: 80, w: W - 74, h: H - 90 };
    drawScene(ctx, p.level, seed % SCENES_PER_LEVEL, pic.x, pic.y, pic.w, pic.h, hue, seed);
    // Level lamps on a dark strip at the picture's foot.
    const lw = p.level * 14 + 8;
    const lx = pic.x + pic.w / 2 - lw / 2;
    const ly = pic.y + pic.h - 16;
    ctx.fillStyle = 'rgba(20,22,26,0.75)';
    ctx.beginPath();
    ctx.roundRect(lx, ly - 6, lw, 12, 6);
    ctx.fill();
    for (let i = 0; i < p.level; i++) {
      const x = lx + 11 + i * 14;
      const g = ctx.createRadialGradient(x, ly, 0, x, ly, 6);
      g.addColorStop(0, '#fff6c8');
      g.addColorStop(0.5, '#ffb347');
      g.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 6, ly - 6, 12, 12);
    }
    // Big enough to read on a phone: up to four badges fill the column under the band.
    cost.forEach((g, k) => badge(ctx, g, p.cost[g]!, 33, H - 34 - k * 50, 23, 'disc'));
    frame(ctx, W, H);
  });
}

/**
 * A card back: a crate panel painted in the level's colour, steel cross-braces, a riveted
 * frame, and a steel hex plate in the middle with the level's lamps. A null level is the
 * guild's plain back (a reserved card the viewer may not see), with a crown on the plate.
 */
export function cardBack(level: Level | null): CanvasTexture | null {
  return texture(`back|${level ?? 'guild'}`, FACE_W, FACE_H, (ctx) => {
    const W = FACE_W;
    const H = FACE_H;
    const c = level ? LEVEL_BACK[level] : { base: '#6b2433', deep: '#3e1019', accent: '#e2c06d' };
    const grd = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, H * 0.7);
    grd.addColorStop(0, c.base);
    grd.addColorStop(1, c.deep);
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
    // Planks of the crate panel.
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    for (let y = 46; y < H; y += 46) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    // Paint worn through to the metal at the edges.
    const rng = mulberry32(hashSeed(`back|${level}`));
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = `rgba(200,205,210,${0.08 + rng() * 0.12})`;
      const x = rng() < 0.5 ? 8 + rng() * 20 : W - 28 + rng() * 20;
      ctx.fillRect(x, rng() * H, 2 + rng() * 8, 1 + rng() * 2);
    }
    // Steel cross-braces corner to corner.
    for (const [x0, x1] of [
      [14, W - 14],
      [W - 14, 14],
    ] as const) {
      ctx.lineCap = 'butt';
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(x0 + 2, 16);
      ctx.lineTo(x1 + 2, H - 12);
      ctx.stroke();
      ctx.strokeStyle = '#8d939b';
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(x0, 14);
      ctx.lineTo(x1, H - 14);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x0 - 4, 14);
      ctx.lineTo(x1 - 4, H - 14);
      ctx.stroke();
    }
    // The central plate.
    hexPath(ctx, W / 2, H / 2, 50);
    ctx.fillStyle = '#9aa0a8';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(20,22,26,0.9)';
    ctx.stroke();
    hexPath(ctx, W / 2, H / 2, 40);
    ctx.fillStyle = c.deep;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = c.accent;
    ctx.stroke();
    for (let k = 0; k < 6; k++) rivet(ctx, W / 2 + 45 * Math.cos((k * Math.PI) / 3 + Math.PI / 6) * 0.98, H / 2 + 45 * Math.sin((k * Math.PI) / 3 + Math.PI / 6) * 0.98, 2.6);
    if (level) {
      for (let i = 0; i < level; i++) {
        const x = W / 2 + (i - (level - 1) / 2) * 22;
        const g = ctx.createRadialGradient(x, H / 2, 0, x, H / 2, 11);
        g.addColorStop(0, '#fff6c8');
        g.addColorStop(0.45, c.accent);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - 11, H / 2 - 11, 22, 22);
      }
    } else crown(ctx, W / 2, H / 2, 44, c.accent, c.deep);
    frame(ctx, W, H, 8);
  });
}

export const NOBLE_TEX = 200;

/** The portrait a noble tile shows: its number in `noble:<n>`, or a hash of the id. */
function portraitIndex(id: string): number {
  const m = /(\d+)$/.exec(id);
  return m ? Number(m[1]) : hashSeed(id);
}

/**
 * A noble tile, a riveted steel plaque: the patron's portrait in a porthole on the right with
 * a crown above it, prestige top left, and the bonuses they ask for as little cards down the left.
 */
export function nobleFace(id: string, p: NobleProps): CanvasTexture | null {
  const need = GEMS.filter((g) => (p.need[g] ?? 0) > 0);
  return texture(`noble|${id}|${p.points}|${need.map((g) => `${g}${p.need[g]}`).join(',')}`, NOBLE_TEX, NOBLE_TEX, (ctx) => {
    const S = NOBLE_TEX;
    metal(ctx, S, S, hashSeed(id), '#b9bec4');
    const cx = S * 0.63;
    const cy = S * 0.56;
    const r = 60;
    // Porthole: a thick steel ring with rivets round a portrait.
    ctx.beginPath();
    ctx.arc(cx + 1.5, cy + 2, r + 9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, r + 9, 0, Math.PI * 2);
    ctx.fillStyle = '#7d828a';
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    drawPortrait(ctx, portraitIndex(id), cx, cy, r);
    // A little glass sheen.
    const sheen = ctx.createLinearGradient(cx - r, cy - r, cx + r * 0.2, cy);
    sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(20,22,26,0.9)';
    ctx.stroke();
    for (let k = 0; k < 8; k++) rivet(ctx, cx + (r + 4.5) * Math.cos((k * Math.PI) / 4 + 0.39), cy + (r + 4.5) * Math.sin((k * Math.PI) / 4 + 0.39), 2.4);
    crown(ctx, cx, cy - r - 4, 34, TOKEN_HEX.gold, '#6b4a12');
    numeral(ctx, String(p.points), 34, 36, 48, '#2a2d33', 'rgba(240,242,245,0.9)');
    need.forEach((g, k) => badge(ctx, g, p.need[g]!, 34, 80 + k * 42, 18, 'card'));
    frame(ctx, S, S, 8);
  });
}

export const CHIP_TEX = 128;

/** A chip's face: a gem (or, for gold, a crown) inside an inlaid ring with rim spots. */
export function chipFace(t: Token): CanvasTexture | null {
  return texture(`chip|${t}`, CHIP_TEX, CHIP_TEX, (ctx) => {
    const c = CHIP_TEX / 2;
    const base = TOKEN_HEX[t];
    const grd = ctx.createRadialGradient(c - 14, c - 14, 6, c, c, c);
    grd.addColorStop(0, 'rgba(255,255,255,0.35)');
    grd.addColorStop(0.55, 'rgba(255,255,255,0)');
    grd.addColorStop(1, 'rgba(0,0,0,0.3)');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, CHIP_TEX, CHIP_TEX);
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, CHIP_TEX, CHIP_TEX);
    const spot = t === 'white' || t === GOLD ? 'rgba(60,40,20,0.55)' : 'rgba(255,248,230,0.85)';
    ctx.fillStyle = spot;
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate((i / 8) * Math.PI * 2);
      ctx.fillRect(-5, c - 13, 10, 11);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(c, c, c * 0.66, 0, Math.PI * 2);
    ctx.strokeStyle = spot;
    ctx.lineWidth = 3;
    ctx.stroke();
    if (t === GOLD) crown(ctx, c, c + 2, 50, '#f6d779', '#6b4a12');
    else gem(ctx, c, c + 4, 26, base);
  });
}

/** A chip's rim: its colour with light inlays (wrapped once round the cylinder). */
export function chipEdge(t: Token): CanvasTexture | null {
  return texture(`edge|${t}`, 128, 8, (ctx) => {
    ctx.fillStyle = TOKEN_HEX[t];
    ctx.fillRect(0, 0, 128, 8);
    ctx.fillStyle = t === 'white' || t === GOLD ? 'rgba(60,40,20,0.5)' : 'rgba(255,248,230,0.8)';
    for (let i = 0; i < 8; i++) ctx.fillRect(i * 16 + 5, 0, 6, 8);
  });
}

/**
 * A steel sorting plate (tiles every two units): four brushed panels with welded seams, rivet
 * rows, worn patches where the ore has been dragged, and a few scratches.
 */
export function steelPlate(): CanvasTexture | null {
  const S = 256;
  return texture(
    'steel',
    S,
    S,
    (ctx) => {
      const rng = mulberry32(0x57ee1);
      for (let py = 0; py < 2; py++)
        for (let px = 0; px < 2; px++) {
          const x = px * 128;
          const y = py * 128;
          const g = ctx.createLinearGradient(x, y, x + 128, y + 128);
          const v = 0.92 + rng() * 0.16;
          g.addColorStop(0, shade(TABLE.felt, v * 1.08));
          g.addColorStop(1, shade(TABLE.felt, v * 0.9));
          ctx.fillStyle = g;
          ctx.fillRect(x, y, 128, 128);
          // Brushing: long faint strokes along the panel.
          for (let i = 0; i < 40; i++) {
            ctx.strokeStyle = rng() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
            ctx.lineWidth = 1;
            const yy = y + rng() * 128;
            ctx.beginPath();
            ctx.moveTo(x, yy);
            ctx.lineTo(x + 128, yy + (rng() - 0.5) * 3);
            ctx.stroke();
          }
          // A worn, polished patch.
          const wx = x + 30 + rng() * 68;
          const wy = y + 30 + rng() * 68;
          const wg = ctx.createRadialGradient(wx, wy, 2, wx, wy, 40);
          wg.addColorStop(0, 'rgba(220,225,235,0.12)');
          wg.addColorStop(1, 'rgba(220,225,235,0)');
          ctx.fillStyle = wg;
          ctx.fillRect(x, y, 128, 128);
          // Seams and rivet rows.
          ctx.strokeStyle = 'rgba(10,12,16,0.7)';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(x + 1, y + 1, 126, 126);
          ctx.strokeStyle = 'rgba(255,255,255,0.12)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 3, y + 3, 122, 122);
          for (let k = 0; k < 8; k++) {
            for (const [rx, ry] of [
              [x + 8 + k * 16, y + 8],
              [x + 8 + k * 16, y + 120],
              [x + 8, y + 8 + k * 16],
              [x + 120, y + 8 + k * 16],
            ] as const) {
              ctx.fillStyle = 'rgba(0,0,0,0.45)';
              ctx.beginPath();
              ctx.arc(rx + 0.6, ry + 0.8, 2.6, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = shade(TABLE.felt, 1.35);
              ctx.beginPath();
              ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      for (let i = 0; i < 14; i++) {
        ctx.strokeStyle = `rgba(230,235,245,${0.06 + rng() * 0.08})`;
        ctx.lineWidth = 0.8;
        const x = rng() * S;
        const y = rng() * S;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rng() - 0.5) * 50, y + (rng() - 0.5) * 20);
        ctx.stroke();
      }
    },
    true,
  );
}

/** A timber loading deck (tiles every two units): planks along x with grain and dark gaps. The iron straps between panes are meshes. */
export function timberDeck(): CanvasTexture | null {
  const S = 256;
  return texture(
    'timber',
    S,
    S,
    (ctx) => {
      const rng = mulberry32(0x7134);
      const n = 6;
      const ph = S / n;
      for (let i = 0; i < n; i++) {
        const y = i * ph;
        ctx.fillStyle = shade(TABLE.leather, 0.85 + rng() * 0.3);
        ctx.fillRect(0, y, S, ph);
        // Grain: long gently waving lines, whole periods across so it tiles.
        for (let k = 0; k < 9; k++) {
          const y0 = y + 3 + rng() * (ph - 6);
          const amp = 0.6 + rng() * 1.6;
          const ph0 = rng() * Math.PI * 2;
          ctx.strokeStyle = rng() < 0.7 ? `rgba(40,22,10,${0.12 + rng() * 0.15})` : `rgba(255,220,170,${0.06 + rng() * 0.06})`;
          ctx.lineWidth = 0.6 + rng() * 1.2;
          ctx.beginPath();
          for (let x = 0; x <= S; x += 8) {
            const yy = y0 + Math.sin((x / S) * Math.PI * 2 * 2 + ph0) * amp;
            if (x === 0) ctx.moveTo(x, yy);
            else ctx.lineTo(x, yy);
          }
          ctx.stroke();
        }
        // A knot now and then.
        if (rng() < 0.5) {
          const kx = rng() * S;
          const ky = y + ph / 2;
          ctx.strokeStyle = 'rgba(50,28,12,0.35)';
          ctx.lineWidth = 1;
          for (let r = 2; r < 8; r += 2) {
            ctx.beginPath();
            ctx.ellipse(kx, ky, r * 1.8, r * 0.7, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        ctx.fillStyle = 'rgba(20,10,4,0.75)';
        ctx.fillRect(0, y, S, 2);
      }
    },
    true,
  );
}

/** Yellow and black hazard stripes for the plate's frame (tiles along u). */
export function hazard(): CanvasTexture | null {
  return texture(
    'hazard',
    64,
    16,
    (ctx) => {
      ctx.fillStyle = '#e3b23c';
      ctx.fillRect(0, 0, 64, 16);
      ctx.fillStyle = '#1d1d20';
      for (let x = -32; x < 96; x += 16) {
        ctx.beginPath();
        ctx.moveTo(x, 16);
        ctx.lineTo(x + 8, 16);
        ctx.lineTo(x + 16, 0);
        ctx.lineTo(x + 8, 0);
        ctx.fill();
      }
      // Wear on the stripes.
      ctx.fillStyle = 'rgba(60,40,20,0.25)';
      ctx.fillRect(0, 0, 64, 2);
      ctx.fillRect(0, 14, 64, 2);
    },
    true,
  );
}

/** `hex` scaled in brightness by `k`. */
function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}
