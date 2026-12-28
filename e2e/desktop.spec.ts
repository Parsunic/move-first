import { expect, test, type Page } from '@playwright/test';
import { myTurn, open } from './helpers';

test.use({ viewport: { width: 1280, height: 800 }, contextOptions: { reducedMotion: 'reduce' } });
const click = async (page: Page, uci: string) => { for (const s of [uci.slice(0, 2), uci.slice(2)]) await page.locator(`[data-sq=${s}]`).click(); };
const setUp = async (page: Page, site: string, name: string) => { await open(page, '/play'); await page.getByRole('button', { name: 'A person' }).click(); await page.getByRole('button', { name: site, exact: true }).click(); await page.getByLabel('Their username').fill(name); await page.getByRole('button', { name: 'Start' }).click(); };

for (const path of ['/', '/play', '/scotch', '/caro-kann', '/settings', '/progress', '/scotch/learn']) test(`board on the left, panel on the right, nothing off screen: ${path}`, async ({ page }) => {
  for (const [width, height] of [[1280, 800], [1920, 1080], [1024, 600], [900, 1100]]) {
    await page.setViewportSize({ width, height }); await open(page, path);
    const m = await page.evaluate(() => { const r = (s: string) => document.querySelector(s)!.getBoundingClientRect(), a = r('.stage'), p = r('.page, .panel'), b = r('.stage .board'), d = document.scrollingElement!;
      return { square: Math.abs(b.width - b.height) < 1, beside: a.right < p.left, inside: a.left >= 0 && a.top >= 0 && p.right <= innerWidth && Math.max(p.bottom, a.bottom) <= innerHeight, scrolls: d.scrollHeight > innerHeight || d.scrollWidth > innerWidth, big: b.width >= 400, cut: [...document.querySelectorAll('h1')].some((h) => h.scrollWidth > h.clientWidth + 1) }; });
    expect(m, `${width}x${height}`).toEqual({ square: true, beside: true, inside: true, scrolls: false, big: true, cut: false });
  }
});

test('the corner resizes the board, by mouse and keyboard, and the size is kept', async ({ page }) => {
  await open(page, '/play');
  const width = async () => (await page.locator('.stage').boundingBox())!.width, full = await width(), grip = page.getByRole('slider', { name: 'Board size' }), g = (await grip.boundingBox())!;
  await page.mouse.move(g.x + 14, g.y + 14); await page.mouse.down(); await page.mouse.move(g.x - 106, g.y - 106, { steps: 6 }); await page.mouse.up();
  const small = await width(); expect(full - small).toBeGreaterThan(100); expect(full - small).toBeLessThan(140);
  await page.reload(); await page.locator('.page').waitFor(); expect(await width()).toBeCloseTo(small, 0);
  await grip.focus(); for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowRight'); expect(await width()).toBeCloseTo(full, 0);
});

test('plays one person’s own openings from Chess.com, then what others play', async ({ page }) => {
  const asked: string[] = [], game = (moves: string) => ({ rules: 'chess', white: { username: 'Other' }, black: { username: 'Sam_1' }, pgn: `[Event "Live Chess"]\n\n${moves} 1-0\n` });
  await page.route('https://api.chess.com/**', (r) => { const u = r.request().url(); asked.push(u); return r.fulfill({ json: u.endsWith('archives') ? { archives: ['https://api.chess.com/pub/player/sam_1/games/2026/11', 'https://api.chess.com/pub/player/sam_1/games/2026/12'] } : { games: [game('1. e4 {[%clk 0:03:00]} 1... g5 {[%clk 0:03:00]} 2. d4 h6')] } }); });
  await setUp(page, 'Chess.com', 'Sam_1');
  await myTurn(page); await expect(page.locator('.eyebrow')).toHaveText('Against Sam_1');
  await click(page, 'e2e4'); await expect(page.getByTestId('line')).toContainText('g5'); await myTurn(page); await expect(page.locator('.tally')).toHaveText('Good moves: 1 of 10');
  await click(page, 'd2d4'); await expect(page.getByTestId('line')).toContainText('h6');
  await expect(page.locator('.board.live')).toBeVisible({ timeout: 15_000 }); await click(page, 'g1f3'); // past their games
  const four = page.getByTestId('line').locator('.pair').nth(3), on = page.getByRole('button', { name: 'Play on' });
  await expect(four.or(on)).toBeVisible({ timeout: 15_000 }); if (await on.count()) await on.click();
  await expect(four).toBeVisible({ timeout: 15_000 });
  expect(asked).toHaveLength(3);
});

test('says what went wrong with a lookup, and doesn’t blame the spelling when Lichess refuses', async ({ page }) => {
  let user = 404, games = 404, body = '';
  await page.route('https://lichess.org/api/**', (r) => (r.request().url().includes('/games/') ? r.fulfill({ status: games, body }) : r.fulfill({ status: user, json: {} })));
  const start = page.getByRole('button', { name: 'Start' }), alert = page.getByRole('alert');
  await setUp(page, 'Lichess', 'nobody'); await expect(alert).toHaveText('Lichess has no player called nobody. Check the spelling.');
  user = 200; await start.click(); await expect(alert).toContainText('Lichess didn’t share the games.');
  games = 429; await start.click(); await expect(alert).toContainText('Lichess is busy.');
  games = 200; await start.click(); await expect(alert).toHaveText('nobody has no recent games as Black on Lichess.');
  body = JSON.stringify({ variant: 'standard', players: { white: { user: { name: 'x' } }, black: { user: { name: 'Nobody' } } }, moves: 'e4 a6' });
  await start.click(); await myTurn(page); await click(page, 'e2e4'); await expect(page.getByTestId('line')).toContainText('a6');
});
