import { Chess } from 'chess.js';
import { expect, test, type Page } from '@playwright/test';
import { keyOf } from '../src/core/graph';
import type { Line } from '../src/core/types';
import { books, fensOf, mine, myTurn, open, playTo, seed, tapMove } from './helpers';

const SIZES = [[375, 667], [390, 844], [1280, 800], [360, 640]] as const;
/** The misses and other answers with the most to show: a long line above and a long explanation below. */
const lines = books.flatMap((b) => b.lines);
const cases = books.flatMap((book) => book.lines.flatMap((line) => mine(line).flatMap((ply) => Object.entries(book.positions[keyOf(fensOf(line)[ply])]?.moves ?? {}).map(([san, m]) => ({ line, ply, san, text: m.headline.length * 1.4 + m.text.length })))));
const longest = lines.reduce((a, b) => (b.moves.length > a.moves.length ? b : a)), end = mine(longest).at(-1)!;
const hardest = [
  cases.filter((c) => c.line === longest && c.ply === end).sort((a, b) => b.text - a.text)[0],
  [...cases].sort((a, b) => b.text - a.text)[0],
  cases.filter((c) => c.line.side === 'black').sort((a, b) => b.text - a.text)[0],
  cases.filter((c) => c.ply >= 16).sort((a, b) => b.text - a.text)[0],
].filter(Boolean);

const measure = (page: Page) => page.evaluate(() => {
  const r = (s: string) => { const b = document.querySelector(s)!.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map((v) => Math.round(v * 10) / 10); };
  const d = document.scrollingElement!, say = document.querySelector('.say')!, buttons = document.querySelector('.panel .buttons')!.getBoundingClientRect(), line = document.querySelector('.line')!.getBoundingClientRect();
  return {
    board: r('.board'), scrolls: d.scrollHeight > innerHeight || d.scrollWidth > innerWidth, cut: say.scrollHeight > say.clientHeight, off: buttons.bottom > innerHeight,
    overlap: line.bottom > say.getBoundingClientRect().top + 1 || say.getBoundingClientRect().bottom > buttons.top + 1,
    small: [...document.querySelectorAll('.train button:not(.sq), .train a')].filter((b) => { const q = b.getBoundingClientRect(); return q.height < 44 || q.width < 44; }).map((b) => b.textContent),
    font: parseFloat(getComputedStyle(say.querySelector('p')!).fontSize), blank: !!document.querySelector('.blank'), shown: document.querySelectorAll('.line .pair:not(.after)').length,
  };
});
const good = (m: Awaited<ReturnType<typeof measure>>, board: number[]) => expect(m).toMatchObject({ board, scrolls: false, cut: false, off: false, overlap: false, small: [] });

for (const [width, height] of SIZES) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height }, hasTouch: true, contextOptions: { reducedMotion: 'reduce' } });
  test('no title pushes the board aside', async ({ page }) => {
    // The shape of the page depends on the title, not the position, so the longest titles are enough.
    for (const line of [...lines].sort((a, b) => b.title.length - a.title.length).slice(0, 4)) {
      await open(page, `/${line.opening}/line/${line.id}`);
      await expect(page.locator('h1')).toContainText(line.title);
      const box = (await page.locator('.train').evaluate((el) => [...el.children].map((c) => { const r = c.getBoundingClientRect(); return [r.left, r.right]; }))).flat();
      expect(Math.min(...box)).toBeGreaterThanOrEqual(0); expect(Math.max(...box)).toBeLessThanOrEqual(width);
    }
  });
  hardest.forEach((c, i) => test(`nothing scrolls or moves, case ${i + 1}: ${c.san} in ${c.line.id}`, async ({ page }) => {
    await seed(page, [c.line as Line]);
    await open(page, `/${c.line.opening}/line/${c.line.id}`);
    await page.locator('.board').waitFor();
    const { board } = await measure(page);
    expect(board[2]).toBe(width < 900 ? width : height - 48 - 60);
    if (width < 900) expect(board[0]).toBe(0);
    const from = c.line.kind === 'punish' ? c.line.mistakePly! : c.line.side === 'white' ? 5 : 2;
    test.skip(c.ply < from, 'This position comes before the drill starts.');
    await playTo(page, c.line as Line, from, c.ply); await myTurn(page);
    good(await measure(page), board);
    const m = new Chess(fensOf(c.line as Line)[c.ply]).move(c.san);
    await tapMove(page, m.from + m.to);
    if (m.promotion) await page.getByRole('button', { name: 'queen' }).click();
    const after = await measure(page);
    good(after, board);
    expect(after.blank).toBe(true); expect(after.shown).toBeGreaterThanOrEqual(Math.min(4, Math.ceil((c.ply + 1) / 2)));
    expect(after.font).toBeGreaterThanOrEqual(13);
    const why = page.getByRole('button', { name: 'Show me why' });
    if (await why.count()) { await why.click(); await page.getByRole('button', { name: 'Play it again' }).waitFor({ timeout: 12000 }); good(await measure(page), board); }
  }));
});
