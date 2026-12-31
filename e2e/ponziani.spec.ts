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

for (const mode of ['learning', 'from memory'] as const) test(`a new queen is refused and a new knight accepted, ${mode}`, async ({ page }) => {
  const knight = by('advanced-punish-08'), at = knight.moves.indexOf('bxa8=N+'), last = knight.moves.length - 1;
  if (mode === 'learning') { await open(page, `/ponziani/line/${knight.id}`); await press(page, 'Continue'); await playTo(page, knight, 0, at); }
  else { await seed(page, [knight]); await open(page, `/ponziani/line/${knight.id}`); await playTo(page, knight, knight.mistakePly!, at); }
  await myTurn(page); await tapMove(page, uciOf(knight)[at]);
  await expect(page.getByRole('button', { name: /^(queen|knight|rook|bishop)$/ })).toHaveCount(4);
  // A queen there gives no check and lets Black mate on f2, so it is a real blunder and the app says why.
  await page.getByRole('button', { name: 'queen', exact: true }).click();
  await expect(headline(page)).toHaveText('bxa8=Q allows mate.'); await expect(page.locator('.say')).toContainText('11...Qxf2# is mate at once.');
  await press(page, 'Try again'); await myTurn(page); await tapMove(page, uciOf(knight)[at]);
  await page.getByRole('button', { name: 'knight', exact: true }).click();
  await expect(page.locator('.line')).toContainText('bxa8=N+');
  await myTurn(page); await tapMove(page, uciOf(knight)[last]);
  if (mode === 'from memory') await expect(page.locator('.say p')).toHaveText(knight.lesson); else await expect(page.locator('.line')).toContainText('Nxb6');
});

test('the swapped move order 3...Nf6 4.d4 d6 has its own lesson under 3...Nf6', async ({ page }) => {
  const swapped = by('beginner-main-07');
  await open(page, '/ponziani');
  const chapter = page.locator('section', { has: page.getByRole('heading', { name: 'If Black plays 3...Nf6' }) });
  await expect(chapter.locator(`a[href="#/ponziani/line/${swapped.id}"]`)).toHaveCount(1);
  await expect(chapter.locator('.row span')).toHaveText('45% of sample'); await expect(page.getByText('Rare in sample').first()).toBeVisible(); await expect(page.getByText('% of games')).toHaveCount(0);
  await expect(page.locator('.note')).toContainText('in a sample of 25,576 Lichess games'); await expect(page.locator('.note')).toContainText('the first 14 minutes of download of each monthly file');
  for (const [width, height] of [[320, 568], [360, 640], [390, 844]]) { await page.setViewportSize({ width, height }); expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth && [...document.querySelectorAll('.row')].every((r) => r.scrollWidth <= r.clientWidth + 1)), `${width} wide`).toBe(true); }
  await open(page, '/scotch'); await expect(page.getByText('% of games').first()).toBeVisible(); await expect(page.getByText('of sample')).toHaveCount(0); await open(page, '/ponziani');
  await open(page, `/ponziani/line/${swapped.id}`); await press(page, 'Continue');
  await playTo(page, swapped, 0, 8); await myTurn(page);
  await expect(page.locator('.line')).toContainText('d6'); await expect(headline(page)).toHaveText('Play h3.');
  await tapMove(page, 'h2h3'); await expect(page.locator('.blank.wrong')).toHaveCount(0);
});

