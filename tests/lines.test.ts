import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { Graph, keyOf } from '../src/core/graph';
import { judge } from '../src/core/judge';
import { begin, fenAt, fensOf, punishPly, reducer, say, uciOf, type State } from '../src/core/trainer';
import type { Line } from '../src/core/types';
import { allLines, book, find } from './helpers';

const step = reducer(book);
/** Plays a whole line through the same state machine the app uses. */
function playThrough(line: Line, stage?: 'announced' | 'hidden', start = 0) {
  let s: State = begin({ line, mode: 'drill', stage, start, title: '', session: 't' });
  const seen: State[] = [s];
  for (let i = 0; s.phase !== 'done' && i < 200; i++) {
    s = step(s, s.phase === 'opponent' ? { type: 'reply' } : s.phase === 'you' ? { type: 'play', uci: uciOf(line)[s.ply], ms: 1, at: 1 } : { type: 'next' });
    seen.push(s);
  }
  return { s, seen };
}

describe('every line in repertoire.json', () => {
  it('has all 84 lines, legal from move 1', () => {
    expect(allLines).toHaveLength(84);
    for (const l of allLines) expect(fensOf(l)).toHaveLength(l.moves.length + 1);
    expect(() => new Graph(allLines)).not.toThrow();
  });
  it.each(book.lines.map((l) => [l.id, l] as const))('%s plays from start to finish', (_, line) => {
    const { s, seen } = playThrough(line, line.kind === 'punish' ? 'hidden' : undefined);
    expect(s.phase).toBe('done');
    expect(s.attempts.every((a) => a.result === 'correct')).toBe(true);
    expect(s.attempts).toHaveLength(Math.ceil(line.moves.length / 2));
    for (const x of seen) { const w = say(book, x); expect(w.headline).toBeTruthy(); if (x.phase === 'solved') expect(w.text.split(/\s+/).length).toBeLessThanOrEqual(40); }
    expect(seen.some((x) => x.phase === 'solved')).toBe(line.kind === 'punish');
  });
  it('caro-kann lines play through from Black’s side', () => {
    for (const line of allLines.filter((l) => l.opening === 'caro-kann')) expect(playThrough(line).s.phase).toBe('done');
  });
});

describe('judging', () => {
  const at = (l: Line, ply: number, san: string) => judge(book, l, ply, fensOf(l)[ply], san);
  const classical = find((l) => l.kind === 'main' && l.moves[8] === 'Be3');
  it.each([[2, 'f4', "King's Gambit"], [2, 'Bc4', "Bishop's Opening"], [4, 'Bc4', 'Italian Game'], [4, 'Bb5', 'Ruy Lopez'], [6, 'Bc4', 'Scotch Gambit'], [6, 'c3', 'Göring Gambit'], [8, 'Nxc6', 'Intermezzo Variation']])('ply %i %s is named, not a miss', (ply, san, name) => {
    const j = at(classical, ply, san);
    expect(j.verdict).toBe('named'); expect(j.move!.name).toBe(name);
  });
  it('5.Nxc6 against 4...Nf6 belongs to another line, and so does 5.Nc3', () => {
    const four = find((l) => l.moves[7] === 'Nf6' && l.moves[8] === 'Nc3'), mieses = find((l) => l.moves[7] === 'Nf6' && l.moves[8] === 'Nxc6');
    expect(at(four, 8, 'Nxc6').verdict).toBe('named'); expect(at(mieses, 8, 'Nc3').verdict).toBe('named');
  });
  it('3.h3 is slow but not a miss', () => {
    const j = at(classical, 4, 'h3');
    expect(j.verdict).toBe('sound'); expect(j.move!.headline).toMatch(/slow/);
  });
  it('accepts every repertoire move', () => {
    for (const l of book.lines) l.moves.forEach((san, ply) => { if (ply % 2 === 0) expect(at(l, ply, san).verdict).toBe('correct'); });
    expect(find((l) => l.moves[5] === 'Bd6').moves[6]).toBe('d5');
    const e4 = find((l) => l.moves[19] === 'd4' && l.moves[20] === 'Ne4');
    expect(at(e4, 20, 'Ne4').verdict).toBe('correct');
  });
  it('after 5.Be3 Nf6, both 6.Nxc6 and 7.Bxc5 are required and explained', () => {
    const l = find((x) => x.kind === 'punish' && x.moves[8] === 'Be3' && x.moves[9] === 'Nf6');
    expect(l.moves[10]).toBe('Nxc6'); expect(l.moves[12]).toBe('Bxc5');
    for (const ply of [10, 12]) expect(book.positions[keyOf(fensOf(l)[ply])].reasons[l.moves[ply]]).toBeTruthy();
    expect(at(l, 12, 'Nd2').verdict).toBe('miss');
  });
  it('the 4...Nge7 5.Nc3 g6 trap ends in 10.Bh6 mate', () => {
    const l = find((x) => x.moves[7] === 'Nge7' && x.moves[9] === 'g6');
    expect(l.moves.at(-1)).toBe('Bh6#'); expect(new Chess(fensOf(l).at(-1)!).isCheckmate()).toBe(true);
    expect(playThrough(l, 'hidden').s.phase).toBe('done');
  });
  it('keeps going from the repertoire move after another winning move', () => {
    for (const l of book.lines.filter((x) => x.kind === 'punish')) {
      const ply = punishPly(l), pos = book.positions[keyOf(fensOf(l)[ply])];
      const alt = Object.keys(pos.moves).find((san) => at(l, ply, san).verdict === 'accepted');
      if (!alt) continue;
      const m = new Chess(pos.fen).move(alt);
      let s = begin({ line: l, mode: 'drill', stage: 'hidden', start: ply, title: '', session: 't' });
      s = step(s, { type: 'play', uci: m.from + m.to, ms: 1, at: 1 });
      expect(s.phase).toBe('feedback'); expect(say(book, s).text).toContain(l.moves[ply]);
      s = step(s, { type: 'next' });
      expect(s.phase).toBe('solved'); expect(fenAt(s)).toBe(fensOf(l)[ply + 1]);
      return;
    }
    throw new Error('No accepted alternative found anywhere');
  });
  it('a miss must be put right before the line goes on', () => {
    let s = begin({ line: classical, mode: 'drill', start: 8, title: '', session: 't' });
    s = step(s, { type: 'play', uci: 'f1c4', ms: 5, at: 1 });
    expect([s.phase, s.tried!.verdict]).toEqual(['feedback', 'miss']);
    s = step(s, { type: 'next' }); expect(s.phase).toBe('feedback');
    s = step(s, { type: 'retry' }); expect([s.phase, s.ply]).toEqual(['you', 8]);
    s = step(s, { type: 'play', uci: 'c1e3', ms: 5, at: 1 }); expect(s.ply).toBe(9);
    expect(s.attempts.map((a) => [a.played, a.result, a.attempt])).toEqual([['Bc4', 'miss', 1], ['Be3', 'correct', 2]]);
  });
});
