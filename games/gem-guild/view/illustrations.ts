import { mulberry32 } from '@obg/renderer';
import type { Level } from '../src';

type Ctx = CanvasRenderingContext2D;
type Rng = () => number;

/**
 * Card pictures: little space-mining scenes drawn in 2D. Level 1 cards are the mines, level 2
 * the ships that haul from them, level 3 the outposts that run them. Each level has a few
 * scenes; a card shows the one its seed picks, with its gems in the card's bonus colour.
 */
type Scene = (ctx: Ctx, w: number, h: number, hue: string, rng: Rng) => void;

/** How many scenes each level offers. */
export const SCENES_PER_LEVEL = 4;

/** Draws scene `variant` of `level` into the box at (x, y), w × h, clipped to a rounded frame. */
export function drawScene(ctx: Ctx, level: Level, variant: number, x: number, y: number, w: number, h: number, hue: string, seed: number): void {
  const scenes = SCENES[level];
  const scene = scenes[((variant % scenes.length) + scenes.length) % scenes.length]!;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 10);
  ctx.clip();
  scene(ctx, w, h, hue, mulberry32(seed));
  ctx.restore();
  // The frame: a dark steel bezel with a lit outer lip and a glass sheen, like a screen set in the plate.
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#3a3e45';
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(x - 2.5, y - 2.5, w + 5, h + 5, 12);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.clip();
  const sheen = ctx.createLinearGradient(x, y, x + w * 0.6, y + h * 0.5);
  sheen.addColorStop(0, 'rgba(255,255,255,0.14)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

// ---------------------------------------------------------------- backdrops

function underground(ctx: Ctx, w: number, h: number, rng: Rng): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#2b211b');
  g.addColorStop(1, '#4a3a2e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Rock texture: angular blotches.
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,220,180,0.06)';
    poly(ctx, rng() * w, rng() * h, 6 + rng() * 14, 5 + Math.floor(rng() * 3), rng());
    ctx.fill();
  }
}

