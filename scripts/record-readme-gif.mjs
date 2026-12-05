#!/usr/bin/env node
// Records one Lily Leap turn (take a die, hop with a splash, land) from a running production
// server and turns it into docs/assets/lily-leap-turn.gif. Needs ffmpeg on PATH and Playwright's
// Chromium (`pnpm --filter @obg/web exec playwright install chromium`).
//
//   node scripts/record-readme-gif.mjs http://localhost:3219
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = process.argv[2];
if (!base) {
  console.error('usage: node scripts/record-readme-gif.mjs <server-url>');
  process.exit(2);
}
// Playwright is a dev dependency of the web app, not of the repo root.
const require = createRequire(fileURLToPath(new URL('../apps/web/package.json', import.meta.url)));
const { chromium } = require('@playwright/test');

const out = fileURLToPath(new URL('../docs/assets/lily-leap-turn.gif', import.meta.url));
const size = { width: 1280, height: 720 };
// Same seed and screen spots as apps/web/e2e/smoke.spec.ts, measured at 1280×720.
const SEED = 7;
const DIE_SPOTS = { Green: [568, 403], Blue: [609, 403], Yellow: [650, 403], Red: [690, 403], Purple: [731, 403] };
const PAD_A1 = [395, 333];

const dir = mkdtempSync(join(tmpdir(), 'obg-gif-'));
// A real GPU keeps the animation smooth; GIF_SWIFTSHADER=1 records on a machine without one.
const args = process.env.GIF_SWIFTSHADER
  ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  : ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=gl'];
const browser = await chromium.launch({ args });
try {
  const context = await browser.newContext({ viewport: size, recordVideo: { dir, size } });
  const page = await context.newPage();
  const t0 = Date.now(); // the video starts with the page
  await page.goto(`${base}/play/local/lily-leap?seed=${SEED}`);
  // Player 2 is a bot: no hand-off screen hides the splash, and the clip ends on the bot's reply.
  await page.getByLabel('Player 2 type').selectOption('bot');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.locator('canvas').waitFor();
  await page.waitForTimeout(2500); // let the scene settle before the clip starts
  const start = Date.now();

  const pool = await page.getByRole('list', { name: 'Dice pool' }).getByRole('listitem').allTextContents();
  const colour = pool.map((t) => /^(\w+)1$/.exec(t.trim())?.[1]).find(Boolean);
  if (!colour) throw new Error(`no die showing 1 in: ${pool.join(' ')}`);
  await page.waitForTimeout(400);
  await page.mouse.move(...DIE_SPOTS[colour], { steps: 12 });
  await page.mouse.click(...DIE_SPOTS[colour]);
  await page.getByText(`Click a glowing pad to move the ${colour} frog.`).waitFor();
  await page.waitForTimeout(700);
  await page.mouse.move(...PAD_A1, { steps: 16 });
  await page.mouse.click(...PAD_A1);
  await page.waitForTimeout(4000); // die lift, hop, splash, then the bot's turn
  const end = Date.now();

  const video = page.video();
  await context.close();
  const webm = await video.path();
  const from = (start - t0) / 1000;
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-ss', from.toFixed(2), '-t', ((end - start) / 1000).toFixed(2), '-i', webm,
    // The dock, the first pads and the tray (16:9), scaled for the README.
    '-vf', 'crop=720:405:230:190,fps=15,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
    '-loop', '0', out,
  ]);
  const mb = statSync(out).size / 1e6;
  console.log(`wrote ${out} (${mb.toFixed(2)} MB)`);
  if (mb >= 6) throw new Error('GIF is over 6 MB: shorten the clip or lower the size');
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
