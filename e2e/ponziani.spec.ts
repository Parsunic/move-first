import { expect, test, type Page } from '@playwright/test';
import { book as scotch, caro, mine, myTurn, open, playTo, ponziani, seed, tapMove, uciOf } from './helpers';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, contextOptions: { reducedMotion: 'reduce' } });
const headline = (p: Page) => p.locator('.say h2');
const press = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click();
const by = (id: string) => ponziani.lines.find((l) => l.id === `ponziani-${id}`)!;
const main = by('beginner-main-02'), trap = by('beginner-punish-07'), promotes = by('intermediate-punish-03');

test('has its own card next to the other openings, on every screen size', async ({ page }) => {
  await open(page);
  await expect(page.locator('.card h2')).toHaveText(['Scotch Game', 'Caro-Kann', 'Ponziani']);
  await expect(page.locator('.card').nth(2)).toContainText(`White, 0 of ${ponziani.lines.length} learned`);
  for (const [width, height] of [[360, 640], [375, 667], [390, 844], [844, 390], [768, 1024], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth), `${width}x${height}`).toBe(true);
    // A new size can redraw the cards, so look the card up again if it was replaced.
    await expect(async () => { await page.locator('.card').nth(2).scrollIntoViewIfNeeded({ timeout: 1000 }); await expect(page.locator('.card').nth(2)).toBeInViewport({ timeout: 1000 }); }).toPass({ timeout: 5000 });
  }
});

test('starts, teaches and recalls like the other openings', async ({ page }) => {
  await open(page); await page.locator('.card', { hasText: 'Ponziani' }).click();
  await expect(page.getByRole('group', { name: 'Level' })).toHaveCount(1);
  await page.getByRole('link', { name: 'Start learning' }).click();
  await expect(headline(page)).toHaveText('How the Ponziani starts.');
  for (const go of ['Continue', 'Start']) {
    await press(page, go); await playTo(page, main, 0, 5);
    await expect(headline(page)).toHaveText('That is how it starts.');
    await press(page, go === 'Continue' ? 'Now you try' : 'Next line');
  }
  await expect(headline(page)).toHaveText('Carry on from move 3.');
  await press(page, 'Continue'); await myTurn(page);
  await expect(headline(page)).toHaveText('Play d4.');
});

test('lists its own lines at each level, and none of the Scotch', async ({ page }) => {
  await open(page, '/ponziani');
  for (const level of ['Beginner', 'Intermediate', 'Advanced']) {
    await page.getByRole('group', { name: 'Level' }).getByText(level, { exact: true }).click();
    const want = ponziani.lines.filter((l) => l.level === level.toLowerCase()).map((l) => `#/ponziani/line/${l.id}`).sort();
    await expect.poll(async () => (await page.locator('a[href*="/line/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')!))).sort()).toEqual(want);
  }
});

test('3.d4 is named as the Scotch, and a plain slip never mentions it', async ({ page }) => {
  await open(page, `/ponziani/line/${main.id}`); await press(page, 'Continue');
  await playTo(page, main, 0, 4); await myTurn(page);
  await tapMove(page, 'd2d4');
  await expect(page.locator('.say')).toContainText('Scotch Game'); await expect(page.locator('.blank.wrong')).toHaveCount(0);
  await press(page, 'Try again');
  await tapMove(page, 'h2h3'); await expect(page.locator('.say')).not.toContainText('Scotch');
});

test('a mistake is announced with its mark and explained once punished', async ({ page }) => {
  await seed(page, [trap]); await open(page, `/ponziani/line/${trap.id}`);
  await expect(page.locator('.line .bad')).toHaveText(trap.moves[trap.mistakePly!] + trap.mark);
  await myTurn(page); await tapMove(page, uciOf(trap)[trap.mistakePly! + 1]);
  const n = ponziani.punish[trap.id];
  await expect(page.locator('.say p')).toHaveText(`${n.why} ${n.exploit}`);
});

test('a line that ends in a new queen can be finished on the board', async ({ page }) => {
  await seed(page, [promotes]); await open(page, `/ponziani/line/${promotes.id}`);
  const last = promotes.moves.length - 1;
  await playTo(page, promotes, promotes.mistakePly!, last); await myTurn(page);
  await tapMove(page, uciOf(promotes)[last]);
  await page.getByRole('button', { name: 'queen', exact: true }).click();
  await expect(page.locator('.say p')).toHaveText(promotes.lesson);
});

test('counts its lines without touching the other openings', async ({ page }) => {
  await seed(page, [trap]); // no shorter line is part of this one
  const card = (i: number) => page.locator('.card').nth(i);
  await expect(card(2)).toContainText(`1 of ${ponziani.lines.length} learned`);
  await expect(card(0)).toContainText(`0 of ${scotch.lines.length} learned`); await expect(card(1)).toContainText(`0 of ${caro.lines.length} learned`);
});

test('fading Scotch and Ponziani lines are reviewed together, each under its own name', async ({ page }) => {
  const other = scotch.lines[0];
  await seed(page, [main, other], [60, 50]);
  await page.getByRole('link', { name: 'Review 2 lines' }).click();
  const seen: string[] = [];
  for (const label of ['Next line', 'Finish']) {
    await page.locator('.train').waitFor();
    const title = (await page.locator('h1').textContent())!, line = title === 'Ponziani' ? main : other; seen.push(title);
    const from = (await page.locator('.line').textContent())!.includes('Nc6') ? 5 : 0;
    await playTo(page, line, from, mine(line).at(-1)! + 1);
    await press(page, label);
  }
  expect(seen.sort()).toEqual(['Ponziani', 'Scotch Game']);
  await expect(page.locator('.greet p')).toContainText('Nothing is fading.');
});

test('free play names the Ponziani at 3.c3, not before', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0; }); // the opponent takes the most common move
  await open(page, '/play'); await press(page, '8'); await press(page, 'Start');
  for (const [uci, note] of [['e2e4', 'e4 is a good move.'], ['g1f3', 'Nf3 is a good move.'], ['c2c3', 'c3 is the Ponziani move.']]) {
    await myTurn(page); await tapMove(page, uci); await expect(page.locator('.say')).toContainText(note);
  }
});

test('a dropped connection says so, and Try again recovers', async ({ page }) => {
  let dropped = 0;
  await page.route(/assets\/ponziani-.*\.js/, (r) => (dropped++ ? r.continue() : r.abort('connectionreset')));
  await page.goto(`/#/ponziani/line/${main.id}`);
  await expect(page.getByText('The lines didn’t load.')).toBeVisible();
  await press(page, 'Try again');
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeVisible();
  expect(dropped).toBe(2);
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });
  test('works without a connection after the first visit', async ({ page, context, browserName }) => {
    test.skip(browserName === 'webkit', 'Playwright cannot take WebKit offline with a service worker.');
    await open(page);
    await page.evaluate(() => navigator.serviceWorker.ready.then((r) => new Promise<void>((ok) => { const w = r.active!; if (w.state === 'activated') ok(); else w.addEventListener('statechange', () => w.state === 'activated' && ok()); })));
    await context.setOffline(true);
    await page.reload(); await page.locator('.page').first().waitFor();
    await open(page, `/ponziani/line/${main.id}`); await press(page, 'Continue');
    await playTo(page, main, 0, 7);
    await expect(page.locator('.line')).toContainText('exd4');
  });
});
