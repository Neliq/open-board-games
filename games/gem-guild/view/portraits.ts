type Ctx = CanvasRenderingContext2D;

/**
 * Noble portraits: ten patrons of the mining world, one per noble tile. Each is a bust drawn in
 * a circle of radius `r` centred on (cx, cy); the caller clips to the circle and frames it.
 */
type Portrait = (ctx: Ctx, cx: number, cy: number, r: number) => void;

export const PORTRAIT_COUNT = 10;

/** Draws portrait `i` (wrapping) into the circle at (cx, cy), radius r. */
export function drawPortrait(ctx: Ctx, i: number, cx: number, cy: number, r: number): void {
  const p = PORTRAITS[((i % PORTRAITS.length) + PORTRAITS.length) % PORTRAITS.length]!;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  p(ctx, cx, cy, r);
  ctx.restore();
}

// ---------------------------------------------------------------- pieces

const SKIN = ['#f1d3b5', '#e2b48c', '#c98e62', '#8d5a3b'] as const;
const INK = 'rgba(30,22,16,0.85)';

function fill(ctx: Ctx, color: string, path: () => void): void {
  ctx.beginPath();
  path();
  ctx.fillStyle = color;
  ctx.fill();
}

function outline(ctx: Ctx, w = 1.5): void {
  ctx.strokeStyle = INK;
  ctx.lineWidth = w;
  ctx.stroke();
}

/** Backdrops: a quarry under a red sky, open space, or a lamplit tunnel. */
function backdrop(ctx: Ctx, cx: number, cy: number, r: number, kind: 'quarry' | 'space' | 'tunnel' | 'dome'): void {
  const x = cx - r;
  const y = cy - r;
  const d = r * 2;
  if (kind === 'space') {
    const g = ctx.createLinearGradient(0, y, 0, y + d);
    g.addColorStop(0, '#0b1030');
    g.addColorStop(1, '#2b2450');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, d, d);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 18; i++) ctx.fillRect(x + ((i * 37) % d), y + ((i * 53) % (d * 0.6)), 1.5, 1.5);
    fill(ctx, '#d08a5a', () => ctx.arc(cx + r * 0.72, cy - r * 0.62, r * 0.18, 0, Math.PI * 2));
  } else if (kind === 'tunnel') {
    const g = ctx.createRadialGradient(cx, cy - r * 0.3, 2, cx, cy, r * 1.2);
    g.addColorStop(0, '#7a5a3a');
    g.addColorStop(1, '#241a12');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, d, d);
    ctx.fillStyle = '#5a3d24';
    ctx.fillRect(x + r * 0.15, y, r * 0.18, d);
    ctx.fillRect(x + d - r * 0.33, y, r * 0.18, d);
    ctx.fillRect(x, y + r * 0.25, d, r * 0.16);
  } else if (kind === 'dome') {
    const g = ctx.createLinearGradient(0, y, 0, y + d);
    g.addColorStop(0, '#6fa3c8');
    g.addColorStop(1, '#c8dbe6');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, d, d);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.ellipse(cx + k * r * 0.45, cy + r, r * 0.5, r * 1.8, 0, Math.PI, 0);
      ctx.stroke();
    }
  } else {
    const g = ctx.createLinearGradient(0, y, 0, y + d);
    g.addColorStop(0, '#c9714a');
    g.addColorStop(0.6, '#e6a77a');
    g.addColorStop(1, '#8c8a86');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, d, d);
    ctx.fillStyle = '#7d7b77';
    ctx.beginPath();
    ctx.moveTo(x, y + d * 0.62);
    for (let k = 0; k <= 6; k++) ctx.lineTo(x + (k / 6) * d, y + d * (0.55 + (k % 2) * 0.08));
    ctx.lineTo(x + d, y + d);
    ctx.lineTo(x, y + d);
    ctx.fill();
  }
}

