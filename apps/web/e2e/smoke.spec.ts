import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Screen spots on the default landscape camera at 1280×800 (see playwright.config.ts): the dice
 * tray slots in frog-colour order and the first pad after the bank. They move if the camera,
 * the island layout or the viewport change; re-measure from a screenshot then.
 */
const DIE_SPOTS = { Green: [560, 445], Blue: [605, 445], Yellow: [651, 445], Red: [697, 445], Purple: [742, 445] } as const;
const PAD_A1 = [368, 368] as const;
/** This seed's opening pool has a die showing 1. */
const SEED = 7;

/** Counts distinct colours in a screenshot of `target` (decoded in the page, no image deps). */
async function distinctColours(page: Page, target: Locator): Promise<number> {
  const png = (await target.screenshot()).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    const seen = new Set<number>();
    for (let i = 0; i < px.length; i += 16) seen.add((px[i]! << 16) | (px[i + 1]! << 8) | px[i + 2]!);
    return seen.size;
  }, png);
}

test('home shows the Lily Leap card with Play, Learn and How to play', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('[data-slot="card"]').filter({ hasText: 'Lily Leap' });
  for (const name of ['Play', 'Learn', 'How to play']) {
    await expect(card.getByRole('link', { name, exact: true })).toBeVisible();
  }
});

test('a hot-seat turn: take a die, hop to a glowing pad, pass to the next player', async ({ page }) => {
  // CI runners detect as lite; force high so the post-processing composer runs too.
  await page.addInitScript(() => localStorage.setItem('obg:quality', 'high'));
  await page.goto(`/play/local/lily-leap?seed=${SEED}`);
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('status').filter({ hasText: "Player 1's turn" })).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();

  // The pool chip lists "<Colour><face>" per die; take one showing 1, so it lands on the first pad.
  const pool = (await page.getByRole('list', { name: 'Dice pool' }).getByRole('listitem').allTextContents()).map((t) => t.trim());
  const colour = (Object.keys(DIE_SPOTS) as (keyof typeof DIE_SPOTS)[]).find((c) => pool.includes(`${c}1`));
  if (!colour) throw new Error(`no die showing 1 in ${pool.join(' ')}`);
  const [dieX, dieY] = DIE_SPOTS[colour];

  // Picks land once the scene has rendered; retry the click until the selection hint appears.
  const hint = page.getByText(`Click a glowing pad to move the ${colour} frog.`);
  await expect(async () => {
    await page.mouse.click(dieX, dieY);
    await expect(hint).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });

  await page.mouse.click(PAD_A1[0], PAD_A1[1]);
  await page.getByRole('button', { name: 'Continue' }).click({ timeout: 20_000 });
  await expect(page.getByRole('status').filter({ hasText: "Player 2's turn" })).toBeVisible();
});

test('the tutorial advances to step 2 on Next', async ({ page }) => {
  await page.goto('/learn/lily-leap');
  await expect(page.getByLabel('Step 1 of', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByLabel('Step 2 of', { exact: false })).toBeVisible();
});

test('the rulebook draws its diagrams', async ({ page }) => {
  await page.goto('/games/lily-leap/rules');
  const diagram = page.getByRole('img').first();
  await diagram.scrollIntoViewIfNeeded();
  // A blank diagram is one flat colour; a drawn island has hundreds.
  await expect.poll(() => distinctColours(page, diagram), { timeout: 20_000 }).toBeGreaterThan(50);
});

test('Gem Guild: two bots trade turns on a drawn table; no Learn link without a tutorial', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('[data-slot="card"]').filter({ hasText: 'Gem Guild' });
  await expect(card.getByRole('link', { name: 'Play', exact: true })).toBeVisible();
  await expect(card.getByRole('link', { name: 'Learn', exact: true })).toHaveCount(0);

  await page.goto('/play/local/gem-guild?seed=3');
  await page.getByLabel('Player 1 type').selectOption('bot');
  await page.getByLabel('Player 2 type').selectOption('bot');
  await page.getByRole('button', { name: 'Start' }).click();
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: "Player 1's turn" })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: "Player 2's turn" })).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => distinctColours(page, canvas), { timeout: 20_000 }).toBeGreaterThan(50);
});

test('the Gem Guild rulebook draws its diagrams', async ({ page }) => {
  await page.goto('/games/gem-guild/rules');
  const diagram = page.getByRole('img').first();
  await diagram.scrollIntoViewIfNeeded();
  await expect.poll(() => distinctColours(page, diagram), { timeout: 20_000 }).toBeGreaterThan(50);
});

