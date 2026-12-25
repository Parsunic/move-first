import { expect, test, type Page } from '@playwright/test';
import { book, myTurn, open, playTo, seed, sq, tapMove, uciOf } from './helpers';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, contextOptions: { reducedMotion: 'reduce' } });
const main = book.lines.find((l) => l.id === 'scotch-beginner-main-01')!;
const punish = book.lines.find((l) => l.kind === 'punish' && l.moves[8] === 'Be3' && l.moves[9] === 'Nf6')!;
const headline = (p: Page) => p.locator('.say h2');

const press = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click();

test('a new line is shown first, then asked for from memory', async ({ page }) => {
  await open(page, `/scotch/line/${main.id}`);
  await expect(page.locator('.count')).toHaveText('Learn');
  await press(page, 'Continue');
  await expect(headline(page)).toHaveText('Play e4.');
  await playTo(page, main, 0, main.moves.length);
  await expect(headline(page)).toHaveText('That is the whole line.');
  await expect(page.locator('.say p')).toHaveText(main.lesson);
  await press(page, 'Now you try');
  await expect(page.locator('.count')).toHaveText('From memory');
  await press(page, 'Start');
  await expect(headline(page)).toHaveText('You have White.');
  await playTo(page, main, 0, main.moves.length);
  await press(page, 'Back to lines');
  // Rows look like rows, whichever kind they are.
  expect(new Set(await page.locator('section > a').evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor))).size).toBe(1);
  await expect(page.locator(`a[href="#/scotch/line/${main.id}"] small`)).toHaveText('Practising');
});

test('a new player starts with how the Scotch starts, then goes down the first branch', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('link', { name: 'Practise' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Start learning' }).click();
  await expect(headline(page)).toHaveText('How the Scotch Game starts.');
  for (const go of ['Continue', 'Start']) {
    await press(page, go); await playTo(page, main, 0, 5);
    await expect(headline(page)).toHaveText('That is the whole line.');
    await press(page, go === 'Continue' ? 'Now you try' : 'Next line');
  }
  await expect(headline(page)).toHaveText('Carry on from move 3.');
  await expect(page.locator('.say p')).toContainText('3...exd4');
  await press(page, 'Continue'); await myTurn(page);
  await expect(headline(page)).toHaveText('Play Nxd4.');
});

test('a piece can be dragged with a finger, and lifts above it', async ({ page, browserName }) => {
  await open(page, `/scotch/line/${main.id}`); await press(page, 'Continue');
  const box = async (s: string) => { const b = (await sq(page, s).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const a = await box('e2'), b = await box('e4'), path = Array.from({ length: 8 }, (_, i) => ({ x: a.x, y: a.y + ((b.y - a.y) * (i + 1)) / 8 }));
  // Chromium can be sent real touches. Elsewhere, send the pointer events a finger makes.
  const cdp = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
  const send = (type: 'Start' | 'Move' | 'End', p: { x: number; y: number }) => cdp
    ? cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: type === 'End' ? [] : [p] })
    : page.evaluate(([t, x, y]) => document.querySelector('[data-sq=e2]')!.dispatchEvent(new PointerEvent(t as string, { clientX: x as number, clientY: y as number, bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true })), [{ Start: 'pointerdown', Move: 'pointermove', End: 'pointerup' }[type], p.x, p.y] as const);
  await send('Start', a);
  for (const p of path) await send('Move', p);
  const held = (await page.locator('[data-man=wpe2]').boundingBox())!;
  expect(held.y + held.height / 2).toBeLessThan(b.y - 20);
  expect(await page.evaluate(() => [scrollY, visualViewport!.scale])).toEqual([0, 1]);
  await send('End', b);
  await expect(headline(page)).toHaveText('Play Nf3.');
});

test('a wrong move is explained, shown, and must be put right', async ({ page }) => {
  await seed(page, [main]);
  await open(page, `/scotch/line/${main.id}`);
  await playTo(page, main, 5, 8);
  await myTurn(page);
  await tapMove(page, 'f1c4');
  await expect(headline(page)).toHaveText('Bc4 leaves your knight hanging.');
  await expect(page.locator('.blank.wrong s')).toHaveText('Bc4');
  await expect(page.locator('.arrows path')).toHaveCount(2);
  await page.getByRole('button', { name: 'Show me why' }).click();
  await expect(page.locator('.after')).toHaveText('Bxd4Qxd4Nxd4', { timeout: 5000 });
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('.blank')).toHaveText('your move');
  await tapMove(page, 'c1e3');
  await expect(page.locator('.line')).toContainText('Be3');
});

