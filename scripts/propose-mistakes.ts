/**
 * Finds common amateur mistakes that no line covers yet. It only writes a proposal: nothing is added to the course.
 * For every trained position where the opponent moves, it scores the replies people really play.
 *
 *   npm run propose -- [workers]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { keyOf } from '../src/core/graph';
import { numbered } from '../src/core/facts';
import type { Line } from '../src/core/types';
import { Engine, type PV } from './engine';

const SHARE = 0.02, GAMES = 150, COST = 80, DEPTH = 20, file = 'data/cache/replies.json';
const lines = JSON.parse(readFileSync('data/repertoire.json', 'utf8')).lines as Line[];
const replies = JSON.parse(readFileSync('data/amateur-replies.json', 'utf8')) as Record<string, { fen: string; opening: string; moves: Record<string, number[]> }>;
const cache: Record<string, { best: PV; moves: Record<string, PV> }> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const covered = new Set<string>(), path = new Map<string, { line: Line; ply: number }>();
for (const l of lines) { const c = new Chess(); l.moves.forEach((san, i) => { const k = keyOf(c.fen()); covered.add(k + san); if (!path.has(k)) path.set(k, { line: l, ply: i }); c.move(san); }); }

const sum = (n: number[]) => n[0] + n[1] + n[2], uci = (fen: string, san: string) => { const m = new Chess(fen).move(san); return m.from + m.to + (m.promotion ?? ''); };
const jobs = Object.entries(replies).map(([k, r]) => { const total = Object.values(r.moves).reduce((s, n) => s + sum(n), 0); return { k, ...r, total, common: Object.entries(r.moves).filter(([san, n]) => sum(n) / total >= SHARE && sum(n) >= GAMES && !covered.has(k + san)).map(([san]) => san) }; }).filter((j) => j.common.length);
let i = 0;
await Promise.all(Array.from({ length: Number(process.argv[2] ?? 4) }, async () => {
  const e = new Engine();
  while (i < jobs.length) {
    const j = jobs[i++], have = cache[j.k], todo = j.common.filter((s) => !have?.moves[s]);
    if (!todo.length) continue;
    const best = have?.best ?? (await e.search(j.fen, DEPTH, 1))[0], list = await e.search(j.fen, DEPTH, todo.length, todo.map((s) => uci(j.fen, s)));
    cache[j.k] = { best, moves: { ...have?.moves, ...Object.fromEntries(todo.map((s) => [s, list.find((p) => p.uci === uci(j.fen, s))!])) } };
    writeFileSync(file, JSON.stringify(cache));
  }
  e.quit();
}));

const out = jobs.flatMap((j) => j.common.map((san) => ({ j, san, n: sum(j.moves[san]), pv: cache[j.k].moves[san], cost: cache[j.k].best.cp - cache[j.k].moves[san].cp })))
  .filter((x) => x.cost >= COST && -x.pv.cp >= 60).sort((a, b) => b.n - a.n)
  .map(({ j, san, n, pv, cost }) => {
    const { line, ply } = path.get(j.k)!, c = new Chess(j.fen), after = pv.pv.slice(0, 6).map((u, i) => numbered(ply + i, c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san));
    return { opening: j.opening, from: line.id, before: line.moves.slice(0, ply), mistake: numbered(ply, san), games: n, share: Math.round((n / j.total) * 100), cost: Math.min(cost, 999), forYou: Math.min(-pv.cp, 999), after: after.slice(1) };
  });
writeFileSync('data/proposed-mistakes.json', JSON.stringify(out, null, 1));
for (const o of out) console.log(`${o.opening.padEnd(9)} ${o.before.slice(-3).join(' ')} | ${o.mistake} | ${o.games} games, ${o.share}% | costs ${o.cost}, you are +${o.forYou} | ${o.after.slice(0, 3).join(' ')}`);
console.log(out.length, 'proposals from', jobs.length, 'positions');
