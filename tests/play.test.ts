import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { BANDS, bookMove, bookMoves, clearly, engineMove, fromBook, hash, merit, newGame, opening, speak, step, verdict, type Band, type Game, type PlayData } from '../src/core/play';
import { Search } from '../src/core/uci';
import { books, caro, ponziani } from './helpers';

const data = JSON.parse(readFileSync('src/data/play.json', 'utf8')) as PlayData;
const walk = (moves: string) => { const c = new Chess(), fens = [c.fen()], sans = moves.split(' ').filter(Boolean); for (const m of sans) { c.move(m); fens.push(c.fen()); } return { fens, moves: sans }; };
const fen = (moves: string) => walk(moves).fens.at(-1)!;
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

describe('the opponent', () => {
  it('knows the first moves at every level, and they are legal', () => {
    for (const band of [0, 1, 2] as Band[]) for (const line of ['', 'e4', 'd4', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4', 'e4 c6', 'e4 c6 d4 d5', 'e4 e5 Nf3 Nc6 Bc4']) {
      const all = bookMoves(data, fen(line), band), legal = new Chess(fen(line)).moves();
      expect(all.length, `${BANDS[band]}: ${line}`).toBeGreaterThan(1);
      for (const m of all) expect(legal).toContain(m.san);
    }
  });
  it('plays moves as often as people do', () => {
    const rng = dice(7), all = bookMoves(data, fen('e4'), 1), total = all.reduce((s, m) => s + m.n, 0), hits = Array.from({ length: 4000 }, () => bookMove(data, fen('e4'), 1, rng));
    for (const m of all.slice(0, 3)) expect(hits.filter((h) => h === m.san).length / 4000).toBeCloseTo(m.n / total, 1);
  });
  it('has nothing to say about a position nobody reaches', () => expect(bookMove(data, fen('a4 h5 a5 h4 Ra4 Rh5'), 1)).toBeUndefined());
  it('slips more often at lower levels once the book ends', () => {
    const pvs = [0, -40, -120].map((cp, i) => ({ uci: 'abc'[i], cp, pv: [] })), best = (b: Band) => { const rng = dice(3); return Array.from({ length: 2000 }, () => engineMove(pvs, b, rng)).filter((u) => u === 'a').length; };
    expect(best(2)).toBeGreaterThan(best(1)); expect(best(1)).toBeGreaterThan(best(0));
  });
  it('names the opening', () => {
    expect(opening(data, walk('e4 e5 Nf3 Nc6 Bc4').fens)).toMatch(/Italian/);
    expect(opening(data, walk('e4 c6 d4 d5').fens)).toMatch(/Caro-Kann/);
    expect(hash(fen('e4 e5 Nf3'))).toBe(hash(fen('Nf3 e5 e4')));
  });
});

describe('the engine reader', () => {
  it('only compares lines from the same depth', () => {
    const s = new Search();
    for (const l of ['info depth 9 seldepth 9 multipv 1 score cp 20 nodes 1 pv e2e4 e7e5', 'info depth 9 seldepth 9 multipv 2 score cp 10 nodes 1 pv d2d4', 'info depth 10 seldepth 9 multipv 1 score cp 90 nodes 1 pv g1f3', 'info depth 9 multipv 1 score cp 5 lowerbound nodes 1 pv a2a3']) s.read(l);
    expect(s.result().map((p) => [p.uci, p.cp])).toEqual([['e2e4', 20], ['d2d4', 10]]);
  });
  it('puts mate above everything', () => { const s = new Search(); s.read('info depth 3 multipv 1 score mate 2 nodes 1 pv d1h5 a7a6 h5f7'); expect(s.result()[0].cp).toBe(9998); });
});

describe('feedback', () => {
  it('stops for a clear slip, not for a small one', () => {
    expect(clearly(30, -40)).toBe(true); expect(clearly(30, 0)).toBe(false);
    expect(clearly(900, 750)).toBe(false); // still winning easily
    expect(clearly(-500, -900)).toBe(true); // a queen is a queen, even in a lost game
  });
  it('uses what the trained lines know, without an engine', () => {
    const { fens, moves } = walk('e4 e5 Nf3 Nc6');
    expect(fromBook(books, 'white', fens, moves, 'd4')).toMatchObject({ good: true, note: expect.stringContaining('Scotch Game move') });
    expect(fromBook(books, 'white', fens, moves, 'Nxe5')?.slip).toMatchObject({ better: 'd4', text: expect.stringContaining('3. d4 was better.') });
    expect(fromBook(books, 'black', fens, moves, 'd4')).toBeUndefined();
  });
  it('credits each opening’s own move where two of them share a position', () => {
    const { fens, moves } = walk('e4 e5 Nf3 Nc6');
    for (const order of [books, [...books].reverse()]) {
      expect(fromBook(order, 'white', fens, moves, 'c3')).toMatchObject({ good: true, note: expect.stringMatching(/^c3 is the Ponziani move\./) });
      expect(fromBook(order, 'white', fens, moves, 'd4')).toMatchObject({ good: true, note: expect.stringMatching(/^d4 is the Scotch Game move\./) });
      expect(fromBook(order, 'white', fens, moves, 'Nxe5')?.good).toBe(false);
    }
    const on = walk('e4 e5 Nf3 Nc6 c3 Nf6');
    expect(fromBook(books, 'white', on.fens, on.moves, 'd4')).toMatchObject({ good: true, note: expect.stringContaining('Ponziani move') });
    expect(fromBook(books, 'white', on.fens, on.moves, 'Nxe5')?.slip?.better).toBe('d4');
    expect(fromBook([caro, ponziani], 'white', fens, moves, 'c3')?.good).toBe(true);
  });
  it('names no opening for a move that several of them share', () => {
    for (const order of [books, [...books].reverse()]) for (const [line, san] of [['', 'e4'], ['e4 e5', 'Nf3']]) {
      const { fens, moves } = walk(line), v = fromBook(order, 'white', fens, moves, san)!;
      expect(v.good).toBe(true); expect(v.note).toMatch(new RegExp(`^${san} is a good move\\. ${san} `)); expect(v.note).not.toMatch(/Scotch|Ponziani/);
    }
    const start = walk(''), reply = walk('e4');
    expect(fromBook([books[0], caro], 'white', start.fens, start.moves, 'e4')!.note).toMatch(/^e4 is the Scotch Game move\./);
    expect(fromBook(books, 'black', reply.fens, reply.moves, 'c6')!.note).toMatch(/^c6 is the Caro-Kann move\./);
  });
  it('explains a slip in a position nobody prepared', () => {
    const { fens, moves } = walk('d4 d5 c4 e6 Nc3 Nf6');
    const v = verdict(fens, moves, { uci: 'd1a4', cp: -20, pv: ['d1a4', 'c8d7', 'a4b3'] }, { uci: 'c4d5', cp: 55, pv: ['c4d5', 'e6d5', 'c1g5'] });
    expect(v.good).toBe(false); expect(v.slip!.text).toContain('4. cxd5 was better.'); expect(v.slip!.line.length).toBeGreaterThan(0);
  });
  it('says when I found the answer to a mistake', () => {
    const { fens, moves } = walk('e4 e5 Nf3 f6'), best = { uci: 'f3e5', cp: 150, pv: ['f3e5', 'f6e5', 'd1h5'] };
    expect(verdict(fens, moves, best, best, 30).note).toMatch(/^f6 was a mistake, and you found the best reply\./);
    expect(verdict(fens, moves, best, best, 140).note).toMatch(/^Nxe5 is a good move\./);
  });
  it('states only true merits', () => {
    expect(merit(fen('e4 e5'), 'Nf3')).toBe('It develops your knight towards the centre.');
    expect(merit(fen('e4 e5 Nf3 Nc6 d4 exd4'), 'Nxd4', { to: 'd4', captured: 'p' })).toBe('It takes back the pawn.');
    expect(merit(fen('e4 e5 Nf3 Nc6 Bc4 Bc5'), 'O-O')).toBe('Your king is safe and the rook comes into play.');
    expect(merit(fen('e4 e5 Nf3 Nc6'), 'Nxe5')).toBe('It takes a pawn.');
    expect(merit(fen('e4 e5 Bc4 Nc6 Qh5 Nf6'), 'Qxf7#')).toBe('It’s checkmate.');
  });
});

describe('a game', () => {
  const setup = { side: 'white', band: 1, length: 8 } as const, fine = { good: true, note: 'ok' };
  const me = (g: Game, uci: string) => step(step(g, { type: 'play', uci }), { type: 'verdict', verdict: fine });
  it('stops after the chosen move, whichever side I have', () => {
    for (const side of ['white', 'black'] as const) {
      let g = newGame({ ...setup, side }); expect(g.phase).toBe(side === 'white' ? 'me' : 'foe');
      const rng = dice(11);
      while (g.phase !== 'done') { const all = new Chess(g.fens.at(-1)!).moves({ verbose: true }).filter((m) => !m.captured && !m.san.includes('+')), m = all[Math.floor(rng() * all.length)]; g = g.phase === 'me' ? me(g, m.lan) : step(g, { type: 'foe', san: m.san }); }
      expect(g.moves.length).toBe(16); expect(speak(g, 10).headline).toBe('It’s about even.');
    }
  });
  it('lets me take a slip back, and still remembers it', () => {
    const slip = { headline: 'h', text: 't', better: 'Nf3', line: [], arrows: [] };
    let g = step(step(newGame(setup), { type: 'play', uci: 'g2g4' }), { type: 'verdict', verdict: { good: false, note: '', slip } });
    expect(g.phase).toBe('slip'); g = step(g, { type: 'back' }); expect(g).toMatchObject({ phase: 'me', moves: [] });
    g = step(step(g, { type: 'play', uci: 'f2f3' }), { type: 'verdict', verdict: { good: false, note: '', slip } });
    g = step(g, { type: 'keep' }); expect(g).toMatchObject({ phase: 'foe', moves: ['f3'], missed: [{ san: 'g4' }] });
  });
  it('ends early on checkmate', () => {
    let g = newGame({ ...setup, side: 'black' });
    g = step(g, { type: 'foe', san: 'f3' }); g = me(g, 'e7e5'); g = step(g, { type: 'foe', san: 'g4' }); g = me(g, 'd8h4');
    expect(g.phase).toBe('done'); expect(speak(g).headline).toBe('Checkmate. You won.');
  });
});
