import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Book } from '../src/core/book';
import { keyOf } from '../src/core/graph';
import { fensOf, uciOf, type Attempt } from '../src/core/trainer';
import type { Line } from '../src/core/types';

export const book = JSON.parse(readFileSync('src/data/scotch.json', 'utf8')) as Book;
export { fensOf, uciOf };
export const mine = (l: Line) => l.moves.flatMap((_, i) => (i % 2 ? [] : [i]));
const DAY = 86400000;
/** Two clean runs of each line on different days, so mistakes in them are hidden in mixed drills. */
const history = (lines: Line[]): Attempt[] => [3, 2].flatMap((ago) => lines.flatMap((l) => mine(l).map((ply) => ({
  key: keyOf(fensOf(l)[ply]), line: l.id, ply, wanted: l.moves[ply], played: l.moves[ply], result: 'correct' as const, attempt: 1, hint: false, mode: 'drill' as const, ms: 1000, at: Date.now() - ago * DAY, session: `d${ago}`,
}))));

export async function open(page: Page, path = '/') {
  await page.goto('/#' + path);
  await page.locator('.page, .train').first().waitFor();
}
export async function seed(page: Page, lines: Line[]) {
  await open(page);
  await page.evaluate((items) => new Promise<void>((done, fail) => {
    const r = indexedDB.open('move-first');
    r.onerror = () => fail(r.error);
    r.onsuccess = () => { const t = r.result.transaction('attempts', 'readwrite'); for (const a of items) t.objectStore('attempts').add(a); t.oncomplete = () => { r.result.close(); done(); }; };
  }), history(lines));
  await page.reload(); // progress is read once, at the start
  await page.locator('.page, .train').first().waitFor();
}
export const sq = (page: Page, s: string) => page.locator(`[data-sq=${s}]`);
export async function tapMove(page: Page, uci: string) { await sq(page, uci.slice(0, 2)).tap(); await sq(page, uci.slice(2, 4)).tap(); }
/** Waits until it is my turn at this half-move. */
export const myTurn = (page: Page) => page.locator('.board.live').waitFor();
export async function playTo(page: Page, line: Line, from: number, to: number) {
  for (let ply = from + (from % 2); ply < to; ply += 2) {
    await myTurn(page);
    await tapMove(page, uciOf(line)[ply]);
    const go = page.getByRole('button', { name: 'Continue' });
    if (line.mistakePly !== undefined && ply === line.mistakePly + 1) await go.click();
  }
}
