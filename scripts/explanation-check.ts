/**
 * Picks explanations at random from positions outside the handwritten sample and writes them to a page to review.
 *   npx tsx scripts/explanation-check.ts [count] [seed] [out.html]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import type { Book } from '../src/core/book';
import { Board, numbered } from '../src/core/facts';
import { keyOf } from '../src/core/graph';
import { pieceSvg } from '../src/ui/pieces';

const count = Number(process.argv[2] ?? 30), out = process.argv[4] ?? 'explanation-check.html';
let seed = Number(process.argv[3] ?? 1);
const rng = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const book = JSON.parse(readFileSync('src/data/scotch.json', 'utf8')) as Book;
const sampled = new Set((JSON.parse(readFileSync('data/explanations-sample.json', 'utf8')) as { fen: string }[]).map((s) => keyOf(s.fen)));
const all = Object.entries(book.positions).filter(([k]) => !sampled.has(k)).flatMap(([, p]) => Object.entries(p.moves).map(([san, m]) => ({ p, san, m })));
const picks = Array.from({ length: count }, () => all.splice(Math.floor(rng() * all.length), 1)[0]);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const xy = (s: string) => ['abcdefgh'.indexOf(s[0]), 8 - +s[1]];

const card = ({ p, san, m }: (typeof picks)[number], n: number) => {
  const c = new Chess(p.fen), mv = c.move(san), after = new Board(mv.after), ply = new Board(p.fen).ply;
  let sq = '', men = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const s = 'abcdefgh'[x] + (8 - y), dark = (x + y) % 2; sq += `<rect x="${x * 100}" y="${y * 100}" width="100" height="100" fill="${s === mv.to ? (m.loss > 30 && !m.name ? '#E88B73' : '#F5F38B') : s === mv.from ? (dark ? '#BDCB4E' : '#F5F38B') : dark ? '#76975A' : '#ECECD4'}"/>`; }
  for (const q of after.pieces()) { const [x, y] = xy(q.square); men += `<svg x="${x * 100}" y="${y * 100}" width="100" height="100" viewBox="0 0 100 100">${pieceSvg('club', q.type, q.color)}</svg>`; }
  const arrows = (m.arrows ?? []).map((a) => { const [x1, y1] = xy(a.slice(0, 2)).map((v) => v * 100 + 50), [x2, y2] = xy(a.slice(2, 4)).map((v) => v * 100 + 50), l = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / l, uy = (y2 - y1) / l, q = (d: number, w: number) => `${x1 + ux * d - uy * w},${y1 + uy * d + ux * w}`; return `<path fill="#C2492D" fill-opacity=".85" d="M${q(30, 9)} L${q(l - 54, 9)} L${q(l - 54, 25)} L${q(l - 12, 0)} L${q(l - 54, -25)} L${q(l - 54, -9)} L${q(30, -9)}Z"/>`; }).join('');
  const line = (m.line ?? []).map((u, i) => { const z = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return i === 0 || (ply + 1 + i) % 2 === 0 ? numbered(ply + 1 + i, z.san) : z.san; }).join(' ');
  return `<article><svg class="b" viewBox="0 0 800 800" role="img" aria-label="Position after ${esc(numbered(ply, san))}">${sq}${men}${arrows}</svg><div><p class="n">${n + 1}. You played <b>${esc(numbered(ply, san))}</b>. The line plays ${esc(Object.keys(p.reasons).join(' or '))}.</p><h2>${esc(m.headline)}</h2><p>${esc(m.text)}</p><dl><dt>Refutation</dt><dd>${esc(line) || 'None shown'}</dd><dt>Costs</dt><dd>${m.loss >= 9000 ? 'mate' : (m.loss / 100).toFixed(2) + ' pawns'}</dd><dt>FEN</dt><dd class="fen">${esc(p.fen)}</dd></dl></div></article>`;
};
writeFileSync(out, `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Move First explanation check</title><meta name="claude:search" content="Thirty chess explanations from the Move First opening trainer, to check for quality. Each has a board with arrows, the wrong move, the explanation, the refutation, the cost and the FEN."><style>
*{box-sizing:border-box}body{margin:0;background:#2B2926;color:#F5F4F0;font:16px/1.5 system-ui,sans-serif}main{max-width:900px;margin:auto;padding:32px 20px 64px}h1{font-size:28px;line-height:1.2;margin:0 0 8px}main>p{color:#BAB7AF;max-width:62ch;margin:0 0 28px}
article{display:grid;grid-template-columns:300px minmax(0,1fr);gap:28px;padding:28px 0;border-top:1px solid #45423D}.b{width:100%;display:block;border-radius:4px}.n{margin:0;color:#BAB7AF}.n b{color:#F5F4F0}h2{font-size:21px;line-height:1.25;margin:8px 0 4px}h2+p{margin:0;max-width:52ch}
dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 14px;margin:16px 0 0;font-size:15px}dt{color:#BAB7AF}dd{margin:0}.fen{font:13px/1.6 ui-monospace,monospace;overflow-wrap:anywhere;user-select:all}
@media(max-width:640px){article{grid-template-columns:minmax(0,1fr);gap:16px}}</style></head><body><main><h1>${count} explanations to check</h1><p>Drawn at random from positions outside your sample, with none swapped out. Each board shows the position after the wrong move, with the arrows the app draws. The FEN is the position before it. Tell me the numbers that read badly.</p>${picks.map(card).join('')}</main></body></html>`);
console.log(picks.map(({ p, san, m }, i) => `${i + 1} ${p.fen.split(' ').slice(0, 1)} ${san} ${m.loss} | ${m.headline} ${m.text} {${(m.line ?? []).join(' ')}}`).join('\n'));
