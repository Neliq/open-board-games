import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { mulberry32, hashSeed } from '@obg/renderer';
import { GEMS, GOLD, type CardProps, type Gem, type Level, type NobleProps, type Token } from '../src';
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

const SERIF = 'Georgia, "Times New Roman", serif';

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
  ctx.font = `bold ${size}px ${SERIF}`;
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

/** A cost or need badge: a disc (cost) or a little card (noble need) in the gem colour with its count. */
function badge(ctx: Ctx, g: Gem, n: number, cx: number, cy: number, r: number, shape: 'disc' | 'card'): void {
  ctx.beginPath();
  if (shape === 'disc') ctx.arc(cx, cy, r, 0, Math.PI * 2);
  else ctx.roundRect(cx - r * 0.78, cy - r, r * 1.56, r * 2, r * 0.28);
  ctx.fillStyle = TOKEN_HEX[g];
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.13);
  ctx.strokeStyle = 'rgba(30,20,12,0.85)';
  ctx.stroke();
  numeral(ctx, String(n), cx, cy + r * 0.06, r * 1.25, INK[g], outlineFor(g));
}

export const FACE_W = 200;
export const FACE_H = 280;

function parchment(ctx: Ctx, w: number, h: number, seed: number): void {
  const grd = ctx.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#f7eed9');
  grd.addColorStop(1, '#e6d2aa');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, w, h);
  // Fibres and foxing, seeded so every face is stable.
  const rng = mulberry32(seed);
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = `rgba(120,86,40,${0.03 + rng() * 0.05})`;
    ctx.beginPath();
    ctx.arc(rng() * w, rng() * h, 0.6 + rng() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * A development card's face: the bonus colour's band with the prestige (top left) and the bonus
 * gem (top right), a large faint gem below, and the cost as gem discs up the lower left corner.
 */
export function cardFace(p: CardProps): CanvasTexture | null {
  const cost = GEMS.filter((g) => (p.cost[g] ?? 0) > 0);
  const key = `face|${p.level}|${p.bonus}|${p.points}|${cost.map((g) => `${g}${p.cost[g]}`).join(',')}`;
  return texture(key, FACE_W, FACE_H, (ctx) => {
    const W = FACE_W;
    const H = FACE_H;
    parchment(ctx, W, H, hashSeed(key));
    const hue = TOKEN_HEX[p.bonus];
    ctx.globalAlpha = 0.17;
    gem(ctx, W * 0.6, H * 0.57, 62, hue);
    ctx.globalAlpha = 1;
    // Level marks above the watermark, as on the card backs.
    for (let i = 0; i < p.level; i++) {
      ctx.beginPath();
      ctx.arc(W * 0.6 + (i - (p.level - 1) / 2) * 16, H * 0.33, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(110,78,36,0.55)';
      ctx.fill();
    }
    const band = 66;
    ctx.fillStyle = hue;
    ctx.fillRect(0, 0, W, band);
    const shade = ctx.createLinearGradient(0, 0, 0, band);
    shade.addColorStop(0, 'rgba(255,255,255,0.18)');
    shade.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, band);
    ctx.fillStyle = TABLE.brass;
    ctx.fillRect(0, band, W, 5);
    if (p.points > 0) numeral(ctx, String(p.points), 36, band / 2 + 3, 54, INK[p.bonus], outlineFor(p.bonus));
    // The bonus gem sits on a parchment disc so it reads on its own colour.
    ctx.beginPath();
    ctx.arc(W - 38, band / 2, 26, 0, Math.PI * 2);
    ctx.fillStyle = '#f4e9d0';
    ctx.fill();
    ctx.strokeStyle = TABLE.brass;
    ctx.lineWidth = 3;
    ctx.stroke();
    gem(ctx, W - 38, band / 2 + 1, 19, hue);
    // Big enough to read on a phone: up to four badges fill the space under the band.
    cost.forEach((g, k) => badge(ctx, g, p.cost[g]!, 32, H - 31 - k * 50, 24, 'disc'));
    ctx.strokeStyle = 'rgba(70,46,22,0.6)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, W - 4, H - 4);
  });
}

/** A card back: the level's colour, a gilt double border, a lattice and a medallion with the level's dots. A null level is the guild's plain back (a reserved card the viewer may not see). */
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
    ctx.save();
    ctx.beginPath();
    ctx.rect(16, 16, W - 32, H - 32);
    ctx.clip();
    ctx.strokeStyle = c.accent;
    ctx.globalAlpha = 0.2;
    ctx.lineWidth = 2;
    for (let i = -H; i < W + H; i += 22) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + H, H);
      ctx.moveTo(i, H);
      ctx.lineTo(i + H, 0);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(9, 9, W - 18, H - 18);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(17, 17, W - 34, H - 34);
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 46, 0, Math.PI * 2);
    ctx.fillStyle = c.deep;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.stroke();
    if (level) {
      for (let i = 0; i < level; i++) {
        ctx.beginPath();
        ctx.arc(W / 2 + (i - (level - 1) / 2) * 24, H / 2, 8.5, 0, Math.PI * 2);
        ctx.fillStyle = c.accent;
        ctx.fill();
      }
    } else crown(ctx, W / 2, H / 2, 46, c.accent, c.deep);
  });
}