function space(ctx: Ctx, w: number, h: number, rng: Rng, tint = '#1d2a5a'): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#070a1a');
  g.addColorStop(1, tint);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // A faint nebula, then stars.
  const n = ctx.createRadialGradient(w * rng(), h * 0.4 * rng(), 2, w * 0.5, h * 0.3, w * 0.7);
  n.addColorStop(0, 'rgba(160,90,200,0.25)');
  n.addColorStop(1, 'rgba(160,90,200,0)');
  ctx.fillStyle = n;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.35 + rng() * 0.6})`;
    const s = rng() < 0.12 ? 2 : 1;
    ctx.fillRect(rng() * w, rng() * h, s, s);
  }
}

/** Grey cratered ground across the bottom, from height y. */
function regolith(ctx: Ctx, w: number, h: number, y: number, rng: Rng, color = '#8a857e'): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, y);
  for (let x = 0; x <= w; x += 12) ctx.lineTo(x, y + (rng() - 0.5) * 6);
  ctx.lineTo(w, h);
  ctx.fill();
  for (let i = 0; i < 6; i++) {
    const cx = rng() * w;
    const cy = y + 8 + rng() * (h - y - 10);
    const r = 3 + rng() * 6;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, r, r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------------------------------------------------------------- shapes

/** An irregular polygon (a rock) round (cx, cy). */
function poly(ctx: Ctx, cx: number, cy: number, r: number, n: number, jitter: number): void {
  ctx.beginPath();
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + jitter;
    const rr = r * (0.75 + 0.25 * Math.sin(k * 2.3 + jitter * 7));
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** A hexagonal crystal standing on its base at (x, y), `s` wide, leaning by `lean` radians. */
function crystal(ctx: Ctx, x: number, y: number, s: number, hue: string, lean = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  const h = s * 2.4;
  ctx.beginPath();
  ctx.moveTo(-s / 2, 0);
  ctx.lineTo(-s / 2, -h * 0.72);
  ctx.lineTo(0, -h);
  ctx.lineTo(s / 2, -h * 0.72);
  ctx.lineTo(s / 2, 0);
  ctx.closePath();
  ctx.fillStyle = hue;
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath();
  ctx.moveTo(-s / 2, 0);
  ctx.lineTo(-s / 2, -h * 0.72);
  ctx.lineTo(0, -h);
  ctx.lineTo(-s * 0.05, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,14,10,0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-s / 2, 0);
  ctx.lineTo(-s / 2, -h * 0.72);
  ctx.lineTo(0, -h);
  ctx.lineTo(s / 2, -h * 0.72);
  ctx.lineTo(s / 2, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

/** A small cut gem (a rhombus with a highlight) centred on (x, y). */
function gemlet(ctx: Ctx, x: number, y: number, r: number, hue: string): void {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.8, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.8, y);
  ctx.closePath();
  ctx.fillStyle = hue;
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,14,10,0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x - r * 0.8, y);
  ctx.lineTo(x - r * 0.1, y - r * 0.1);
  ctx.closePath();
  ctx.fill();
}

/** A soft glow round (x, y). */
function glow(ctx: Ctx, x: number, y: number, r: number, color: string, a = 0.5): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, withAlpha(color, a));
  g.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function withAlpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}

/** A rocket flame pointing down from (x, y). */
function flame(ctx: Ctx, x: number, y: number, w: number, len: number): void {
  const g = ctx.createLinearGradient(x, y, x, y + len);
  g.addColorStop(0, '#fff6c8');
  g.addColorStop(0.4, '#ffb347');
  g.addColorStop(1, 'rgba(255,80,40,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.quadraticCurveTo(x, y + len * 1.2, x + w / 2, y);
  ctx.fill();
}

// ---------------------------------------------------------------- level 1: the mines

/** A timbered shaft entrance in the rock face, rails running in, gems in the wall. */
const shaft: Scene = (ctx, w, h, hue, rng) => {
  underground(ctx, w, h, rng);
  const cx = w / 2;
  const top = h * 0.22;
  const bottom = h * 0.78;
  // The dark mouth.
  ctx.fillStyle = '#0c0907';
  ctx.beginPath();
  ctx.moveTo(cx - 34, bottom);
  ctx.lineTo(cx - 30, top + 10);
  ctx.quadraticCurveTo(cx, top - 6, cx + 30, top + 10);
  ctx.lineTo(cx + 34, bottom);
  ctx.fill();
  glow(ctx, cx, h * 0.5, 22, '#ffb347', 0.35);
  // Timbers.
  rect(ctx, cx - 40, top + 4, 9, bottom - top - 4, '#7a5230');
  rect(ctx, cx + 31, top + 4, 9, bottom - top - 4, '#7a5230');
  rect(ctx, cx - 46, top - 2, 92, 10, '#8b5e36');
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - 46, top - 2, 92, 10);
  // Floor and rails converging into the dark.
  rect(ctx, 0, bottom, w, h - bottom, '#3a2d23');
  ctx.strokeStyle = '#9aa0a8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 34, h);
  ctx.lineTo(cx - 8, h * 0.55);
  ctx.moveTo(cx + 34, h);
  ctx.lineTo(cx + 8, h * 0.55);
  ctx.stroke();
  ctx.strokeStyle = '#6b4a2c';
  ctx.lineWidth = 3;
  for (let k = 0; k < 4; k++) {
    const t = k / 4;
    const y = h - t * (h - h * 0.6);
    const half = 40 - t * 30;
    ctx.beginPath();
    ctx.moveTo(cx - half, y);
    ctx.lineTo(cx + half, y);
    ctx.stroke();
  }
  // Gems glinting in the rock either side.
  for (let i = 0; i < 4; i++) gemlet(ctx, i < 2 ? 8 + rng() * 16 : w - 24 + rng() * 16, top + rng() * (bottom - top), 4 + rng() * 2, hue);
  // A lantern hanging from the beam.
  ctx.strokeStyle = '#2a1e14';
  ctx.beginPath();
  ctx.moveTo(cx + 22, top + 8);
  ctx.lineTo(cx + 22, top + 20);
  ctx.stroke();
  glow(ctx, cx + 22, top + 24, 14, '#ffd27a', 0.7);
  rect(ctx, cx + 19, top + 20, 6, 8, '#ffd27a');
};

/** A mine cart heaped with gems on a rail, a timber prop behind. */
const cart: Scene = (ctx, w, h, hue, rng) => {
  underground(ctx, w, h, rng);
  rect(ctx, 14, 10, 8, h * 0.72, '#7a5230');
  rect(ctx, w - 22, 10, 8, h * 0.72, '#7a5230');
  rect(ctx, 6, 8, w - 12, 9, '#8b5e36');
  glow(ctx, w / 2, 30, 30, '#ffd27a', 0.3);
  const floor = h * 0.8;
  rect(ctx, 0, floor, w, h - floor, '#3a2d23');
  rect(ctx, 0, floor + 2, w, 3, '#9aa0a8');
  // The tub, wider at the top.
  const y0 = floor - 46;
  ctx.fillStyle = '#7a4a2c';
  ctx.beginPath();
  ctx.moveTo(w * 0.16, y0);
  ctx.lineTo(w * 0.84, y0);
  ctx.lineTo(w * 0.76, floor - 12);
  ctx.lineTo(w * 0.24, floor - 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#3b2414';
  ctx.lineWidth = 2;
  ctx.stroke();
  rect(ctx, w * 0.14, y0 - 3, w * 0.72, 5, '#4a4d52');
  for (const fx of [0.32, 0.68]) {
    ctx.fillStyle = '#2d2f33';
    ctx.beginPath();
    ctx.arc(w * fx, floor - 8, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9aa0a8';
    ctx.beginPath();
    ctx.arc(w * fx, floor - 8, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rivets.
  ctx.fillStyle = '#c9a35a';
  for (let k = 0; k < 5; k++) ctx.fillRect(w * 0.22 + k * w * 0.13, y0 + 8, 2, 2);
  // The heap.
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = '#5b524b';
    poly(ctx, w * 0.22 + rng() * w * 0.56, y0 - 4 - rng() * 6, 6 + rng() * 4, 6, rng());
    ctx.fill();
  }
  for (let i = 0; i < 6; i++) gemlet(ctx, w * 0.25 + rng() * w * 0.5, y0 - 8 - rng() * 12, 5 + rng() * 3, hue);
};

/** A pickaxe struck into a gem seam, chips flying. */
const pickaxe: Scene = (ctx, w, h, hue, rng) => {
  underground(ctx, w, h, rng);
  // The seam: a lighter band with crystals.
  ctx.fillStyle = 'rgba(255,230,200,0.08)';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.62);
  ctx.quadraticCurveTo(w * 0.5, h * 0.42, w, h * 0.58);
  ctx.lineTo(w, h * 0.8);
  ctx.quadraticCurveTo(w * 0.5, h * 0.6, 0, h * 0.84);
  ctx.fill();
  glow(ctx, w * 0.55, h * 0.62, 36, hue, 0.35);
  for (let i = 0; i < 7; i++) crystal(ctx, w * 0.15 + i * w * 0.11, h * 0.74 - Math.sin(i) * 6, 7 + rng() * 6, hue, (rng() - 0.5) * 0.6);
  // Haft and head.
  ctx.save();
  ctx.translate(w * 0.58, h * 0.5);
  ctx.rotate(-0.7);
  rect(ctx, -3, -62, 6, 66, '#8a5a32');
  ctx.fillStyle = '#7d828a';
  ctx.beginPath();
  ctx.moveTo(-30, -60);
  ctx.quadraticCurveTo(0, -72, 30, -60);
  ctx.lineTo(30, -56);
  ctx.quadraticCurveTo(0, -64, -30, -56);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#3b3d42';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
  // Chips.
  for (let i = 0; i < 6; i++) gemlet(ctx, w * 0.45 + rng() * w * 0.3, h * 0.3 + rng() * h * 0.2, 2 + rng() * 2, hue);
};

/** A cave full of big crystals, stalactites overhead. */
const cave: Scene = (ctx, w, h, hue, rng) => {
  underground(ctx, w, h, rng);
  glow(ctx, w / 2, h * 0.62, w * 0.6, hue, 0.4);
  ctx.fillStyle = '#21180f';
  for (let x = 0; x < w; x += 12 + rng() * 10) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 5, 14 + rng() * 22);
    ctx.lineTo(x + 10, 0);
    ctx.fill();
  }
  rect(ctx, 0, h * 0.84, w, h * 0.16, '#2b211b');
  crystal(ctx, w * 0.5, h * 0.88, 22, hue, 0);
  crystal(ctx, w * 0.3, h * 0.9, 15, hue, -0.35);
  crystal(ctx, w * 0.72, h * 0.9, 16, hue, 0.3);
  crystal(ctx, w * 0.14, h * 0.92, 9, hue, -0.5);
  crystal(ctx, w * 0.88, h * 0.92, 10, hue, 0.5);
};

// ---------------------------------------------------------------- level 2: the ships

/** A rocket climbing off an asteroid with a cargo pod of gems. */
const rocket: Scene = (ctx, w, h, hue, rng) => {
  space(ctx, w, h, rng);
  regolith(ctx, w, h, h * 0.84, rng);
  ctx.save();
  ctx.translate(w * 0.5, h * 0.46);
  ctx.rotate(0.18);
  flame(ctx, 0, 30, 14, 34);
  // Fins, body, nose, window.
  ctx.fillStyle = '#b8402f';
  ctx.beginPath();
  ctx.moveTo(-12, 18);
  ctx.lineTo(-22, 34);
  ctx.lineTo(-10, 30);
  ctx.moveTo(12, 18);
  ctx.lineTo(22, 34);
  ctx.lineTo(10, 30);
  ctx.fill();
  ctx.fillStyle = '#e8e4dc';
  ctx.beginPath();
  ctx.moveTo(-12, 30);
  ctx.lineTo(-12, -20);
  ctx.quadraticCurveTo(0, -50, 12, -20);
  ctx.lineTo(12, 30);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.stroke();
  rect(ctx, -12, 6, 24, 5, '#b8402f');
  ctx.fillStyle = '#2a3b66';
  ctx.beginPath();
  ctx.arc(0, -12, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c9a35a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  gemlet(ctx, w * 0.2, h * 0.84, 6, hue);
  gemlet(ctx, w * 0.82, h * 0.86, 5, hue);
};

/** A boxy cargo hauler towing a net of gems past a planet. */
const hauler: Scene = (ctx, w, h, hue, rng) => {
  space(ctx, w, h, rng, '#2a1f4a');
  ctx.fillStyle = '#3e6aa8';
  ctx.beginPath();
  ctx.arc(w * 0.85, h * 0.85, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.arc(w * 0.92, h * 0.9, 40, 0, Math.PI * 2);
  ctx.fill();
  // Ship.
  const sx = w * 0.3;
  const sy = h * 0.34;
  flame(ctx, sx - 30, sy, 8, -22);
  rect(ctx, sx - 30, sy - 10, 44, 20, '#cfc9bd');
  rect(ctx, sx + 14, sy - 6, 14, 12, '#e8e4dc');
  rect(ctx, sx + 20, sy - 3, 6, 5, '#2a3b66');
  rect(ctx, sx - 26, sy - 6, 10, 12, '#d0a040');
  rect(ctx, sx - 12, sy - 6, 10, 12, '#b8402f');
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.strokeRect(sx - 30, sy - 10, 44, 20);
  // Tow line and the net of gems.
  ctx.strokeStyle = '#9aa0a8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(sx - 4, sy + 10);
  ctx.lineTo(w * 0.42, h * 0.68);
  ctx.stroke();
  glow(ctx, w * 0.42, h * 0.74, 26, hue, 0.35);
  for (let i = 0; i < 7; i++) gemlet(ctx, w * 0.42 + (rng() - 0.5) * 28, h * 0.74 + (rng() - 0.5) * 18, 4 + rng() * 2, hue);
  ctx.strokeStyle = 'rgba(200,200,200,0.5)';
  ctx.beginPath();
  ctx.arc(w * 0.42, h * 0.74, 18, 0, Math.PI * 2);
  ctx.stroke();
};

/** A lander drilling into an asteroid, gems spraying from the bore. */
const drill: Scene = (ctx, w, h, hue, rng) => {
  space(ctx, w, h, rng);
  ctx.fillStyle = '#6f6a63';
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 1.05, w * 0.85, h * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  regolith(ctx, w, h, h * 0.72, rng, '#7d776f');
  const cx = w / 2;
  const base = h * 0.72;
  // Legs, body, dish, drill.
  ctx.strokeStyle = '#9aa0a8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - 14, base - 30);
  ctx.lineTo(cx - 28, base);
  ctx.moveTo(cx + 14, base - 30);
  ctx.lineTo(cx + 28, base);
  ctx.stroke();
  rect(ctx, cx - 18, base - 54, 36, 26, '#d8d2c6');
  rect(ctx, cx - 18, base - 44, 36, 4, '#d0a040');
  ctx.fillStyle = '#2a3b66';
  ctx.fillRect(cx - 10, base - 50, 8, 5);
  ctx.strokeStyle = '#cfc9bd';
  ctx.beginPath();
  ctx.moveTo(cx + 10, base - 54);
  ctx.lineTo(cx + 16, base - 66);
  ctx.stroke();
  ctx.fillStyle = '#cfc9bd';
  ctx.beginPath();
  ctx.ellipse(cx + 18, base - 68, 9, 4, -0.4, 0, Math.PI * 2);
  ctx.fill();
  rect(ctx, cx - 3, base - 28, 6, 34, '#7d828a');
  glow(ctx, cx, base + 8, 22, hue, 0.5);
  for (let i = 0; i < 6; i++) gemlet(ctx, cx + (rng() - 0.5) * 50, base - 4 - rng() * 22, 3 + rng() * 2, hue);
};

/** A saucer lifting gems from a crater on a tractor beam. */
const saucer: Scene = (ctx, w, h, hue, rng) => {
  space(ctx, w, h, rng, '#1f3a4a');
  regolith(ctx, w, h, h * 0.8, rng);
  const cx = w / 2;
  const cy = h * 0.28;
  const beam = ctx.createLinearGradient(0, cy, 0, h * 0.85);
  beam.addColorStop(0, withAlpha(hue, 0.55));
  beam.addColorStop(1, withAlpha(hue, 0.05));
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(cx - 10, cy + 6);
  ctx.lineTo(cx - 34, h * 0.85);
  ctx.lineTo(cx + 34, h * 0.85);
  ctx.lineTo(cx + 10, cy + 6);
  ctx.fill();
  for (let i = 0; i < 5; i++) gemlet(ctx, cx + (rng() - 0.5) * 30, cy + 20 + i * 14, 4 + rng() * 2, hue);
  ctx.fillStyle = '#9fc7d8';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 6, 14, 11, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#b9b5ad';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 38, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.stroke();
  ctx.fillStyle = '#ffd27a';
  for (let k = -2; k <= 2; k++) ctx.fillRect(cx + k * 13 - 1.5, cy - 1.5, 3, 3);
};

// ---------------------------------------------------------------- level 3: the outposts

/** Colony domes on a moon, a ringed planet hanging in the sky. */
const colony: Scene = (ctx, w, h, hue, rng) => {
  space(ctx, w, h, rng);
  const px = w * 0.62;
  const py = h * 0.3;
  ctx.strokeStyle = '#e5cf9a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(px, py, 44, 10, -0.3, Math.PI, Math.PI * 2);
  ctx.stroke();
  const g = ctx.createRadialGradient(px - 10, py - 10, 4, px, py, 28);
  g.addColorStop(0, '#f0a868');
  g.addColorStop(1, '#a4522e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(px, py, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(px, py, 44, 10, -0.3, 0, Math.PI);
  ctx.stroke();
  regolith(ctx, w, h, h * 0.74, rng);
  for (const [dx, r] of [
    [0.28, 22],
    [0.62, 16],
    [0.86, 11],
  ] as const) {
    const x = w * dx;
    const y = h * 0.78;
    ctx.fillStyle = 'rgba(180,220,255,0.35)';
    ctx.beginPath();
    ctx.arc(x, y, r, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(230,240,255,0.8)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    glow(ctx, x, y - r * 0.3, r * 0.8, hue, 0.5);
    gemlet(ctx, x, y - r * 0.35, r * 0.25, hue);
  }
  rect(ctx, w * 0.36, h * 0.78 - 3, w * 0.2, 3, '#9aa0a8');
};

/** A ring station turning over a planet's limb, a gem-shaped core at its hub. */
const station: Scene = (ctx, w, h, hue, rng) => {
  space(ctx, w, h, rng, '#16304a');
  ctx.fillStyle = '#2f6b8f';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 1.55, h * 0.75, 0, Math.PI * 2);
  ctx.fill();
  glow(ctx, w * 0.5, h * 0.82, w * 0.7, '#8fd0ff', 0.25);
  const cx = w / 2;
  const cy = h * 0.4;
  ctx.strokeStyle = '#cfc9bd';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 44, 18, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffd27a';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 4]);
  ctx.beginPath();
  ctx.ellipse(cx, cy, 44, 18, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#9aa0a8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 44, cy);
  ctx.lineTo(cx + 44, cy);
  ctx.moveTo(cx, cy - 18);
  ctx.lineTo(cx, cy + 18);
  ctx.stroke();
  glow(ctx, cx, cy, 18, hue, 0.6);
  gemlet(ctx, cx, cy, 9, hue);
  // Solar panels.
  rect(ctx, cx - 6, cy - 34, 12, 10, '#2a3b66');
  rect(ctx, cx - 6, cy + 24, 12, 10, '#2a3b66');
};

/** An asteroid hollowed into a base: lit windows, a landing pad and a gem beacon. */
const fortress: Scene = (ctx, w, h, hue, rng) => {
  space(ctx, w, h, rng, '#2a1f3a');
  const cx = w / 2;
  const cy = h * 0.55;
  ctx.fillStyle = '#6f6a63';
  poly(ctx, cx, cy, 46, 9, 0.4);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  poly(ctx, cx + 8, cy + 8, 40, 9, 0.9);
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(cx + (rng() - 0.5) * 60, cy + (rng() - 0.5) * 50, 3 + rng() * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffd27a';
  for (let i = 0; i < 9; i++) ctx.fillRect(cx - 24 + (i % 3) * 16 + rng() * 4, cy - 14 + Math.floor(i / 3) * 12, 4, 3);
  rect(ctx, cx - 16, cy - 48, 32, 4, '#9aa0a8');
  rect(ctx, cx - 1, cy - 66, 2, 18, '#9aa0a8');
  glow(ctx, cx, cy - 70, 16, hue, 0.7);
  gemlet(ctx, cx, cy - 70, 6, hue);
  // A shuttle coming in.
  rect(ctx, w * 0.12, h * 0.16, 14, 6, '#e8e4dc');
  flame(ctx, w * 0.1, h * 0.16 + 3, 4, -10);
};

/** A crane loading gems on the moon, the home planet rising behind. */
const moonMine: Scene = (ctx, w, h, hue, rng) => {
  space(ctx, w, h, rng);
  const g = ctx.createRadialGradient(w * 0.24, h * 0.24, 2, w * 0.24, h * 0.24, 24);
  g.addColorStop(0, '#7fc7ff');
  g.addColorStop(0.7, '#2f6bd1');
  g.addColorStop(1, '#1a3a7a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(w * 0.24, h * 0.24, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(80,170,100,0.8)';
  ctx.beginPath();
  ctx.ellipse(w * 0.2, h * 0.22, 7, 5, 0.4, 0, Math.PI * 2);
  ctx.fill();
  regolith(ctx, w, h, h * 0.72, rng, '#a19c94');
  // Crane.
  const bx = w * 0.62;
  const by = h * 0.74;
  ctx.strokeStyle = '#d0a040';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx, by - 62);
  ctx.lineTo(bx - 44, by - 52);
  ctx.stroke();
  ctx.lineWidth = 1;
  for (let k = 0; k < 6; k++) {
    ctx.beginPath();
    ctx.moveTo(bx - 3, by - k * 10);
    ctx.lineTo(bx + 3, by - k * 10 - 10);
    ctx.stroke();
  }
  ctx.strokeStyle = '#9aa0a8';
  ctx.beginPath();
  ctx.moveTo(bx - 40, by - 53);
  ctx.lineTo(bx - 40, by - 24);
  ctx.stroke();
  rect(ctx, bx - 50, by - 24, 20, 12, '#7a4a2c');
  for (let i = 0; i < 4; i++) gemlet(ctx, bx - 46 + i * 5, by - 26, 3, hue);
  // Gem heap at the foot.
  glow(ctx, w * 0.84, by + 2, 18, hue, 0.4);
  for (let i = 0; i < 6; i++) gemlet(ctx, w * 0.78 + rng() * 22, by + 4 - rng() * 10, 3 + rng() * 2, hue);
};

const SCENES: Record<Level, Scene[]> = {
  1: [shaft, cart, pickaxe, cave],
  2: [rocket, hauler, drill, saucer],
  3: [colony, station, fortress, moonMine],
};
