/**
 * Free play: the opponent picks moves the way amateurs do, and I hear about it when something was clearly better.
 * Everything here is pure. The engine and the clock live in the interface.
 */
import { Chess } from 'chess.js';
import type { Book } from './book';
import { explain, type Scored } from './explain';
import { Board, exchange, guards, hanging, isHome, NAME, numbered, other, takers, VALUE } from './facts';
import { keyOf } from './graph';
import { narrate } from './narrate';
import type { Words } from './trainer';
import type { PV } from './uci';
import type { Side } from './types';

/** 0 under 1200, 1 from 1200 to 1600, 2 from 1600 to 2000. Lichess ratings. */
export type Band = 0 | 1 | 2;
export const BANDS = ['Under 1200', '1200 to 1600', '1600 to 2000'];
export const LENGTHS = [8, 10, 12, 15];
/** position hash -> "Nf3 520 610 700,Bc4 210 180 90": how often each rating band plays each move */
export interface PlayData { games: number; positions: Record<string, string>; names: Record<string, string> }

/** A short hash of a position, to keep the data small. A clash would only give an illegal move, which is skipped. */
export function hash(fen: string): string {
  const s = keyOf(fen); let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Below this many games at a position the counts say more about luck than about habits. */
export const ENOUGH = 20;
export function bookMoves(data: PlayData, fen: string, band: Band): { san: string; n: number }[] {
  const row = data.positions[hash(fen)];
  if (!row) return [];
  const all = row.split(',').map((x) => x.split(' ')), total = (xs: { n: number }[]) => xs.reduce((s, x) => s + x.n, 0);
  const own = all.map(([san, ...n]) => ({ san, n: +n[band] })), every = all.map(([san, ...n]) => ({ san, n: n.reduce((s, x) => s + +x, 0) }));
  const pick = total(own) >= ENOUGH ? own : total(every) >= ENOUGH ? every : [], legal = new Set(new Chess(fen).moves());
  return pick.every((m) => legal.has(m.san)) ? pick.filter((m) => m.n > 0) : [];
}
const draw = <T>(xs: { x: T; w: number }[], rng: () => number): T | undefined => {
  let r = rng() * xs.reduce((s, x) => s + x.w, 0);
  for (const { x, w } of xs) { r -= w; if (r < 0) return x; }
  return xs.at(-1)?.x;
};
export const bookMove = (data: PlayData, fen: string, band: Band, rng = Math.random) => draw(bookMoves(data, fen, band).map((m) => ({ x: m.san, w: m.n })), rng);

/** How loosely each level chooses, in centipawns. A move this much worse is played about a third as often. */
const LOOSE = [110, 65, 35];
/** Out of book: usually one of the better moves, and sometimes not, more often at lower levels. */
export function engineMove(pvs: PV[], band: Band, rng = Math.random): string | undefined {
  const top = pvs[0]?.cp ?? 0;
  return draw(pvs.map((p) => ({ x: p.uci, w: Math.exp(-(top - p.cp) / LOOSE[band]) })), rng);
}

/** Chance of winning in percent, from Lichess's formula. 100 centipawns matter less when the game is already decided. */
export const winChance = (cp: number) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1000, Math.min(1000, cp)))) - 1);
/** A drop of this much is "clearly better": about 60 centipawns in an even position. */
export const CLEAR = 5.5;
/** Not worth stopping for, but worth a word: about 30 centipawns. */
const SLIGHT = 2.8;
/** Losing two pawns' worth counts even when the game is already lost, but not while I'm still winning easily. */
export const clearly = (best: number, cp: number) => winChance(best) - winChance(cp) >= CLEAR || (best - cp >= 200 && cp < 700);

export interface Slip extends Words { better: string; line: string[]; arrows: string[] }
export interface Verdict { good: boolean; note: string; slip?: Slip }