test('hint selects the piece, show move points at the square', async ({ page }) => {
  await seed(page, [main]); await open(page, `/scotch/line/${main.id}`); await myTurn(page);
  await page.getByRole('button', { name: 'Hint' }).click();
  await expect(sq(page, 'f3')).toHaveClass(/sel/);
  await page.getByRole('button', { name: 'Show move' }).click();
  await expect(sq(page, 'd4')).toHaveClass(/goal/);
  await expect(headline(page)).toHaveText('Play Nxd4.');
});

test('a mistake is taught from the last fork, then asked with its mark, and explained', async ({ page }) => {
  await seed(page, [main]); await open(page, `/scotch/line/${punish.id}`);
  await expect(page.locator('h1')).toHaveText('Punish 5...Nf6');
  await expect(headline(page)).toHaveText('Back to move 5.');
  await expect(page.locator('.say p')).toHaveText('You know what to do against 5...Qf6. This time Black plays 5...Nf6, which is a mistake.');
  await press(page, 'Continue');
  await expect(headline(page)).toHaveText('Punish Nf6 with Nxc6.');
  await playTo(page, punish, 10, punish.moves.length);
  await press(page, 'Now you try'); await press(page, 'Start');
  await expect(headline(page)).toHaveText('Nf6 is a mistake. Punish it.');
  await expect(page.locator('.line .bad')).toHaveText('Nf6' + punish.mark);
  await tapMove(page, 'd4c6');
  await expect(headline(page)).toHaveText('That punishes Nf6.');
  const n = book.punish[punish.id];
  await expect(page.locator('.say p')).toHaveText(`${n.why} ${n.exploit}`);
});

test('a hidden mistake looks exactly like a normal drill until I move', async ({ browser }) => {
  const look = async (random: number) => {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })).newPage();
    await page.addInitScript((r) => { Math.random = () => r; }, random); // below 0.4 picks a mistake, above it a sound line
    await seed(page, book.lines.filter((l) => l.level === 'beginner'));
    // Time every change of position from inside the page.
    await page.evaluate(() => {
      const w = window as unknown as { times: number[] }; w.times = [];
      new MutationObserver((ms) => { if (ms.some((m) => (m.target as Element).closest?.('.line') || (m.target as Element).querySelector?.('.line'))) w.times.push(performance.now()); }).observe(document.body, { subtree: true, childList: true });
    });
    await open(page, '/scotch/practise');
    // Everything that isn't the position itself: tags, classes, attributes and buttons.
    const skeleton = () => page.evaluate(() => {
      const el = document.querySelector('.train')!.cloneNode(true) as HTMLElement;
      el.querySelector('.men')!.innerHTML = '';
      el.querySelectorAll('.line .pair').forEach((x) => { x.className = 'pair'; x.innerHTML = [...x.children].map((c) => c.className).join(); });
      el.querySelectorAll('.say h2,.say p,.sr[aria-live]').forEach((x) => { x.textContent = ''; });
      el.querySelectorAll('.sq').forEach((x) => { x.className = 'sq'; x.removeAttribute('aria-label'); x.removeAttribute('tabindex'); });
      return el.innerHTML;
    });
    const states: { title: string; html: string; count: number }[] = [];
    let line;
    for (let ply = 6; ; ply += 2) {
      await myTurn(page);
      const played = (await page.locator('.line .pair > span:not(.num):not(.blank)').allTextContents());
      states.push({ title: (await page.locator('h1').textContent())!, html: await skeleton(), count: played.length });
      line = book.lines.filter((l) => l.level === 'beginner' && played.every((m, i) => l.moves[i] === m) && (random < 0.4) === (l.kind === 'punish'));
      expect(line.length).toBeGreaterThan(0);
      if (line.length === 1 && (line[0].kind === 'main' ? states.length >= 1 : played.length === line[0].mistakePly! + 1)) break;
      if (states.length > 6) break;
      await tapMove(page, uciOf(line[0])[ply]);
    }
    const words = await page.locator('.train').innerText();
    const times = await page.evaluate(() => (window as unknown as { times: number[] }).times);
    return { states, words, delay: times[1] - times[0], line: line[0] };
  };
  const [bad, good] = await Promise.all([look(0.1), look(0.9)]);
  expect(bad.line.kind).toBe('punish'); expect(good.line.kind).toBe('main');
  expect(bad.states[0].title).toBe('Scotch Game'); expect(good.states[0].title).toBe('Scotch Game');
  expect(bad.states[0].count).toBe(good.states[0].count);
  expect(bad.states[0].html).toBe(good.states[0].html);
  expect(bad.words).not.toMatch(/mistake|punish|\?/i);
  expect(Math.abs(bad.delay - good.delay)).toBeLessThan(150);
});

