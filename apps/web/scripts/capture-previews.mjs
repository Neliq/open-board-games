#!/usr/bin/env node
/**
 * Records the homepage previews: for each game, a bot-only match is played in headless Chromium,
 * and we save a still thumbnail (.webp) and a short looping clip (.webm + .mp4) cropped to the
 * table canvas, into public/previews/.
 *
 *   pnpm dev -p 3311 &                    # or any running build
 *   pnpm previews [baseUrl] [gameId...]   # defaults: http://localhost:3311, every game
 *
 * Re-run it when a game's table changes visibly; tune a game's crop in FRAMING.
 *
 * Needs ffmpeg on PATH and Playwright's Chromium (`npx playwright install chromium`).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'previews');
const [baseUrl = 'http://localhost:3311', ...only] = process.argv.slice(2);
const GAMES = only.length ? only : ['lily-leap', 'gem-guild', 'tessera', 'cloudwrights'];

const VIEWPORT = { width: 1280, height: 800 };
const WARMUP_MS = 2500; // let the scene settle before the clip starts
const CLIP_S = 12;
const THUMB_AT_MS = 6000;
const OUT_W = 720;
/**
 * Per-game framing: a 16:10 window of the viewport, as a fraction `f` of its size centred on
 * (`cx`, `cy`), clamped inside the frame.
 */
const FRAMING = {
  'lily-leap': { f: 1, cx: 0.5, cy: 0.5 },
  'gem-guild': { f: 1, cx: 0.5, cy: 0.5 },
  tessera: { f: 0.8, cx: 0.64, cy: 0.42 },
};
/** Only the table: hide the HUD and the dev-mode indicator. */
const TABLE_ONLY_CSS = '* { visibility: hidden !important } canvas { visibility: visible !important } nextjs-portal { display: none !important }';

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

for (const id of GAMES) {
  const tmp = mkdtempSync(join(tmpdir(), `obg-preview-${id}-`));
  const context = await browser.newContext({ viewport: VIEWPORT, recordVideo: { dir: tmp, size: VIEWPORT } });
  await context.addInitScript(() => localStorage.setItem('obg:quality', 'high'));
  const t0 = Date.now();
  const page = await context.newPage();
  await page.goto(`${baseUrl}/play/local/${id}?seed=3`);

  for (const select of await page.getByLabel(/^Player \d+ type$/).all()) await select.selectOption('bot');
  await page.getByRole('button', { name: 'Start' }).click();
  const canvas = page.locator('canvas').first();
  await canvas.waitFor();

  // Dismiss any hand-off / intro screens while the bots play.
  const dismiss = setInterval(() => {
    page
      .getByRole('button', { name: 'Continue' })
      .click({ timeout: 200 })
      .catch(() => {});
  }, 300);

  await page.addStyleTag({ content: TABLE_ONLY_CSS });
  await page.waitForTimeout(WARMUP_MS);
  const start = (Date.now() - t0) / 1000;
  await page.waitForTimeout(THUMB_AT_MS);
  const shot = join(tmp, 'thumb.png');
  await page.screenshot({ path: shot });
  await page.waitForTimeout(CLIP_S * 1000 - THUMB_AT_MS);
  clearInterval(dismiss);

  const video = await page.video().path();
  await context.close();

  const even = (n) => Math.floor(n / 2) * 2;
  const { f, cx, cy } = FRAMING[id] ?? { f: 1, cx: 0.5, cy: 0.5 };
  const [w, h] = [even(VIEWPORT.width * f), even(VIEWPORT.height * f)];
  const x = even(Math.min(Math.max(VIEWPORT.width * cx - w / 2, 0), VIEWPORT.width - w));
  const y = even(Math.min(Math.max(VIEWPORT.height * cy - h / 2, 0), VIEWPORT.height - h));
  const crop = `crop=${w}:${h}:${x}:${y},scale=${OUT_W}:-2`;
  const ff = (...args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
  ff('-i', shot, '-vf', crop, '-quality', '82', join(OUT, `${id}.webp`));
  const clip = ['-ss', String(start), '-t', String(CLIP_S), '-i', video, '-an', '-vf', `${crop},fps=24`];
  ff(...clip, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '38', '-row-mt', '1', join(OUT, `${id}.webm`));
  ff(...clip, '-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(OUT, `${id}.mp4`));
  rmSync(tmp, { recursive: true, force: true });
  console.log(`✓ ${id}`);
}

await browser.close();
