/**
 * Turns cached engine scores into the data the app ships: src/data/<opening>.json.
 * Fails on an illegal move, a repertoire move that loses more than 100 centipawns
 * (unless crossovers.json marks it "weaker" than another line's move),
 * a punish line that doesn't leave the learner 25 centipawns better, or missing text.
 *
 *   npm run repertoire -- [opening] [--partial]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { Graph, keyOf } from '../src/core/graph';
import { explain, gain, type Scored } from '../src/core/explain';
import { words } from '../src/core/text';
import type { Book, BookMove, BookPosition } from '../src/core/book';
import { OPENINGS } from '../src/core/openings';
import type { Line } from '../src/core/types';
import type { EvalCache } from './evaluate-types';

const opening = process.argv[2] ?? 'scotch', partial = process.argv.includes('--partial');
const dir = `content/${opening}`;
const read = (f: string) => readFileSync(f, 'utf8');
const lines = (JSON.parse(read('data/repertoire.json')).lines as Line[]).filter((l) => l.opening === opening);
const cache: EvalCache = JSON.parse(read(`data/cache/${opening}.json`));
const graph = new Graph(lines); // throws on an illegal move
const errors: string[] = [], warnings: string[] = [];
const uci = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '');
const keyAfter = (moves: string) => { const c = new Chess(); moves.split(' ').filter(Boolean).forEach((m) => c.move(m)); return keyOf(c.fen()); };

/* ---- handwritten text ---- */
// Line ids can leave out the opening: "beginner-main-01" in content/scotch.
const lineFor = (id: string) => graph.lines.get(id) ?? graph.lines.get(`${opening}-${id}`);
const reasons = new Map<string, string>();
let current: Line | undefined;
for (const raw of read(`${dir}/reasons.txt`).split('\n')) {
  const s = raw.trim();
  if (!s || s.startsWith('#')) continue;
  const m = s.match(/^(\d+) (\S+): (.+)$/);
  if (!m) { current = lineFor(s); if (!current) errors.push(`reasons.txt: unknown line ${s}`); continue; }
  if (!current) continue;
  const ply = +m[1];
  if (current.moves[ply] !== m[2]) { errors.push(`reasons.txt: ${current.id} ply ${ply} is ${current.moves[ply]}, not ${m[2]}`); continue; }
  reasons.set(keyOf(graph.fens.get(current.id)![ply]) + '|' + m[2], m[3]);
}
const punish: Book['punish'] = {};
for (const raw of read(`${dir}/punish.txt`).split('\n')) {
  const m = raw.match(/^([\w-]+): (.+?) \| (.+)$/);
  if (!m || raw.startsWith('#')) continue;
  const l = lineFor(m[1]);
  if (l) punish[l.id] = { why: m[2].trim(), exploit: m[3].trim() };
}
for (const l of lines) if (l.kind === 'punish' && !punish[l.id]) errors.push(`punish.txt: no note for ${l.id}`);

/* ---- line names: real ones are checked against data/opening-names.tsv, the rest are our nicknames ---- */
const real = new Map<string, Set<string>>();
for (const row of read('data/opening-names.tsv').trim().split('\n').slice(1)) {
  const [, name, pgn] = row.split('\t'), c = new Chess(); c.loadPgn(pgn);
  real.set(name, (real.get(name) ?? new Set()).add(keyOf(c.fen())));
}
const given = JSON.parse(read(`${dir}/names.json`)) as Record<string, { name: string; book?: string }>;
const named = lines.map((l): Line => {
  const n = given[l.id] ?? given[l.id.replace(/^[a-z]+-/, '')];
  if (!n) { errors.push(`names.json: no name for ${l.id}`); return l; }
  if (n.book && !graph.fens.get(l.id)!.some((f) => real.get(n.book!)?.has(keyOf(f)))) errors.push(`names.json: ${l.id} never reaches the ${n.book}`);
  return { ...l, title: n.name, ...(n.book ? {} : { nick: true as const }) };
});
if (new Set(named.map((l) => l.title)).size < named.length) errors.push('names.json: two lines share a name');