test('named openings and slow moves are not misses', async ({ page }) => {
  await open(page, `/scotch/line/${main.id}`); await press(page, 'Continue');
  await tapMove(page, 'e2e4'); await myTurn(page);
  await expect(page.locator('.line')).toContainText('e5');
  await tapMove(page, 'f2f4');
  await expect(page.locator('.say p')).toContainText("King's Gambit");
  await expect(page.locator('.blank.wrong')).toHaveCount(0);
  await page.getByRole('button', { name: 'Try again' }).click();
  await tapMove(page, 'g1f3'); await expect(page.locator('.line')).toContainText('Nc6');
  await tapMove(page, 'h2h3');
  await expect(headline(page)).toContainText('playable, but slow'); await expect(page.locator('.blank.wrong')).toHaveCount(0);
});

test('works from the keyboard, with labelled squares', async ({ page }) => {
  await seed(page, [main]); await open(page, `/scotch/line/${main.id}`); await myTurn(page);
  await expect(sq(page, 'e4')).toHaveAttribute('aria-label', 'e4, white pawn');
  await sq(page, 'f3').focus(); await page.keyboard.press('Enter');
  await expect(sq(page, 'd4')).toHaveAttribute('aria-label', /black pawn, can be taken/);
  for (const k of ['ArrowLeft', 'ArrowLeft', 'ArrowUp']) await page.keyboard.press(k);
  await expect(sq(page, 'd4')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.line')).toContainText('Bc5');
  await expect(page.locator('[aria-live]')).toContainText('Black played Bc5.');
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press('ArrowLeft'); await expect(page.locator('.line')).not.toContainText('Bc5');
  await page.keyboard.press('ArrowRight'); await expect(page.locator('.line')).toContainText('Bc5');
  await page.keyboard.press('h'); await expect(sq(page, 'c1')).toHaveClass(/sel/);
});

test('settings change the pieces and the mascot, and are remembered', async ({ page }) => {
  await open(page, '/settings');
  const before = await page.locator('.masc').first().innerHTML();
  expect(before).toContain('>4<');
  await expect(page.getByRole('radiogroup', { name: 'Pieces' }).getByRole('radio')).toHaveText(['Club', 'Slim', 'Fold', 'Pebble', 'Stencil']);
  await expect(page.getByRole('radiogroup', { name: 'Mascot' }).getByRole('radio')).toHaveText(['4eEffie', 'Skye']);
  await page.getByRole('radio', { name: 'Stencil' }).click(); await page.getByRole('radio', { name: 'Skye' }).click();
  await page.reload(); await page.locator('.page').waitFor();
  await expect(page.getByRole('radio', { name: 'Stencil' })).toBeChecked();
  await open(page, `/scotch/line/${main.id}`);
  await expect(page.locator('.train .masc')).toHaveAttribute('data-m', 'skye');
});

test('all three loading screens turn up', async ({ page }) => {
  await page.route('**/scotch-*.js', () => {}); // never answers, so the loading screen stays
  for (const [r, id] of [[0, 'push'], [0.5, 'knight'], [0.9, 'bishop']] as const) {
    await page.addInitScript((v) => { Math.random = () => v; }, r);
    await page.goto('about:blank'); await page.goto('/', { waitUntil: 'commit' });
    await expect(page.locator('.loader')).toHaveAttribute('data-loader', id);
  }
});

test('progress survives a reload', async ({ page }) => {
  await seed(page, book.lines.filter((l) => l.level === 'beginner').slice(0, 2));
  await expect(page.locator('.card')).toContainText('White, 2 of 72 learned');
});