const last = (fens: string[], moves: string[]) => {
  if (!moves.length) return undefined;
  const m = new Chess(fens.at(-2)!).move(moves.at(-1)!);
  return { san: m.san, to: m.to, captured: m.captured };
};
const sanOf = (fen: string, uci: string) => new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;

/** What a sound move does, or nothing when there is no plain fact to state. */
export function merit(fen: string, san: string, before?: { to: string; captured?: string }): string {
  const c = new Chess(fen), m = c.move(san), p = new Board(fen), a = new Board(m.after), me = m.color, foe = other(me), Foe = foe === 'w' ? 'White' : 'Black';
  const noun = NAME[m.piece];
  if (c.isCheckmate()) return 'It’s checkmate.';
  if (m.san.startsWith('O-O')) return 'Your king is safe and the rook comes into play.';
  if (m.captured) {
    const won = exchange(p, m.to, me);
    if (before?.captured && before.to === m.to) return `It takes back the ${NAME[m.captured]}.`;
    if (won > 0 && takers(p, m.to, me).includes(m.from) && won - exchange(a, m.to, foe) >= 0 && VALUE[m.captured] - exchange(a, m.to, foe) > 0) return `It wins ${m.captured === 'p' ? 'a pawn' : `a ${NAME[m.captured]}`}.`;
    return m.captured === 'p' ? 'It takes a pawn.' : `It trades ${noun === NAME[m.captured] ? `${noun}s` : `a ${noun} for a ${NAME[m.captured]}`}.`;
  }
  const mine = hanging(p, me).filter((x) => x.type !== 'p'), after = hanging(a, me);
  const saved = mine.find((x) => (x.square === m.from ? !after.some((y) => y.square === m.to) : !after.some((y) => y.square === x.square)));
  if (saved) return saved.square === m.from ? `It moves your ${NAME[saved.type]} out of danger.` : `It protects your ${NAME[saved.type]} on ${saved.square}.`;
  if (after.some((x) => x.square === m.to)) return '';
  const hit = hanging(a, foe).find((x) => x.type !== 'p' && guards(a, x.square, me).includes(m.to));
  const dev = (m.piece === 'n' || m.piece === 'b') && isHome(m.from, m.piece, me);
  if (hit) return `It ${dev ? `develops your ${noun} and attacks` : 'attacks'} ${Foe}’s ${NAME[hit.type]} on ${hit.square}.`;
  if (dev) return ['d4', 'e4', 'd5', 'e5'].some((s) => a.attackers(s, me).includes(m.to)) ? `It develops your ${noun} towards the centre.` : `It develops your ${noun}.`;
  if (m.piece === 'p' && 'de'.includes(m.to[0]) && '45'.includes(m.to[1])) return 'It claims space in the centre.';
  if (m.piece === 'p' && 'cf'.includes(m.to[0]) && '45'.includes(m.to[1])) return 'It fights for the centre.';
  if (m.piece === 'p' && 'de'.includes(m.to[0])) return 'It opens a path for a bishop.';
  if (m.san.includes('+')) return 'It gives check.';
  return '';
}