test('Tessera: two bots lay tiles on a drawn courtyard; the rulebook has no Learn link', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('[data-slot="card"]').filter({ hasText: 'Tessera' });
  await expect(card.getByRole('link', { name: 'Play', exact: true })).toBeVisible();
  await expect(card.getByRole('link', { name: 'Learn', exact: true })).toHaveCount(0);

  await page.goto('/play/local/tessera?seed=3');
  await page.getByLabel('Player 1 type').selectOption('bot');
  await page.getByLabel('Player 2 type').selectOption('bot');
  await page.getByRole('button', { name: 'Start' }).click();
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: "Player 2's turn" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/^[1-9]\d* points?$/).first()).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => distinctColours(page, canvas), { timeout: 20_000 }).toBeGreaterThan(50);

  await page.goto('/games/tessera/rules');
  await expect(page.getByRole('link', { name: 'Learn', exact: true })).toHaveCount(0);
  const diagram = page.getByRole('img').first();
  await diagram.scrollIntoViewIfNeeded();
  await expect.poll(() => distinctColours(page, diagram), { timeout: 20_000 }).toBeGreaterThan(50);
});

test('Tessera: picking a tile shows the aim hint and holds Lay until it is aimed', async ({ page }) => {
  await page.goto('/play/local/tessera?seed=3');
  await page.getByLabel('Player 2 type').selectOption('bot');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Square of four' }).click();
  const lay = page.getByRole('button', { name: 'Lay the tile here' });
  await expect(lay).toBeDisabled();
  await expect(page.getByRole('status').filter({ hasText: 'Move over the floor' })).toBeVisible();
});

/**
 * Cloudwrights opening spots on the default camera at 1280×800 for SEED 3 (Player 2, a bot,
 * places first): camp corner, then its bridge, twice. Re-measure from a screenshot if the
 * camera, the map or the viewport change.
 */
const CLOUDWRIGHTS_OPENING = [
  [541, 293], [578, 272],
  [606, 381], [642, 360],
] as const;

test('Cloudwrights: place the opening, roll, collect and offer the bot a trade', async ({ page }) => {
  await page.goto('/play/local/cloudwrights?seed=3');
  await page.getByLabel('Player 2 type').selectOption('bot');
  await page.getByRole('button', { name: 'Start' }).click();
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Place a camp' })).toBeVisible({ timeout: 20_000 });

  for (const [i, [x, y]] of CLOUDWRIGHTS_OPENING.entries()) {
    const bridgePrompt = page.getByRole('status').filter({ hasText: 'Now its bridge' });
    if (i % 2 === 0) await expect(page.getByRole('status').filter({ hasText: 'Place a camp' })).toBeVisible({ timeout: 20_000 });
    // On a slow GPU the click can land before the new markers are drawn and pickable; retry until it takes.
    await expect(async () => {
      await page.mouse.click(x, y);
      if (i % 2 === 0) await expect(bridgePrompt).toBeVisible({ timeout: 1000 });
      else await expect(bridgePrompt).toBeHidden({ timeout: 1000 });
    }).toPass({ timeout: 20_000 });
  }

  // The bot takes its turn and may offer us a trade; decline until it is our roll.
  const roll = page.getByRole('button', { name: /^Roll/ });
  const decline = page.getByRole('button', { name: 'Decline' });
  await expect(roll.or(decline)).toBeVisible({ timeout: 20_000 });
  while (await decline.isVisible()) {
    await decline.click();
    await expect(roll.or(decline)).toBeVisible({ timeout: 20_000 });
  }
  await roll.click();
  await page.getByRole('button', { name: 'Collect' }).click();

  await page.getByRole('button', { name: 'Trade', exact: true }).click();
  await page.getByRole('button', { name: 'You give: one more Stone' }).click();
  await page.getByRole('button', { name: 'You want: one more Timber' }).click();
  await page.getByRole('button', { name: 'Offer', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: /declined|Traded with/ })).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => distinctColours(page, canvas), { timeout: 20_000 }).toBeGreaterThan(50);

  await page.goto('/games/cloudwrights/rules');
  const diagram = page.getByRole('img').first();
  await diagram.scrollIntoViewIfNeeded();
  await expect.poll(() => distinctColours(page, diagram), { timeout: 20_000 }).toBeGreaterThan(50);
});

test('Iron Meridian: keep tickets, draw two cards, the bot replies; the rulebook draws its diagrams', async ({ page }) => {
  await page.goto('/play/local/iron-meridian?seed=3');
  await page.getByLabel('Player 2 type').selectOption('bot');
  await page.getByRole('button', { name: 'Start' }).click();
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  await page.getByRole('button', { name: 'Keep 4 tickets' }).click();
  // The bot keeps its tickets, then the first real turn is ours.
  const deck = page.getByRole('button', { name: /^Draw blind from the deck/ });
  await deck.click({ timeout: 20_000 });
  await expect(page.getByRole('status').filter({ hasText: 'Take a second card' })).toBeVisible();
  await deck.click();
  await expect(page.getByRole('status').filter({ hasText: "Player 2's turn" })).toBeVisible({ timeout: 20_000 });
  await expect(deck).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('6 cards').first()).toBeVisible();
  await expect.poll(() => distinctColours(page, canvas), { timeout: 20_000 }).toBeGreaterThan(50);

  await page.goto('/games/iron-meridian/rules');
  const diagram = page.getByRole('img').first();
  await diagram.scrollIntoViewIfNeeded();
  await expect.poll(() => distinctColours(page, diagram), { timeout: 20_000 }).toBeGreaterThan(50);
});