const names = new Map<string, string>();
for (const e of JSON.parse(read(`${dir}/named.json`)) as { after: string; moves: Record<string, string> }[]) for (const [san, name] of Object.entries(e.moves)) names.set(keyAfter(e.after) + '|' + san, name);
const crossovers = (JSON.parse(read(`${dir}/crossovers.json`)) as { after: string; wanted: string; move: string; name: string; headline: string; text: string; weaker?: boolean }[]).map((c) => ({ ...c, key: keyAfter(c.after) }));
interface Sample { fen: string; move: string; headline: string; explanation: string; refutationUci: string[]; arrows: string[] }
// The samples were written for the Scotch and name it, so an opening that shares its first moves can't use them.
const samples = new Map((opening === 'ponziani' ? [] : JSON.parse(read('data/explanations-sample.json')) as Sample[]).map((s) => [keyOf(s.fen) + '|' + s.move, s]));

/* ---- how each position is reached ---- */
const seen = new Map<string, { last?: { san: string; to: string; captured?: 'p' | 'n' | 'b' | 'r' | 'q' | 'k' }; punishing: boolean }>();
for (const line of lines) {
  const c = new Chess();
  line.moves.forEach((san, ply) => {
    const key = keyOf(c.fen()), h = c.history({ verbose: true }).at(-1);
    if (graph.nodes.has(key)) {
      const punishing = line.kind === 'punish' && ply > line.mistakePly!;
      const x = seen.get(key);
      if (!x) seen.set(key, { last: h && { san: h.san, to: h.to, captured: h.captured }, punishing });
      else x.punishing ||= punishing;
    }
    c.move(san);
  });
  if (!Number.isFinite(line.finalEvalCp)) errors.push(`${line.id}: finalEvalCp is missing. Check the line with an engine first.`);
  if (line.kind === 'punish' && !(Number.isFinite(line.mistakeCostCp) && line.mark)) errors.push(`${line.id}: mistakeCostCp or mark is missing. Check the line with an engine first.`);
  const mine = line.finalEvalCp * (line.side === 'white' ? 1 : -1);
  if (line.kind === 'punish' && mine < 25) errors.push(`${line.id}: leaves the learner only ${mine} centipawns better`);
}

