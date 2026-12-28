import { Chess } from 'chess.js';
import { expect, test } from 'vitest';
import { count, habit, readChesscom, readLichess, type Habits } from '../src/core/player';

const line = (o: object) => JSON.stringify({ variant: 'standard', players: { white: { user: { name: 'Sam_1' } }, black: { user: { name: 'Other' } } }, moves: 'e4 e5 Nf3', ...o });
test('reads Lichess games, and leaves out variants, set positions and games without moves', () => {
  const text = [line({}), line({ variant: 'chess960' }), line({ variant: 'fromPosition', initialFen: 'x' }), line({ moves: '' }), line({ players: { white: {}, black: { user: { name: 'sam_1' } } }, moves: 'd4 d5' }), ''].join('\n');
  expect(readLichess(text, 'SAM_1')).toEqual([{ side: 'white', moves: ['e4', 'e5', 'Nf3'] }, { side: 'black', moves: ['d4', 'd5'] }]);
});

const pgn = (moves: string, tags = '') => `[Event "Live Chess"]\n[White "Sam"]\n[ECOUrl "https://www.chess.com/openings/Kings-Pawn-1.e4"]\n${tags}\n${moves}\n`;
test('reads Chess.com games with clock times, newest first', () => {
  const g = (p: string, o = {}) => ({ rules: 'chess', white: { username: 'Sam' }, black: { username: 'Other' }, pgn: p, ...o });
  const games = [
    g(pgn('1. e4 {[%clk 0:09:58.1]} 1... c5 {[%clk 0:09:57]} 2. Nf3 {[%clk 0:09:50]} 1-0')),
    g(pgn('1. d4 {[%clk 0:03:00]} 1... Nf6 {[%clk 0:02:59.9]} 2. O-O 1/2-1/2')),
    g(pgn('1. e4 0-1', '[SetUp "1"]\n[FEN "8/8/8/8/8/8/8/8 w - - 0 1"]')), g(pgn('1. e4 e5 *'), { rules: 'bughouse' }), g(pgn(' 0-1')),
  ];
  expect(readChesscom({ games }, 'sam')).toEqual([{ side: 'white', moves: ['d4', 'Nf6', 'O-O'] }, { side: 'white', moves: ['e4', 'c5', 'Nf3'] }]);
  expect(readChesscom({}, 'sam')).toEqual([]);
});

test('plays each move as often as the player did, and only where they had the position', () => {
  const h: Habits = new Map(), add = (moves: string) => count(h, { side: 'black', moves: moves.split(' ') });
  add('e4 c5 Nf3 d6'); add('e4 c5 d4 cxd4'); add('e4 c5 Zz9 e5'); add('e4 e5');
  const c = new Chess(); expect(habit(h, c.fen())).toBeUndefined(); // White's move, not theirs
  c.move('e4'); expect(habit(h, c.fen(), () => 0.7)).toBe('c5'); expect(habit(h, c.fen(), () => 0.8)).toBe('e5');
  c.move('c5'); c.move('Nf3'); expect(habit(h, c.fen())).toBe('d6');
  expect(habit(h, new Chess('8/8/4k3/8/8/4K3/8/8 b - - 0 1').fen())).toBeUndefined();
});
