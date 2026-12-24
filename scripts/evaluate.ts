/**
 * Scores every legal move in every position where it is the learner's move.
 * Pass 1: one multi-PV search over all legal moves at depth 18, so the scores are comparable.
 * Pass 2: positions where a move sits within 15 centipawns of a threshold are searched again at depth 22,
 *         over the moves in question together with the best move and the repertoire moves.
 * Results are cached by position in data/cache, so a rerun only does what is missing.
 *
 *   npm run evaluate -- [opening] [workers]
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { Graph, type Node } from '../src/core/graph';
import type { Line } from '../src/core/types';
import { Engine, type PV } from './engine';

export interface CachedEval { fen: string; d18: PV[]; d22?: PV[]; checked?: boolean }
export type EvalCache = Record<string, CachedEval>;

const DEPTH = 18, DEEP = 22, MARGIN = 15;
const opening = process.argv[2] ?? 'scotch';
const workers = Number(process.argv[3] ?? 4);
const file = `data/cache/${opening}.json`;

const lines = (JSON.parse(readFileSync('data/repertoire.json', 'utf8')).lines as Line[]).filter((l) => l.opening === opening);
const graph = new Graph(lines);
const cache: EvalCache = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
mkdirSync('data/cache', { recursive: true });
const save = () => { writeFileSync(file + '.tmp', JSON.stringify(cache)); renameSync(file + '.tmp', file); };

/** Positions reached straight after an opponent mistake, and later ones in the same punish line. */
const punishKeys = new Set(lines.filter((l) => l.kind === 'punish').flatMap((l) => graph.myPositions(l).filter((p) => p.ply > l.mistakePly!).map((p) => p.key)));
const uciOf = (fen: string, san: string) => { const m = new Chess(fen).move(san); return m.from + m.to + (m.promotion ?? ''); };

const recheck = (node: Node, evals: PV[]) => {
  const best = evals[0].cp, rep = node.preferred.map((p) => uciOf(node.fen, p.san));
  const near = (cp: number) => Math.abs(best - cp - 30) <= MARGIN || (punishKeys.has(node.key) && best >= 25 && best < 9000 && Math.abs(cp - best * 0.7) <= MARGIN);
  const risky = evals.some((e) => near(e.cp)) || evals.some((e) => rep.includes(e.uci) && best - e.cp > 100 - MARGIN);
  if (!risky) return null;
  return evals.filter((e, i) => i === 0 || near(e.cp) || best - e.cp <= 60 || rep.includes(e.uci)).map((e) => e.uci);
};

async function pool(nodes: Node[], label: string, job: (e: Engine, n: Node) => Promise<void>) {
  let i = 0, done = 0;
  const t = Date.now();
  await Promise.all(Array.from({ length: workers }, async () => {
    const engine = new Engine();
    while (i < nodes.length) {
      const n = nodes[i++];
      await job(engine, n);
      save();
      console.log(`${label} ${++done}/${nodes.length} ${((Date.now() - t) / 60000).toFixed(1)}m`);
    }
    engine.quit();
  }));
}

const trim = (pvs: PV[]) => pvs.map((p) => ({ ...p, pv: p.pv.slice(0, 12) }));
const all = [...graph.nodes.values()];
await pool(all.filter((n) => !cache[n.key]), 'depth 18', async (e, n) => {
  const count = new Chess(n.fen).moves().length;
  const d18 = trim(await e.search(n.fen, DEPTH, count));
  if (d18.length !== count) throw new Error(`Only ${d18.length} of ${count} moves scored in ${n.fen}`);
  cache[n.key] = { fen: n.fen, d18 };
});
await pool(all.filter((n) => !cache[n.key].checked), 'depth 22', async (e, n) => {
  const c = cache[n.key], moves = recheck(n, c.d18);
  if (moves) c.d22 = trim(await e.search(n.fen, DEEP, moves.length, moves));
  c.checked = true;
});
console.log('done');
process.exit(0);