/** Shoulders and chest in `color`, from the bottom of the circle up to `top`. */
function shoulders(ctx: Ctx, cx: number, cy: number, r: number, color: string, top = 0.38): void {
  fill(ctx, color, () => {
    ctx.moveTo(cx - r * 1.0, cy + r);
    ctx.quadraticCurveTo(cx - r * 0.95, cy + r * top, cx - r * 0.3, cy + r * (top - 0.05));
    ctx.lineTo(cx + r * 0.3, cy + r * (top - 0.05));
    ctx.quadraticCurveTo(cx + r * 0.95, cy + r * top, cx + r * 1.0, cy + r);
    ctx.closePath();
  });
  outline(ctx);
}

/** A neck and an oval head; returns the head's centre and radius. */
function head(ctx: Ctx, cx: number, cy: number, r: number, skin: string, dy = 0): { hx: number; hy: number; hr: number } {
  const hx = cx;
  const hy = cy - r * 0.18 + dy;
  const hr = r * 0.34;
  fill(ctx, skin, () => ctx.rect(cx - r * 0.12, hy + hr * 0.6, r * 0.24, r * 0.3));
  fill(ctx, skin, () => ctx.ellipse(hx, hy, hr * 0.88, hr, 0, 0, Math.PI * 2));
  outline(ctx);
  return { hx, hy, hr };
}

function eyes(ctx: Ctx, hx: number, hy: number, hr: number, color = '#2a1e14'): void {
  for (const s of [-1, 1]) fill(ctx, color, () => ctx.arc(hx + s * hr * 0.35, hy - hr * 0.05, hr * 0.09, 0, Math.PI * 2));
}