export const NOBLE_TEX = 200;

/** A noble tile: prestige top left, the bonuses they ask for as little cards down the left, and a crowned portrait. */
export function nobleFace(id: string, p: NobleProps): CanvasTexture | null {
  const need = GEMS.filter((g) => (p.need[g] ?? 0) > 0);
  return texture(`noble|${id}|${p.points}|${need.map((g) => `${g}${p.need[g]}`).join(',')}`, NOBLE_TEX, NOBLE_TEX, (ctx) => {
    const S = NOBLE_TEX;
    const seed = hashSeed(id);
    parchment(ctx, S, S, seed);
    const robes = ['#6a2a4c', '#2d4a7a', '#2f6146', '#7a3a24', '#4a3a6e'];
    const robe = robes[seed % robes.length]!;
    // Portrait in an oval frame on the right.
    const cx = S * 0.64;
    const cy = S * 0.55;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52, 64, 0, 0, Math.PI * 2);
    const bg = ctx.createRadialGradient(cx, cy - 20, 6, cx, cy, 70);
    bg.addColorStop(0, '#f1dfb8');
    bg.addColorStop(1, '#c9a874');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = robe;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 62, 50, 40, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#e7c9a0';
    ctx.beginPath();
    ctx.arc(cx, cy - 6, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 22, 22, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    crown(ctx, cx, cy - 34, 34, TOKEN_HEX.gold, '#6b4a12');
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52, 64, 0, 0, Math.PI * 2);
    ctx.strokeStyle = TABLE.brass;
    ctx.lineWidth = 6;
    ctx.stroke();
    numeral(ctx, String(p.points), 34, 36, 50, '#3a2412', 'rgba(255,248,230,0.9)');
    need.forEach((g, k) => badge(ctx, g, p.need[g]!, 34, 86 + k * 46, 19, 'card'));
    ctx.strokeStyle = TABLE.brass;
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, S - 8, S - 8);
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

/** Wood grain for the table top (tiles). */
export function woodGrain(): CanvasTexture | null {
  return texture(
    'wood',
    512,
    512,
    (ctx) => {
      ctx.fillStyle = TABLE.wood;
      ctx.fillRect(0, 0, 512, 512);
      const rng = mulberry32(0x5eed);
      // Long, nearly straight grain lines with a slow wobble; dark latewood and faint light streaks.
      for (let i = 0; i < 220; i++) {
        const y0 = rng() * 512;
        const amp = 0.8 + rng() * 2.5;
        const freq = 1 + Math.floor(rng() * 3);
        const phase = rng() * Math.PI * 2;
        ctx.strokeStyle = rng() < 0.75 ? `rgba(30,16,6,${0.05 + rng() * 0.12})` : `rgba(255,220,170,${0.02 + rng() * 0.04})`;
        ctx.lineWidth = 0.5 + rng() * 1.6;
        ctx.beginPath();
        for (let x = 0; x <= 512; x += 8) {
          // Whole periods across the tile, so it repeats without a seam.
          const y = y0 + Math.sin((x / 512) * freq * Math.PI * 2 + phase) * amp;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
    true,
  );
}

/** Fine speckle for baize and leather (tiles). */
export function speckle(key: string, base: string, light: string, dark: string): CanvasTexture | null {
  return texture(
    `speckle|${key}`,
    128,
    128,
    (ctx) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, 128, 128);
      const rng = mulberry32(hashSeed(key));
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = rng() < 0.5 ? light : dark;
        ctx.fillRect(rng() * 128, rng() * 128, 1 + rng(), 1 + rng());
      }
    },
    true,
  );
}
