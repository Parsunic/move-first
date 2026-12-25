/**
 * Counts how often amateurs play each move, for free play and for the teaching order.
 * Input: a folder of files made by scripts/count-games.cc. Output: src/data/play.json.
 *
 *   npm run play-data -- <folder>
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Chess } from 'chess.js';
import { keyOf } from '../src/core/graph';
import { ENOUGH, hash } from '../src/core/play';
import type { Line } from '../src/core/types';

const dir = process.argv[2] ?? 'games', PREFIX = 6, MIN_SHARE = 0.01;
const games = readdirSync(dir).filter((f) => /^\d{4}-\d\d\.txt$/.test(f)).flatMap((f) => { const l = readFileSync(join(dir, f), 'utf8').split('\n'); l.pop(); return l; })
  .map((l) => l.split(' ')).filter((g) => g.length > 11 && +g[0] < 2000 && +g[1] < 2000);
// The file has to stay small enough for a phone, so more games means a higher bar, not a bigger file.
const KEEP = Math.max(ENOUGH, games.length / 12_000);
const band = (r: number) => (r < 1200 ? 0 : r < 1600 ? 1 : 2);

/* One half-move at a time, following only starts that enough games share. */
interface Node { fen: string }
const start = new Chess().fen(), at = new Int32Array(games.length), counts = new Map<string, { fen: string; moves: Map<string, number[]> }>();
let nodes: Node[] = [{ fen: start }];
for (let ply = 0; ply < 30 && nodes.length; ply++) {
  const seen = new Map<string, number[]>();
  games.forEach((g, i) => {
    const san = g[ply + 2];
    if (at[i] < 0 || !san) { at[i] = -1; return; }
    const k = at[i] + ' ' + san; let n = seen.get(k);
    if (!n) seen.set(k, (n = [0, 0, 0]));
    n[band(+g[ply % 2])]++;
  });
  const to = new Map<string, number>(), born: Node[] = [];
  for (const [k, n] of seen) {
    const all = n[0] + n[1] + n[2];
    if (all < PREFIX) continue;
    const [id, san] = k.split(' '), fen = nodes[+id].fen, c = new Chess(fen);
    let made; try { made = c.move(san); } catch { continue; }
    const key = keyOf(fen), pos = counts.get(key) ?? { fen, moves: new Map<string, number[]>() }, old = pos.moves.get(made.san) ?? [0, 0, 0];
    pos.moves.set(made.san, old.map((x, i) => x + n[i])); counts.set(key, pos);
    to.set(k, born.length); born.push({ fen: made.after });
  }
  games.forEach((g, i) => { if (at[i] >= 0) at[i] = to.get(at[i] + ' ' + g[ply + 2]) ?? -1; });
  nodes = born;
  console.log(`half-move ${ply + 1}: ${born.length} positions`);
}

const positions: Record<string, string> = {}, sum = (n: number[]) => n[0] + n[1] + n[2];
for (const [, { fen, moves }] of counts) {
  const all = [...moves].sort((a, b) => sum(b[1]) - sum(a[1])), total = all.reduce((s, [, n]) => s + sum(n), 0);
  if (total < KEEP) continue;
  const row = all.filter(([, n]) => sum(n) >= Math.max(3, total * MIN_SHARE)).map(([san, n]) => [san, ...n].join(' ')).join(',');
  const h = hash(fen);
  if (positions[h]) throw new Error('Two positions share a hash');
  if (row) positions[h] = row;
}

/* Opening names, from the public domain Lichess list. */
const names: Record<string, string> = {};
for (const l of readFileSync('data/all-openings.tsv', 'utf8').trim().split('\n').slice(1)) {
  const [, name, pgn] = l.split('\t'), c = new Chess(); c.loadPgn(pgn);
  if (positions[hash(c.fen())] || c.history().length <= 6) names[hash(c.fen())] = name;
}
writeFileSync('src/data/play.json', JSON.stringify({ games: games.length, positions, names }));

/* The moves amateurs play against us in every trained line, for the teaching order and for finding new mistakes. */
const lines = JSON.parse(readFileSync('data/repertoire.json', 'utf8')).lines as Line[], replies: Record<string, { fen: string; opening: string; moves: Record<string, number[]> }> = {};
for (const l of lines) {
  const c = new Chess();
  l.moves.forEach((san, i) => {
    const pos = counts.get(keyOf(c.fen()));
    if ((i % 2 === 0) !== (l.side === 'white') && pos) replies[keyOf(c.fen())] ??= { fen: c.fen(), opening: l.opening, moves: Object.fromEntries([...pos.moves].sort((a, b) => sum(b[1]) - sum(a[1]))) };
    c.move(san);
  });
}
writeFileSync('data/amateur-replies.json', JSON.stringify(replies, null, 1));
console.log(`${games.length} games, ${Object.keys(positions).length} positions, ${Object.keys(names).length} names, ${Object.keys(replies).length} trained positions with replies`);