function smile(ctx: Ctx, hx: number, hy: number, hr: number): void {
  ctx.beginPath();
  ctx.arc(hx, hy + hr * 0.3, hr * 0.28, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function brows(ctx: Ctx, hx: number, hy: number, hr: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = hr * 0.1;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(hx + s * hr * 0.18, hy - hr * 0.25);
    ctx.lineTo(hx + s * hr * 0.52, hy - hr * 0.3);
    ctx.stroke();
  }
}

/** A hard hat with a brim and a lamp on the front. */
function hardHat(ctx: Ctx, hx: number, hy: number, hr: number, color: string, lamp = true): void {
  fill(ctx, color, () => ctx.ellipse(hx, hy - hr * 0.45, hr * 1.0, hr * 0.75, 0, Math.PI, 0));
  outline(ctx);
  fill(ctx, color, () => ctx.ellipse(hx, hy - hr * 0.45, hr * 1.25, hr * 0.16, 0, 0, Math.PI * 2));
  outline(ctx);
  if (lamp) {
    const g = ctx.createRadialGradient(hx, hy - hr * 0.75, 1, hx, hy - hr * 0.75, hr * 0.6);
    g.addColorStop(0, 'rgba(255,250,200,1)');
    g.addColorStop(1, 'rgba(255,250,200,0)');
    ctx.fillStyle = g;
    ctx.fillRect(hx - hr * 0.6, hy - hr * 1.35, hr * 1.2, hr * 1.2);
    fill(ctx, '#fff4c0', () => ctx.arc(hx, hy - hr * 0.75, hr * 0.16, 0, Math.PI * 2));
    outline(ctx, 1);
  }
}

// ---------------------------------------------------------------- the ten

/** The foreman: hard hat and lamp, orange hi-vis, a big moustache. */
const foreman: Portrait = (ctx, cx, cy, r) => {
  backdrop(ctx, cx, cy, r, 'quarry');
  shoulders(ctx, cx, cy, r, '#e0772c');
  ctx.fillStyle = '#e8f0d0';
  ctx.fillRect(cx - r, cy + r * 0.62, r * 2, r * 0.1);
  const { hx, hy, hr } = head(ctx, cx, cy, r, SKIN[1]);
  eyes(ctx, hx, hy, hr);
  brows(ctx, hx, hy, hr, '#4a2e1a');
  fill(ctx, '#5a3a22', () => {
    ctx.moveTo(hx - hr * 0.6, hy + hr * 0.35);
    ctx.quadraticCurveTo(hx, hy + hr * 0.05, hx + hr * 0.6, hy + hr * 0.35);
    ctx.quadraticCurveTo(hx, hy + hr * 0.25, hx - hr * 0.6, hy + hr * 0.35);
  });
  hardHat(ctx, hx, hy, hr, '#f2c230');
};

/** The ship's captain: navy coat with gold buttons, peaked cap, grey beard. */
const captain: Portrait = (ctx, cx, cy, r) => {
  backdrop(ctx, cx, cy, r, 'space');
  shoulders(ctx, cx, cy, r, '#22305a');
  for (let k = 0; k < 3; k++) fill(ctx, '#e0ac34', () => ctx.arc(cx, cy + r * (0.55 + k * 0.15), r * 0.04, 0, Math.PI * 2));
  fill(ctx, '#e0ac34', () => ctx.rect(cx - r * 0.95, cy + r * 0.42, r * 0.35, r * 0.06));
  fill(ctx, '#e0ac34', () => ctx.rect(cx + r * 0.6, cy + r * 0.42, r * 0.35, r * 0.06));
  const { hx, hy, hr } = head(ctx, cx, cy, r, SKIN[0]);
  fill(ctx, '#d8d8d8', () => {
    ctx.moveTo(hx - hr * 0.85, hy);
    ctx.quadraticCurveTo(hx - hr * 0.8, hy + hr * 1.25, hx, hy + hr * 1.2);
    ctx.quadraticCurveTo(hx + hr * 0.8, hy + hr * 1.25, hx + hr * 0.85, hy);
    ctx.quadraticCurveTo(hx, hy + hr * 0.55, hx - hr * 0.85, hy);
  });
  outline(ctx);
  eyes(ctx, hx, hy, hr);
  // Peaked cap.
  fill(ctx, '#1a2446', () => ctx.ellipse(hx, hy - hr * 0.62, hr * 1.05, hr * 0.42, 0, Math.PI, 0));
  outline(ctx);
  fill(ctx, '#0e1428', () => ctx.ellipse(hx, hy - hr * 0.6, hr * 1.0, hr * 0.14, 0, 0, Math.PI));
  fill(ctx, '#f2f2f2', () => ctx.rect(hx - hr * 1.0, hy - hr * 0.78, hr * 2.0, hr * 0.14));
  fill(ctx, '#e0ac34', () => ctx.arc(hx, hy - hr * 0.95, hr * 0.15, 0, Math.PI * 2));
  outline(ctx, 1);
};

/** The engineer: teal overalls, goggles pushed up, a spanner over the shoulder. */
const engineer: Portrait = (ctx, cx, cy, r) => {
  backdrop(ctx, cx, cy, r, 'tunnel');
  // Spanner behind the shoulder.
  ctx.save();
  ctx.translate(cx + r * 0.55, cy + r * 0.1);
  ctx.rotate(-0.5);
  fill(ctx, '#9aa0a8', () => ctx.rect(-r * 0.05, -r * 0.6, r * 0.1, r * 0.9));
  outline(ctx);
  fill(ctx, '#9aa0a8', () => ctx.arc(0, -r * 0.62, r * 0.14, 0, Math.PI * 2));
  outline(ctx);
  fill(ctx, '#241a12', () => ctx.rect(-r * 0.04, -r * 0.78, r * 0.08, r * 0.14));
  ctx.restore();
  shoulders(ctx, cx, cy, r, '#2f8a86');
  fill(ctx, '#2f8a86', () => ctx.rect(cx - r * 0.35, cy + r * 0.3, r * 0.1, r * 0.7));
  fill(ctx, '#2f8a86', () => ctx.rect(cx + r * 0.25, cy + r * 0.3, r * 0.1, r * 0.7));
  const { hx, hy, hr } = head(ctx, cx, cy, r, SKIN[3]);
  fill(ctx, '#1d140c', () => ctx.ellipse(hx, hy - hr * 0.55, hr * 0.92, hr * 0.55, 0, Math.PI, 0));
  eyes(ctx, hx, hy, hr);
  smile(ctx, hx, hy, hr);
  // Goggles on the forehead.
  fill(ctx, '#3b2a1c', () => ctx.rect(hx - hr * 0.95, hy - hr * 0.62, hr * 1.9, hr * 0.14));
  for (const s of [-1, 1]) {
    fill(ctx, '#8fd0e8', () => ctx.arc(hx + s * hr * 0.38, hy - hr * 0.55, hr * 0.24, 0, Math.PI * 2));
    ctx.strokeStyle = '#c9a35a';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
};

/** The geologist: hair in a bun, round glasses, a lab coat, a crystal held up. */
const geologist: Portrait = (ctx, cx, cy, r) => {
  backdrop(ctx, cx, cy, r, 'dome');
  shoulders(ctx, cx, cy, r, '#f0f0ec');
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.moveTo(cx, cy + r * 0.35);
  ctx.lineTo(cx, cy + r);
  ctx.stroke();
  const { hx, hy, hr } = head(ctx, cx, cy, r, SKIN[2]);
  fill(ctx, '#3a2418', () => ctx.ellipse(hx, hy - hr * 0.4, hr * 0.98, hr * 0.7, 0, Math.PI, 0));
  fill(ctx, '#3a2418', () => ctx.arc(hx, hy - hr * 1.15, hr * 0.38, 0, Math.PI * 2));
  outline(ctx);
  eyes(ctx, hx, hy, hr);
  smile(ctx, hx, hy, hr);
  ctx.strokeStyle = '#2a2a2a';
  ctx.lineWidth = 2;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(hx + s * hr * 0.35, hy - hr * 0.05, hr * 0.22, 0, Math.PI * 2);
    ctx.stroke();
  }
  // The crystal in her raised hand.
  const gx = cx - r * 0.55;
  const gy = cy + r * 0.25;
  fill(ctx, SKIN[2], () => ctx.ellipse(gx, gy + r * 0.12, r * 0.12, r * 0.09, 0, 0, Math.PI * 2));
  outline(ctx);
  fill(ctx, '#5fd39a', () => {
    ctx.moveTo(gx, gy - r * 0.3);
    ctx.lineTo(gx + r * 0.1, gy - r * 0.05);
    ctx.lineTo(gx, gy + r * 0.08);
    ctx.lineTo(gx - r * 0.1, gy - r * 0.05);
    ctx.closePath();
  });
  outline(ctx);
};

/** The robot overseer: a riveted steel head, a glowing visor, an antenna. */
const robot: Portrait = (ctx, cx, cy, r) => {
  backdrop(ctx, cx, cy, r, 'quarry');
  shoulders(ctx, cx, cy, r, '#7d828a');
  for (const s of [-1, 1]) fill(ctx, '#f2c230', () => ctx.rect(cx + s * r * 0.55 - r * 0.12, cy + r * 0.5, r * 0.24, r * 0.1));
  const hx = cx;
  const hy = cy - r * 0.15;
  const s = r * 0.36;
  fill(ctx, '#5b6068', () => ctx.rect(hx - r * 0.1, hy + s * 0.8, r * 0.2, r * 0.25));
  fill(ctx, '#aeb4bc', () => ctx.roundRect(hx - s, hy - s * 0.9, s * 2, s * 1.8, s * 0.3));
  outline(ctx);
  fill(ctx, '#1a1d22', () => ctx.roundRect(hx - s * 0.75, hy - s * 0.3, s * 1.5, s * 0.45, s * 0.2));
  const g = ctx.createLinearGradient(hx - s * 0.7, 0, hx + s * 0.7, 0);
  g.addColorStop(0, 'rgba(255,80,60,0.2)');
  g.addColorStop(0.5, 'rgba(255,120,80,1)');
  g.addColorStop(1, 'rgba(255,80,60,0.2)');
  ctx.fillStyle = g;
  ctx.fillRect(hx - s * 0.65, hy - s * 0.15, s * 1.3, s * 0.15);
  for (const k of [-1, 1]) for (const j of [-1, 1]) fill(ctx, '#6b7078', () => ctx.arc(hx + k * s * 0.8, hy + j * s * 0.7, s * 0.07, 0, Math.PI * 2));
  for (let k = 0; k < 4; k++) fill(ctx, '#6b7078', () => ctx.rect(hx - s * 0.45 + k * s * 0.3, hy + s * 0.4, s * 0.15, s * 0.22));
  ctx.strokeStyle = '#5b6068';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hx, hy - s * 0.9);
  ctx.lineTo(hx, hy - s * 1.5);
  ctx.stroke();
  fill(ctx, '#ff5a3c', () => ctx.arc(hx, hy - s * 1.55, s * 0.12, 0, Math.PI * 2));
};