/** What the trained lines already know about a move. Needs no engine, so it is instant. */
export function fromBook(books: Book[], side: Side, fens: string[], moves: string[], san: string): Verdict | undefined {
  const fen = fens.at(-1)!, known = books.filter((b) => b.lines[0].side === side && b.positions[keyOf(fen)]);
  // Openings can share their first moves. 3. c3 is the Ponziani's even though the Scotch knows the position, and 1. e4 is nobody's yet.
  const own = known.filter((b) => b.positions[keyOf(fen)].reasons[san]), book = own[0] ?? known[0];
  if (!book) return undefined;
  const pos = book.positions[keyOf(fen)], ply = moves.length;
  if (pos.reasons[san]) return { good: true, note: `${san} is ${own.length > 1 ? 'a good move' : `the ${book.title} move`}. ${pos.reasons[san]}` };
  const m = pos.moves[san];
  if (!m) return undefined;
  const better = Object.keys(pos.reasons)[0];
  if (m.name || !clearly(pos.best, pos.best - m.loss)) return { good: true, note: mild(san, better, m.name ? 0 : winChance(pos.best) - winChance(pos.best - m.loss)) + tail(merit(fen, san, last(fens, moves))) };
  return { good: false, note: '', slip: { headline: m.headline, text: withBetter(m.text, ply, better), better, line: m.line ?? [], arrows: m.arrows ?? [] } };
}
/** The reason, cut back to whole sentences that leave room for the better move. It all has to fit on the smallest phone. */
const ROOM = 200;
const withBetter = (text: string, ply: number, better: string) => {
  // A full stop after a move number, as in "3. Nc3", doesn't end a sentence.
  const all: string[] = []; let one: string[] = [];
  for (const w of text.split(' ')) { one.push(w); if (/[.!?]$/.test(w) && !/^\d+\.$/.test(w)) { all.push(one.join(' ')); one = []; } }
  if (one.length) all.push(one.join(' '));
  while (all.length > 1 && all.join(' ').length > ROOM) all.pop();
  return `${all.join(' ')} ${numbered(ply, better)} was better.`;
};
const mild = (san: string, better: string, drop: number) => (drop >= SLIGHT ? `${san} is playable, but ${better} was a bit better.` : `${san} is fine.`);
const tail = (s: string) => (s ? ` ${s}` : '');

/** Judges a move from engine scores. `before` is my score after my previous move, to notice when the opponent slipped. */
export function verdict(fens: string[], moves: string[], move: Scored, best: Scored, before?: number): Verdict {
  const fen = fens.at(-1)!, ply = moves.length, san = sanOf(fen, move.uci), prev = last(fens, moves);
  const slipped = before !== undefined && prev !== undefined && clearly(best.cp, before);
  if (move.uci === best.uci || !clearly(best.cp, move.cp)) {
    // Only claim a mistake was punished when my move really is the point of it.
    const found = slipped && prev && move.uci === best.uci && best.cp >= 60 ? `${prev.san} was a mistake, and you found the best reply.` : move.uci === best.uci ? `${san} is a good move.` : mild(san, sanOf(fen, best.uci), winChance(best.cp) - winChance(move.cp));
    return { good: true, note: found + tail(merit(fen, san, prev)) };
  }
  const better = sanOf(fen, best.uci), x = explain({ fen, move, best, wanted: better, last: prev, punishing: slipped, neutral: true });
  return { good: false, note: '', slip: { headline: x.headline, text: withBetter(x.text, ply, better), better, line: x.line, arrows: x.arrows } };
}

/* ---- the game ---- */
export interface Setup { side: Side; band: Band; length: number }
export interface Missed { ply: number; san: string; better: string }
export type Phase = 'me' | 'checking' | 'slip' | 'foe' | 'done';
export interface Game {
  setup: Setup; fens: string[]; moves: string[]; phase: Phase;
  /** my move, on the board but not yet judged */
  tried?: { san: string; uci: string; fen: string };
  slip?: Slip; note: string; missed: Missed[]; tries: number;
}
export type Step =
  | { type: 'play'; uci: string }
  | { type: 'verdict'; verdict: Verdict }
  | { type: 'back' } | { type: 'keep' }
  | { type: 'foe'; san: string };

const turn = (g: Game): Phase => (g.moves.length >= g.setup.length * 2 || new Chess(g.fens.at(-1)!).isGameOver() ? 'done' : (g.moves.length % 2 === 0) === (g.setup.side === 'white') ? 'me' : 'foe');
export const newGame = (setup: Setup): Game => { const g: Game = { setup, fens: [new Chess().fen()], moves: [], phase: 'me', note: '', missed: [], tries: 0 }; return { ...g, phase: turn(g) }; };
const push = (g: Game, san: string, fen: string): Game => { const n = { ...g, moves: [...g.moves, san], fens: [...g.fens, fen], tried: undefined, slip: undefined, tries: 0 }; return { ...n, phase: turn(n) }; };