/* ---- positions ---- */
const positions: Record<string, BookPosition> = {};
let count = 0, missing = 0;
for (const node of graph.nodes.values()) {
  const e = cache[node.key];
  if (!e) { missing++; continue; }
  const byUci = new Map<string, Scored & { loss: number }>();
  const top18 = e.d18[0].cp;
  for (const p of e.d18) byUci.set(p.uci, { ...p, loss: top18 - p.cp });
  // Deeper scores replace the shallow ones, measured against the best move of the same search.
  const deep = e.d22?.[0].cp;
  for (const p of e.d22 ?? []) byUci.set(p.uci, { ...p, loss: deep! - p.cp });
  const bestCp = deep ?? top18, best = byUci.get((e.d22 ?? e.d18)[0].uci)!;
  const bestGain = gain(node.fen, best.pv);
  const x = seen.get(node.key)!, wanted = node.preferred[0].san, only = node.preferred.length === 1;
  const pos: BookPosition = { fen: node.fen, best: bestCp, reasons: {}, moves: {} };
  for (const m of new Chess(node.fen).moves({ verbose: true })) {
    const s = byUci.get(uci(m)), id = node.key + '|' + m.san;
    if (!s) { errors.push(`no score for ${m.san} in ${node.fen}`); continue; }
    const mine = node.preferred.find((p) => p.san === m.san);
    if (mine) {
      const weaker = crossovers.some((c) => c.weaker && c.key === node.key && c.move === m.san);
      if (s.loss > 100 && !weaker) errors.push(`${mine.lines[0]}: ${m.san} loses ${s.loss} centipawns in ${node.fen}`);
      else if (s.loss > 60) warnings.push(`${mine.lines[0]}: ${m.san} loses ${s.loss} centipawns in ${node.fen}`);
      const why = reasons.get(id);
      if (why) pos.reasons[m.san] = why; else errors.push(`reasons.txt: no reason for ${m.san} (${mine.lines[0]}, ply ${node.ply})`);
      if (only) continue;
    }
    // Score both moves on the same scale before explaining the difference.
    const made = explain({ fen: node.fen, move: { uci: s.uci, cp: bestCp - s.loss, pv: s.pv }, best: { uci: best.uci, cp: bestCp, pv: best.pv }, wanted, last: x.last, punishing: x.punishing, neutral: !only, exact: opening === 'ponziani' });
    const sample = samples.get(id), name = names.get(id);
    const out: BookMove = { loss: Math.round(s.loss), category: name ? 'named' : made.category, headline: sample?.headline ?? made.headline, text: sample?.explanation ?? made.text };
    const line = sample ? sample.refutationUci : made.line, arrows = sample ? sample.arrows : made.arrows;
    if (line.length) out.line = line;
    if (arrows.length) out.arrows = arrows;
    if (name) out.name = name;
    if (bestGain >= 1 && bestCp < 9000 && gain(node.fen, s.pv) >= bestGain) out.sameGain = true;
    if (words(out.text) > 40) errors.push(`${words(out.text)} words: ${out.text}`);
    if (!out.text) errors.push(`no text for ${m.san} in ${node.fen}`);
    pos.moves[m.san] = out;
    count++;
  }
  for (const c of crossovers.filter((c) => c.key === node.key)) ((pos.versus ??= {})[c.wanted] ??= {})[c.move] = { headline: c.headline, text: c.text, name: c.name };
  for (const p of node.preferred) for (const q of node.preferred) if (p !== q && !pos.versus?.[p.san]?.[q.san] && !names.has(node.key + '|' + q.san)) errors.push(`crossovers.json: ${q.san} when ${p.san} is wanted in ${node.fen}`);
  positions[node.key] = pos;
}
if (missing) (partial ? warnings : errors).push(`${missing} of ${graph.nodes.size} positions have no engine scores. Run npm run evaluate.`);
const unchecked = Object.values(cache).filter((c) => !c.checked).length;
if (unchecked) (partial ? warnings : errors).push(`${unchecked} positions still need the depth 22 check.`);

warnings.forEach((w) => console.warn('warning:', w));
if (errors.length) { errors.slice(0, 40).forEach((e) => console.error('error:', e)); console.error(`${errors.length} errors, nothing written.`); process.exit(1); }
mkdirSync('src/data', { recursive: true });
/* How often amateurs pick each branch. The most common one is taught first. */
const fork = new Chess(); lines[0].moves.slice(0, OPENINGS[opening].trunk).forEach((m) => fork.move(m));
const counted = (JSON.parse(readFileSync('data/amateur-replies.json', 'utf8')) as Record<string, { moves: Record<string, number[]> }>)[keyOf(fork.fen())]?.moves ?? {};
const total = Object.values(counted).flat().reduce((s, n) => s + n, 0), branches = new Set(lines.map((l) => l.moves[OPENINGS[opening].trunk]));
const replies = Object.fromEntries(Object.entries(counted).filter(([m]) => branches.has(m)).map(([m, n]) => [m, Math.round((n.reduce((s, x) => s + x, 0) / total) * 1000) / 10]));
if (!total) console.log('note: no amateur counts for this opening yet, so branches keep the order of the lines');
const book: Book = { opening, title: OPENINGS[opening].title, lines: named, positions, punish, replies };
writeFileSync(`src/data/${opening}.json`, JSON.stringify(book));
console.log(`${Object.keys(positions).length} positions, ${count} moves explained.`);