/** The alien trader: green skin, large dark eyes, eye-stalk antennae, a jewelled violet robe. */
const alien: Portrait = (ctx, cx, cy, r) => {
  backdrop(ctx, cx, cy, r, 'space');
  shoulders(ctx, cx, cy, r, '#6a3a8a');
  fill(ctx, '#e0ac34', () => ctx.arc(cx, cy + r * 0.5, r * 0.08, 0, Math.PI * 2));
  fill(ctx, '#ff6b6b', () => ctx.arc(cx, cy + r * 0.5, r * 0.04, 0, Math.PI * 2));
  const skin = '#7fc96a';
  for (const s of [-1, 1]) {
    ctx.strokeStyle = skin;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + s * r * 0.15, cy - r * 0.45);
    ctx.quadraticCurveTo(cx + s * r * 0.35, cy - r * 0.8, cx + s * r * 0.3, cy - r * 0.85);
    ctx.stroke();
    fill(ctx, skin, () => ctx.arc(cx + s * r * 0.3, cy - r * 0.86, r * 0.06, 0, Math.PI * 2));
    outline(ctx, 1);
  }
  const hx = cx;
  const hy = cy - r * 0.15;
  const hr = r * 0.36;
  fill(ctx, skin, () => ctx.rect(cx - r * 0.1, hy + hr * 0.6, r * 0.2, r * 0.3));
  fill(ctx, skin, () => {
    ctx.moveTo(hx - hr, hy - hr * 0.2);
    ctx.quadraticCurveTo(hx - hr, hy - hr * 1.1, hx, hy - hr * 1.05);
    ctx.quadraticCurveTo(hx + hr, hy - hr * 1.1, hx + hr, hy - hr * 0.2);
    ctx.quadraticCurveTo(hx + hr * 0.5, hy + hr * 1.0, hx, hy + hr * 0.95);
    ctx.quadraticCurveTo(hx - hr * 0.5, hy + hr * 1.0, hx - hr, hy - hr * 0.2);
  });
  outline(ctx);
  for (const s of [-1, 1]) {
    fill(ctx, '#121418', () => ctx.ellipse(hx + s * hr * 0.42, hy - hr * 0.1, hr * 0.28, hr * 0.38, s * -0.4, 0, Math.PI * 2));
    fill(ctx, '#ffffff', () => ctx.arc(hx + s * hr * 0.36, hy - hr * 0.25, hr * 0.07, 0, Math.PI * 2));
  }
  smile(ctx, hx, hy + hr * 0.15, hr * 0.6);
};