// Cut in half by the bottom edge of the list, "5...Ng4" loses the tail of its g and reads as "5...Ne4", the label of the lesson below it.
const shown = (page: Page) => page.evaluate(() => { const list = document.querySelector('.page .body')!.getBoundingClientRect(); return [...document.querySelectorAll('.page section>a')].map((a) => { const row = a.getBoundingClientRect(), text = document.createRange(); text.selectNodeContents(a.querySelector('b')!); const t = text.getBoundingClientRect(); return { id: a.getAttribute('href')!.split('/').pop()!, label: a.querySelector('b')!.textContent, inView: row.bottom > list.top && row.top < list.bottom, whole: t.top >= list.top && t.bottom <= list.bottom, rowWhole: row.top >= list.top - 0.5 && row.bottom <= list.bottom + 0.5, showing: Math.round(Math.min(row.bottom, list.bottom) - Math.max(row.top, list.top)), opacity: [...a.children].map((c) => getComputedStyle(c).opacity).join(' ') }; }); });
const settled = async (page: Page) => { await expect.poll(async () => (await shown(page)).filter((r) => r.inView && (r.showing >= 40 ? r.opacity !== '1 1 1' : r.showing <= 38 && r.opacity !== '0 0 0')).map((r) => `${r.id} ${r.showing}px ${r.opacity}`)).toEqual([]); return shown(page); };
test('a lesson cut by the edge of the list hides its label instead of showing half of it', async ({ page }) => {
  const target = by('intermediate-punish-35'), below = by('intermediate-main-02'); expect([target.trigger, below.trigger]).toEqual(['5...Ng4', '5...Ne4']);
  await page.setViewportSize({ width: 390, height: 1000 }); await open(page, '/ponziani'); await page.getByRole('group', { name: 'Level' }).getByText('Intermediate', { exact: true }).click();
  const row = page.locator(`a[href="#/ponziani/line/${target.id}"]`), at = await row.evaluate((a) => ({ top: a.getBoundingClientRect().top, foot: innerHeight - document.querySelector('.page .body')!.getBoundingClientRect().bottom, next: a.nextElementSibling!.getAttribute('href') }));
  expect(at.next).toBe(`#/ponziani/line/${below.id}`);
  for (const showing of [52, 46, 42, 40, 38, 36, 34, 32, 30, 26, 20, 8]) { // the window ends so that this much of the 52px row shows, with no scrolling
    await page.setViewportSize({ width: 390, height: Math.round(at.top + showing + at.foot) });
    const rows = await settled(page), mine = rows.find((r) => r.id === target.id)!;
    expect(mine.showing, `${showing}px`).toBe(showing); expect(mine.label).toBe('5...Ng4');
    expect(mine.opacity, `${showing}px of the row showing`).toBe(showing >= 40 ? '1 1 1' : '0 0 0'); if (showing >= 40) expect(mine.whole).toBe(true);
    expect(rows.filter((r) => r.inView && r.opacity !== '0 0 0' && !r.whole).map((r) => r.id), 'a label that shows is whole').toEqual([]);
  }
  // Scrolling by any amount: every label that shows is whole, at the top edge as well as the bottom.
  await page.setViewportSize({ width: 390, height: 760 });
  for (const y of [0, 7, 19, 33, 52, 114, 131, 407, 100000]) { await page.locator('.page .body').evaluate((b, y) => { b.scrollTop = y; }, y); const rows = await settled(page); expect(rows.filter((r) => r.inView && r.opacity !== '0 0 0' && !r.whole).map((r) => r.id), `scrolled ${y}`).toEqual([]); expect(rows.some((r) => r.opacity === '1 1 1')).toBe(true); }
  const end = await page.evaluate(() => { const b = document.querySelector('.page .body')!, list = b.getBoundingClientRect(), last = [...document.querySelectorAll('.page section>a')].at(-1)!.getBoundingClientRect(), note = document.querySelector('.note')!.getBoundingClientRect(); return { atEnd: Math.abs(b.scrollHeight - b.clientHeight - b.scrollTop) < 1, last: last.top >= list.top && last.bottom <= list.bottom, note: note.bottom <= list.bottom + 0.5 }; });
  expect(end).toEqual({ atEnd: true, last: true, note: true }); expect((await settled(page)).at(-1)!.opacity).toBe('1 1 1'); // the last lesson and the note under it scroll fully into view
});
test('keyboard focus brings each lesson fully into view with its label showing, in every opening', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  for (const [path, fix] of [['/ponziani', true], ['/scotch', false], ['/caro-kann', false]] as const) {
    await open(page, path); expect(await page.locator('.page .body.whole').count()).toBe(fix ? 1 : 0);
    const n = await page.locator('.page section>a').count(); expect(n).toBeGreaterThan(5);
    for (const i of [...Array(n).keys(), 0]) { // down the list, then back to the top
      await page.locator('.page section>a').nth(i).focus();
      await expect.poll(async () => { const r = (await shown(page))[i]; return `${r.rowWhole} ${r.whole} ${r.opacity}`; }, { message: `${path} row ${i}` }).toBe('true true 1 1 1');
      expect(await page.evaluate(() => document.activeElement === document.querySelectorAll('.page section>a')[0] || document.activeElement!.matches('.page section>a'))).toBe(true);
    }
    if (!fix) { for (const y of [0, 19, 33, 131, 100000]) { await page.locator('.page .body').evaluate((b, y) => { b.scrollTop = y; }, y); await page.waitForTimeout(60); expect(await page.locator('.page section>a.cut').count()).toBe(0); expect((await shown(page)).every((r) => r.opacity === '1 1 1')).toBe(true); } }
  }
});
test('taking the b4 bishop is refused when the knight has come back to guard it', async ({ page }) => {
  const blocks = by('beginner-punish-17');
  await seed(page, [blocks]); await open(page, `/ponziani/line/${blocks.id}`);
  await playTo(page, blocks, blocks.mistakePly!, 16); await myTurn(page);
  await tapMove(page, 'a4b4');
  await expect(page.locator('.say')).toContainText('Qxb4'); await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeVisible();
  await press(page, 'Try again'); await myTurn(page); await tapMove(page, 'd5c6');
  await myTurn(page); await tapMove(page, 'b2c3');
  await expect(page.locator('.say p')).toHaveText(blocks.lesson);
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
