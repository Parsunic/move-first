import { expect, test } from '@playwright/test';
import { myTurn, open, tapMove } from './helpers';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
// The opponent always takes the most common move.
test.beforeEach(({ page }) => page.addInitScript(() => { Math.random = () => 0; }));

test('free play: real replies, a clear reason for a slip, and the engine in a position nobody prepared', async ({ page }) => {
  await open(page); await page.getByRole('link', { name: 'Free play' }).tap();
  await page.getByRole('button', { name: '8', exact: true }).tap();
  await page.getByRole('button', { name: 'Start' }).tap();
  const line = page.getByTestId('line'), say = page.locator('.say');
  await expect(say).toContainText('You have White.');
  await myTurn(page); await tapMove(page, 'e2e4'); await myTurn(page);
  await expect(line).toContainText('e4'); await expect(say).toContainText('e4 is a good move.');
  await tapMove(page, 'd1g4'); // straight into d5 and Nf6
  await expect(page.getByRole('button', { name: 'Play on' })).toBeVisible({ timeout: 15_000 });
  await expect(say).toContainText('Nf3 was better');
  await page.getByRole('button', { name: 'Show why' }).tap(); await expect(page.getByRole('button', { name: 'Replay' })).toBeVisible({ timeout: 8000 });
  await page.getByRole('button', { name: 'Take back' }).tap(); await myTurn(page);
  await tapMove(page, 'b1c3'); // off the trained lines from here
  await expect(page.locator('.board.live')).toBeVisible({ timeout: 15_000 });
  await tapMove(page, 'c3d5'); await expect(page.locator('.board.live').or(page.getByRole('button', { name: 'Play on' }))).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.head h1')).toHaveText('Vienna Game');
});

test('free play as Black starts with White’s move, and says so if the engine is missing', async ({ page }) => {
  await page.route('**/engine/stockfish.*', (r) => r.abort());
  await open(page, '/play'); await page.getByRole('button', { name: 'Black', exact: true }).tap(); await page.getByRole('button', { name: 'Start' }).tap();
  await myTurn(page); await expect(page.getByTestId('line')).toContainText('1.e4');
  await tapMove(page, 'a7a6'); // the trained lines know this one
  const on = page.getByRole('button', { name: 'Play on' }); await expect(on.or(page.locator('.board.live'))).toBeVisible(); if (await on.count()) await on.tap();
  await myTurn(page); await tapMove(page, 'h7h6'); // nobody prepared this
  await expect(page.locator('.say')).toContainText('The engine didn’t load.', { timeout: 25_000 });
  await page.unroute('**/engine/stockfish.*'); await page.getByRole('button', { name: 'Try again' }).tap();
  await expect(on.or(page.locator('.board.live'))).toBeVisible({ timeout: 15_000 });
});
