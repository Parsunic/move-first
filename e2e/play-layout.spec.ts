import { Chess } from 'chess.js';
import { expect, test } from '@playwright/test';
import { hash, verdict } from '../src/core/play';
import free from '../tests/free-play.json' with { type: 'json' };
import { myTurn, open, tapMove } from './helpers';

/** The simulated slips with the most to say, late in the game, once with each colour. */
const fens = (moves: string[]) => { const c = new Chess(), f = [c.fen()]; for (const m of moves) { c.move(m); f.push(c.fen()); } return f; };
const uci = (fen: string, san: string) => { const m = new Chess(fen).move(san); return m.from + m.to + (m.promotion ?? ''); };
const longest = [0, 1].map((side) => free.filter((x) => x.moves.length >= 16 && x.moves.length % 2 === side && !/[qrbn]$/.test(x.move.uci))
  .map((x) => ({ x, f: fens(x.moves), slip: verdict(fens(x.moves), x.moves, x.move, x.best, x.before).slip! })).sort((a, b) => b.slip.text.length - a.slip.text.length)[0]);

for (const [width, height] of [[360, 640], [375, 667], [390, 844], [1280, 800]] as const) for (const { x, f, slip } of longest) test(`${width}x${height}: the longest free play message fits, ${slip.headline}`, async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' })).newPage();
  // The opponent and the engine follow the script of that game.
  const moves = x.moves.map((m, i) => uci(f[i], m)), black = x.moves.length % 2 === 1;
  await page.route('**/assets/play-*.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify({ games: 1, names: {}, positions: Object.fromEntries(x.moves.map((m, i) => [hash(f[i]), `${m} 100 100 100`])) })}` }));
  await page.route('**/engine/stockfish.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `
    const path = ${JSON.stringify(Object.fromEntries(moves.map((m, i) => [f[i], [{ uci: m, cp: 0, pv: [m] }]])))}; path[${JSON.stringify(x.fen)}] = ${JSON.stringify([x.best, x.move])}; let fen;
    onmessage = ({ data }) => { if (data === 'uci') postMessage('uciok'); else if (data.startsWith('position')) fen = data.slice(13); else if (data.startsWith('go')) { (path[fen] ?? []).forEach((p, i) => postMessage('info depth 12 seldepth 12 multipv ' + (i + 1) + ' score cp ' + p.cp + ' nodes 1 pv ' + p.pv.join(' '))); postMessage('bestmove a1a1'); } };` }));
  await page.addInitScript((side) => localStorage.setItem('move-first-settings', JSON.stringify({ play: { side, band: 1, length: 15 } })), black ? 'black' : 'white');
  await open(page, '/play'); await page.getByRole('button', { name: 'Start' }).tap();
  const on = page.getByRole('button', { name: 'Play on' }), live = page.locator('.board.live');
  await myTurn(page); const board = await page.locator('.board').boundingBox();
  for (let i = black ? 1 : 0; i < x.moves.length; i += 2) { await expect(live).toBeVisible(); await tapMove(page, moves[i]); await expect(on.or(page.getByTestId('line').getByText(x.moves[i + 1] ?? '', { exact: true }).last())).toBeVisible(); if (await on.count()) await on.tap(); }
  await myTurn(page); await tapMove(page, x.move.uci); await expect(on).toBeVisible(); await expect(page.locator('.say h2')).toHaveText(slip.headline);
  const m = await page.evaluate(() => { const say = document.querySelector('.say')!, d = document.scrollingElement!, bs = [...document.querySelectorAll('.panel .buttons button')].map((b) => b.getBoundingClientRect()), line = document.querySelector('.line')!.getBoundingClientRect(), t = say.getBoundingClientRect();
    return { scrolls: d.scrollHeight > innerHeight || d.scrollWidth > innerWidth, cut: say.scrollHeight > say.clientHeight, off: Math.max(...bs.map((b) => b.bottom)) > innerHeight || Math.max(...bs.map((b) => b.right)) > innerWidth, small: bs.some((b) => b.height < 44), wrapped: [...document.querySelectorAll('.panel .buttons button')].some((b) => b.scrollHeight > b.clientHeight || b.scrollWidth > b.clientWidth), overlap: line.bottom > t.top + 1 || t.bottom > bs[0].top + 1 }; });
  expect(m).toEqual({ scrolls: false, cut: false, off: false, small: false, wrapped: false, overlap: false }); expect(await page.locator('.board').boundingBox()).toEqual(board);
  if (width === 360) await page.screenshot({ path: `${test.info().outputDir}/slip.png` });
  await page.context().close();
});