export function step(g: Game, s: Step): Game {
  switch (s.type) {
    case 'play': {
      if (g.phase !== 'me') return g;
      try { const m = new Chess(g.fens.at(-1)!).move({ from: s.uci.slice(0, 2), to: s.uci.slice(2, 4), promotion: s.uci[4] ?? 'q' }); return { ...g, phase: 'checking', tried: { san: m.san, uci: m.lan, fen: m.after } }; } catch { return g; }
    }
    case 'verdict': {
      if (g.phase !== 'checking') return g;
      const { slip, note } = s.verdict, t = g.tried!;
      if (!slip) return push({ ...g, note }, t.san, t.fen);
      // Only the first answer counts, so taking a move back doesn't hide the slip.
      return { ...g, phase: 'slip', slip, missed: g.tries ? g.missed : [...g.missed, { ply: g.moves.length, san: t.san, better: slip.better }], tries: g.tries + 1 };
    }
    case 'back': return g.phase === 'slip' ? { ...g, phase: 'me', tried: undefined, slip: undefined } : g;
    case 'keep': return g.phase === 'slip' ? push({ ...g, note: '' }, g.tried!.san, g.tried!.fen) : g;
    case 'foe': {
      if (g.phase !== 'foe') return g;
      try { const m = new Chess(g.fens.at(-1)!).move(s.san); return push(g, m.san, m.after); } catch { return g; }
    }
  }
}
/** The most specific opening name reached so far. */
export function opening(data: PlayData, fens: string[]): string | undefined {
  for (let i = fens.length - 1; i > 0; i--) { const n = data.names[hash(fens[i])]; if (n) return n; }
}

const standing = (cp: number) => (cp >= 9000 ? 'You have a forced mate.' : cp <= -9000 ? 'You are getting mated.' : cp >= 300 ? 'You are winning.' : cp >= 120 ? 'You are clearly better.' : cp >= 40 ? 'You are a little better.' : cp > -40 ? 'It’s about even.' : cp > -120 ? 'You are a little worse.' : cp > -300 ? 'You are clearly worse.' : 'You are losing.');
export function speak(g: Game, score?: number, name?: string): Words {
  const Me = g.setup.side === 'white' ? 'White' : 'Black', Foe = Me === 'White' ? 'Black' : 'White';
  if (g.phase === 'slip') return g.slip!;
  if (g.phase === 'done') {
    const c = new Chess(g.fens.at(-1)!), won = c.turn() !== g.setup.side[0];
    const mine = g.moves.filter((_, i) => (i % 2 === 0) === (g.setup.side === 'white')).length, n = g.missed.length;
    const headline = c.isCheckmate() ? (won ? 'Checkmate. You won.' : 'Checkmate. You lost.') : c.isGameOver() ? 'It’s a draw.' : score === undefined ? 'That’s the opening.' : standing(score);
    const was = name ? `This was the ${name}. ` : '';
    if (!n) return { headline, text: `${was}You played ${mine} moves, and nothing was clearly better than any of them.` };
    const m = g.missed[0];
    return { headline, text: `${was}${n === 1 ? 'One move' : `${n} moves`} out of ${mine} could have been clearly better. ${n === 1 ? 'It was' : 'The first was'} ${numbered(m.ply, m.san)}, where ${m.better} was the move.` };
  }
  if (!g.moves.length && g.phase === 'me') return { headline: `You have ${Me}.`, text: 'Play any opening you like.' };
  if (g.phase === 'checking') return { headline: `You played ${g.tried!.san}.`, text: 'Checking the move.' };
  if (g.phase === 'foe') return { headline: `${Foe} to move.`, text: g.note };
  return { headline: narrate(g.fens.at(-2)!, g.moves.at(-1)!), text: g.note };
}