/** The astronaut: a white suit and a gold visor reflecting the quarry. */
const astronaut: Portrait = (ctx, cx, cy, r) => {
  backdrop(ctx, cx, cy, r, 'space');
  shoulders(ctx, cx, cy, r, '#e6e2da', 0.3);
  fill(ctx, '#b8402f', () => ctx.rect(cx + r * 0.45, cy + r * 0.45, r * 0.25, r * 0.12));
  fill(ctx, '#3a6ab0', () => ctx.rect(cx - r * 0.2, cy + r * 0.5, r * 0.4, r * 0.25));
  outline(ctx, 1);
  const hx = cx;
  const hy = cy - r * 0.18;
  fill(ctx, '#f2f0ea', () => ctx.arc(hx, hy, r * 0.46, 0, Math.PI * 2));
  outline(ctx);
  const g = ctx.createLinearGradient(hx - r * 0.3, hy - r * 0.3, hx + r * 0.3, hy + r * 0.3);
  g.addColorStop(0, '#f5d27a');
  g.addColorStop(0.5, '#b37a2a');
  g.addColorStop(1, '#5a3a14');
  ctx.beginPath();
  ctx.ellipse(hx, hy + r * 0.02, r * 0.34, r * 0.28, 0, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  outline(ctx);
  // The quarry reflected in the visor, and a glint.
  fill(ctx, 'rgba(120,118,114,0.7)', () => ctx.ellipse(hx, hy + r * 0.18, r * 0.3, r * 0.1, 0, 0, Math.PI));
  fill(ctx, 'rgba(255,255,255,0.7)', () => ctx.ellipse(hx - r * 0.15, hy - r * 0.1, r * 0.08, r * 0.04, -0.6, 0, Math.PI * 2));
};

/** The baroness: piled hair with a gem tiara, a high collar, drop earrings. */
const baroness: Portrait = (ctx, cx, cy, r) => {
  backdrop(ctx, cx, cy, r, 'dome');
  shoulders(ctx, cx, cy, r, '#8a1f3a');
  fill(ctx, '#e6d7b8', () => {
    ctx.moveTo(cx - r * 0.35, cy + r * 0.32);
    ctx.lineTo(cx - r * 0.5, cy + r * 0.05);
    ctx.lineTo(cx - r * 0.12, cy + r * 0.25);
    ctx.lineTo(cx + r * 0.12, cy + r * 0.25);
    ctx.lineTo(cx + r * 0.5, cy + r * 0.05);
    ctx.lineTo(cx + r * 0.35, cy + r * 0.32);
    ctx.closePath();
  });
  outline(ctx);
  const { hx, hy, hr } = head(ctx, cx, cy, r, SKIN[0], r * 0.03);
  fill(ctx, '#2a1a24', () => ctx.ellipse(hx, hy - hr * 0.75, hr * 0.95, hr * 0.85, 0, Math.PI, 0));
  fill(ctx, '#2a1a24', () => ctx.ellipse(hx, hy - hr * 1.35, hr * 0.6, hr * 0.5, 0, 0, Math.PI * 2));
  outline(ctx);
  eyes(ctx, hx, hy, hr);
  fill(ctx, '#b83a4a', () => ctx.ellipse(hx, hy + hr * 0.45, hr * 0.18, hr * 0.08, 0, 0, Math.PI * 2));
  for (const s of [-1, 1]) fill(ctx, '#4a8ae0', () => ctx.arc(hx + s * hr * 0.92, hy + hr * 0.35, hr * 0.1, 0, Math.PI * 2));
  // Tiara.
  fill(ctx, '#e0ac34', () => {
    ctx.moveTo(hx - hr * 0.7, hy - hr * 0.7);
    ctx.lineTo(hx - hr * 0.35, hy - hr * 1.05);
    ctx.lineTo(hx, hy - hr * 0.85);
    ctx.lineTo(hx + hr * 0.35, hy - hr * 1.05);
    ctx.lineTo(hx + hr * 0.7, hy - hr * 0.7);
    ctx.closePath();
  });
  outline(ctx, 1);
  fill(ctx, '#ff6b6b', () => ctx.arc(hx, hy - hr * 0.88, hr * 0.1, 0, Math.PI * 2));
};

/** The prospector: wide-brimmed hat, bushy beard, red neckerchief. */
const prospector: Portrait = (ctx, cx, cy, r) => {
  backdrop(ctx, cx, cy, r, 'quarry');
  shoulders(ctx, cx, cy, r, '#6b4a2c');
  fill(ctx, '#c0392b', () => {
    ctx.moveTo(cx - r * 0.3, cy + r * 0.32);
    ctx.lineTo(cx + r * 0.3, cy + r * 0.32);
    ctx.lineTo(cx, cy + r * 0.62);
    ctx.closePath();
  });
  outline(ctx);
  const { hx, hy, hr } = head(ctx, cx, cy, r, SKIN[1]);
  fill(ctx, '#8a6a4a', () => {
    ctx.moveTo(hx - hr * 0.88, hy);
    ctx.quadraticCurveTo(hx - hr, hy + hr * 1.5, hx, hy + hr * 1.45);
    ctx.quadraticCurveTo(hx + hr, hy + hr * 1.5, hx + hr * 0.88, hy);
    ctx.quadraticCurveTo(hx, hy + hr * 0.4, hx - hr * 0.88, hy);
  });
  outline(ctx);
  eyes(ctx, hx, hy, hr);
  brows(ctx, hx, hy, hr, '#6a4a2a');
  fill(ctx, '#7a5a32', () => ctx.ellipse(hx, hy - hr * 0.55, hr * 1.55, hr * 0.2, -0.05, 0, Math.PI * 2));
  outline(ctx);
  fill(ctx, '#7a5a32', () => ctx.ellipse(hx, hy - hr * 0.62, hr * 0.8, hr * 0.62, 0, Math.PI, 0));
  outline(ctx);
  fill(ctx, '#3b2414', () => ctx.rect(hx - hr * 0.8, hy - hr * 0.72, hr * 1.6, hr * 0.12));
};

/** The cyborg miner: a scarred helmet, a breathing mask, one glowing mechanical eye. */
const cyborg: Portrait = (ctx, cx, cy, r) => {
  backdrop(ctx, cx, cy, r, 'tunnel');
  shoulders(ctx, cx, cy, r, '#3d4148');
  for (const s of [-1, 1]) fill(ctx, '#5b6068', () => ctx.ellipse(cx + s * r * 0.6, cy + r * 0.45, r * 0.25, r * 0.12, 0, 0, Math.PI * 2));
  const { hx, hy, hr } = head(ctx, cx, cy, r, SKIN[2]);
  fill(ctx, '#2a1e14', () => ctx.arc(hx - hr * 0.35, hy - hr * 0.05, hr * 0.09, 0, Math.PI * 2));
  // Mechanical eye.
  fill(ctx, '#5b6068', () => ctx.arc(hx + hr * 0.38, hy - hr * 0.05, hr * 0.26, 0, Math.PI * 2));
  outline(ctx);
  const g = ctx.createRadialGradient(hx + hr * 0.38, hy - hr * 0.05, 0, hx + hr * 0.38, hy - hr * 0.05, hr * 0.4);
  g.addColorStop(0, 'rgba(255,90,60,1)');
  g.addColorStop(0.4, 'rgba(255,90,60,0.6)');
  g.addColorStop(1, 'rgba(255,90,60,0)');
  ctx.fillStyle = g;
  ctx.fillRect(hx, hy - hr * 0.5, hr * 0.8, hr * 0.9);
  // Mask.
  fill(ctx, '#4a4e55', () => ctx.roundRect(hx - hr * 0.5, hy + hr * 0.2, hr, hr * 0.55, hr * 0.2));
  outline(ctx);
  for (let k = 0; k < 3; k++) fill(ctx, '#2a2d33', () => ctx.rect(hx - hr * 0.3 + k * hr * 0.25, hy + hr * 0.35, hr * 0.1, hr * 0.28));
  hardHat(ctx, hx, hy, hr, '#9aa0a8', false);
  ctx.strokeStyle = 'rgba(40,40,40,0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.5, hy - hr * 0.9);
  ctx.lineTo(hx - hr * 0.2, hy - hr * 0.6);
  ctx.stroke();
};

const PORTRAITS: Portrait[] = [foreman, captain, engineer, geologist, robot, alien, astronaut, baroness, prospector, cyborg];
