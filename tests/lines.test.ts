import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { Graph, keyOf } from '../src/core/graph';
import { judge } from '../src/core/judge';
import { OPENINGS } from '../src/core/openings';
import { chapters } from '../src/core/path';
import { fromBook } from '../src/core/play';
import { Progress } from '../src/core/progress';
import { begin, fenAt, fensOf, punishPly, reducer, say, type Attempt, type State } from '../src/core/trainer';
import type { Line } from '../src/core/types';
import { nameOf } from '../src/core/types';
import { allLines, book, bookOf, books, caro, find, ponziani, moveOf } from './helpers';

const step = reducer(book);
/** Plays a whole line through the same state machine the app uses. */
function playThrough(line: Line, stage?: 'announced' | 'hidden', start = 0) {
  const step = reducer(bookOf(line));
  let s: State = begin({ line, mode: 'drill', stage, start, title: '', session: 't' });
  const seen: State[] = [s];
  for (let i = 0; s.phase !== 'done' && i < 200; i++) {
    s = step(s, s.phase === 'opponent' ? { type: 'reply' } : s.phase === 'you' ? { type: 'play', uci: moveOf(line, s.ply), ms: 1, at: 1 } : { type: 'next' });
    seen.push(s);
  }
  return { s, seen };
}

describe('every line in repertoire.json', () => {
  it('has all 224 lines, legal from move 1', () => {
    expect(allLines).toHaveLength(224);
    for (const l of allLines) expect(fensOf(l)).toHaveLength(l.moves.length + 1);
    expect(() => new Graph(allLines)).not.toThrow();
  });
  it.each(books.flatMap((b) => b.lines).map((l) => [l.id, l] as const))('%s plays from start to finish', (_, line) => {
    const { s, seen } = playThrough(line, line.kind === 'punish' ? 'hidden' : undefined);
    expect(s.phase).toBe('done');
    expect(s.attempts.every((a) => a.result === 'correct')).toBe(true);
    expect(s.attempts).toHaveLength(line.moves.filter((_, i) => (i % 2 === 0) === (line.side === 'white')).length);
    for (const x of seen) { const w = say(bookOf(line), x); expect(w.headline).toBeTruthy(); if (x.phase === 'solved') expect(w.text.split(/\s+/).length).toBeLessThanOrEqual(40); }
    expect(seen.some((x) => x.phase === 'solved')).toBe(line.kind === 'punish');
  });
  it('every line has its own name, and nicknames are in quotes', () => {
    for (const b of books) { expect(new Set(b.lines.map((l) => l.title)).size).toBe(b.lines.length); for (const l of b.lines) { expect(l.title.length).toBeLessThanOrEqual(24); expect(nameOf(l).startsWith('“')).toBe(!!l.nick); } }
  });
  it('the app has the same moves as repertoire.json', () => {
    for (const l of books.flatMap((b) => b.lines)) expect(l.moves).toEqual(allLines.find((x) => x.id === l.id)!.moves);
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
  it('the Caro-Kann knows other defences by name, and both answers to 3.f3', () => {
    const f3 = find((l) => l.kind === 'main' && l.moves[4] === 'f3', caro), sharp = find((l) => l.kind === 'punish' && l.moves[4] === 'f3', caro);
    const j = (l: Line, ply: number, san: string) => judge(caro, l, ply, fensOf(l)[ply], san);
    expect(j(f3, 1, 'e6')).toMatchObject({ verdict: 'named', move: { name: 'French Defense' } });
    expect(j(f3, 1, 'c5').verdict).toBe('named');
    expect(j(f3, 5, 'dxe4').verdict).toBe('named'); expect(j(sharp, 5, 'e6').verdict).toBe('named');
    for (const l of caro.lines) l.moves.forEach((san, ply) => { if (ply % 2) expect(j(l, ply, san).verdict).toBe('correct'); });
  });
  it('the Scotch and the Ponziani name each other’s third move, and neither calls it a miss', () => {
    const scotch = book.lines[0], other = ponziani.lines[0], fen = fensOf(other)[4];
    expect(judge(ponziani, other, 4, fen, 'c3').verdict).toBe('correct');
    expect(judge(ponziani, other, 4, fen, 'd4')).toMatchObject({ verdict: 'named', move: { name: 'Scotch Game' } });
    expect(judge(book, scotch, 4, fen, 'c3').verdict).toBe('named');
    for (const l of ponziani.lines) l.moves.forEach((san, ply) => { if (ply % 2 === 0) expect(judge(ponziani, l, ply, fensOf(l)[ply], san).verdict).toBe('correct'); });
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

describe('the Ponziani course', () => {
  const START = 'e4 e5 Nf3 Nc6 c3 ', has = (moves: string) => ponziani.lines.some((l) => (l.moves.join(' ') + ' ').startsWith(START + moves + ' '));
  it.each([
    'Nf6 d4 exd4 e5 Nd5 Qb3 Nb6 cxd4', 'Nf6 d4 exd4 e5 Nd5 Bc4 Nb6 Bb3', 'Nf6 d4 exd4 e5 Qe7 cxd4 d6 Bb5',
    'Nf6 d4 Nxe4 d5 Ne7 Nxe5 d6 Bb5+ c6 dxc6 bxc6 Nxc6 Nxc6 Bxc6+ Bd7 Bxe4', 'Nf6 d4 Nxe4 d5 Ne7 Nxe5 d6 Bb5+ c6 dxc6 Nxc6 Nxc6 bxc6 Bxc6+ Bd7 Bxe4',
    'Nf6 d4 Nxe4 d5 Ne7 Nxe5 d6 Bb5+ c6 dxc6 dxe5 cxb7+ Bd7 Qxd7+ Qxd7 bxa8=Q+', 'Nf6 d4 Nxe4 d5 Ne7 Nxe5 d6 Bb5+ c6 dxc6 Qb6 cxb7+ Kd8 Nxf7+', 'Nf6 d4 Nxe4 d5 Ne7 Nxe5 d6 Bb5+ c6 dxc6 Qb6 cxb7+ Qxb5 bxa8=Q',
    'Bc5 d4 exd4 cxd4 Bb4+ Nc3 Nf6 d5 Ne7 Bd3 d6 Qa4+', 'Bc5 d4 exd4 cxd4 Bb6 Nc3 Nf6 e5 Ng4 h3 Nh6', 'd6 d4 Nf6 h3 Nxe4 d5 Ne7 Qa4+',
    'd5 Qa4 dxe4 Nxe5 Bd7 Nxd7 Qxd7 Qxe4+', 'd5 Qa4 f6 Bb5 Ne7 exd5 Qxd5 d4', 'd5 Qa4 Bd7 exd5 Nd4 Qd1 Nxf3+ Qxf3 Nf6 Bc4 Bg4 Bb5+ c6 dxc6 Bxf3 c7+ Qd7 Bxd7+ Nxd7 gxf3',
    'd5 Qa4 Nf6 Nxe5 dxe4 Bc4 Be6 Nxc6 bxc6 Bxe6 fxe6 Qxc6+', 'd5 Qa4 Nf6 Nxe5 dxe4 Bb5 Bd7 Nxc6 Bxc6 Bxc6+ bxc6 Qxc6+ Nd7 Qxe4+', 'd5 Qa4 Nf6 Nxe5 dxe4 Bb5 Bd7 Nxc6 bxc6 Bxc6 Bd6 O-O O-O Bxd7',
  ])('covers a line from its source: %s', (moves) => expect(has(moves)).toBe(true));
  it('answers all six sound replies to 4.Qa4, and claims only a small edge against 4...Qd7', () => {
    for (const m of ['dxe4', 'f6', 'Bd7', 'Nf6', 'Qd6', 'Qd7']) expect(has('d5 Qa4 ' + m), m).toBe(true);
    for (const m of ['Bg4', 'd4']) expect(has('d5 Qa4 ' + m), m).toBe(true); // weaker replies, each with its own line
    const l = ponziani.lines.find((x) => x.id === 'ponziani-advanced-main-11')!;
    expect(l.moves.slice(7).join(' ')).toBe('Qd7 Bb5 a6 exd5 Qxd5 Bxc6+ Qxc6 Qxc6+ bxc6 Nxe5');
    expect(l.finalEvalCp).toBeLessThan(50); expect(l.lesson).toContain('your edge is small');
  });
  it('answers every third move that costs Black about a pawn or less', () => {
    for (const m of ['d5', 'Nf6', 'Nge7', 'f5', 'd6', 'a6', 'h6', 'g6', 'Be7', 'Qe7', 'Bc5', 'Bd6', 'a5']) expect(has(m), m).toBe(true);
  });
  it('teaches the video’s 9.Bxh6, and says where the video ends and that 9.d5 is stronger', () => {
    const l = ponziani.lines.find((x) => x.id === 'ponziani-intermediate-punish-09')!, fens = fensOf(l), at = ponziani.positions[keyOf(fens[16])];
    expect(l.moves.slice(16)).toEqual('Bxh6 gxh6 d5 Ne7 d6 cxd6 exd6 Nc6 Bc4'.split(' '));
    expect(l.lesson).toMatch(/after 9\.\.\.gxh6 are the engine's order/); expect(l.lesson).toMatch(/d5 at once is stronger/);
    expect(at.reasons.Bxh6).toMatch(/d5 at once is even stronger/); expect(at.moves.Bxh6.loss).toBeGreaterThan(at.moves.d5.loss);
    expect(ponziani.positions[keyOf(fens[18])].reasons.d5).toContain("the engine's, not the video's");
    expect(judge(ponziani, l, 16, fens[16], 'Bxh6').verdict).toBe('correct');
    expect(judge(ponziani, l, 16, fens[16], 'd5')).toMatchObject({ verdict: 'named', move: { headline: 'd5 is even stronger, but not this line.' } });
    expect(ponziani.lines.find((x) => x.id === 'ponziani-intermediate-punish-02')!.moves[16]).toBe('d5');
  });
  it('teaches the video’s first game to 10.O-O, and says that 7.Nc3 is stronger than its 7.Bc4', () => {
    const get = (id: string) => ponziani.lines.find((l) => l.id === `ponziani-${id}`)!, l = get('advanced-punish-06'), other = get('advanced-punish-04'), fens = fensOf(l), at = ponziani.positions[keyOf(fens[12])];
    expect(l.moves.join(' ')).toBe('e4 e5 Nf3 Nc6 c3 Nf6 d4 exd4 e5 Qe7 cxd4 Nd5 Bc4 Qb4+ Nbd2 Nb6 a3 Qa5 O-O');
    expect(l.lesson).toContain('Nc3 is stronger than Bc4'); expect(at.reasons.Bc4).toContain('Nc3 is stronger');
    expect(at.moves.Bc4.loss).toBeGreaterThan(at.moves.Nc3.loss);
    expect(judge(ponziani, l, 12, fens[12], 'Bc4').verdict).toBe('correct');
    expect(judge(ponziani, l, 12, fens[12], 'Nc3')).toMatchObject({ verdict: 'named', move: { headline: 'Nc3 is stronger, but not this line.' } });
    expect(other.moves[12]).toBe('Nc3');
    expect(judge(ponziani, other, 12, fens[12], 'Bc4')).toMatchObject({ verdict: 'named', move: { text: expect.stringContaining('Nc3, which is stronger') } });
  });
  it('never calls 9.Bxh6 a miss in the 9.d5 line', () => {
    const after = 'e4 e5 Nf3 Nc6 c3 Bc5 d4 exd4 cxd4 Bb6 Nc3 Nf6 e5 Ng4 h3 Nh6', lines = ponziani.lines.filter((l) => l.moves.join(' ').startsWith(after + ' d5'));
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) { const v = judge(ponziani, l, 16, fensOf(l)[16], 'Bxh6'); expect(v.verdict).toBe('named'); expect(v.move!.text).toContain('still winning'); }
  });
  it('has all three levels, each with sound play and mistakes', () => {
    for (const level of ['beginner', 'intermediate', 'advanced']) for (const kind of ['main', 'punish']) expect(ponziani.lines.filter((l) => l.level === level && l.kind === kind).length, `${level} ${kind}`).toBeGreaterThan(3);
  });
  it('never mentions the Scotch, except to name 3.d4', () => {
    for (const [key, p] of Object.entries(ponziani.positions)) for (const [san, m] of Object.entries(p.moves)) if (/Scotch/.test(m.headline + m.text)) expect([key.split(' ')[0], san]).toEqual(['r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R', 'd4']);
  });
});

describe('the Ponziani after the coverage audit', () => {
  const START = 'e4 e5 Nf3 Nc6 c3 ', get = (id: string) => ponziani.lines.find((l) => l.id === `ponziani-${id}`)!;
  const has = (moves: string) => ponziani.lines.some((l) => (l.moves.join(' ') + ' ').startsWith(START + moves + ' '));
  const v1 = JSON.parse(readFileSync('tests/ponziani-v1.json', 'utf8')) as Record<string, string>;
  const play = (moves: string) => { const c = new Chess(), fens = [c.fen()]; for (const m of moves.split(' ')) { c.move(m); fens.push(c.fen()); } return { fens, moves: moves.split(' ') }; };
  const verdict = (l: Line, ply: number, san: string) => judge(ponziani, l, ply, fensOf(l)[ply], san).verdict;

  it('keeps every line of the first release: same id, same place, same moves', () => {
    expect(Object.keys(v1)).toHaveLength(57);
    expect(ponziani.lines.slice(0, 57).map((l) => l.id)).toEqual(Object.keys(v1));
    for (const l of ponziani.lines.slice(0, 57)) expect(l.moves.join(' ')).toBe(v1[l.id]);
    expect(new Set(ponziani.lines.map((l) => l.id)).size).toBe(ponziani.lines.length);
  });
  it('still counts progress that was saved before the new lines came', () => {
    // Attempts as the first release stored them, built from its moves and not from today's book.
    const saved: Attempt[] = [3, 2].flatMap((ago) => Object.entries(v1).flatMap(([id, moves]) => { const { fens, moves: m } = play(moves); return m.flatMap((san, ply) => (ply % 2 ? [] : [{ key: keyOf(fens[ply]), line: id, ply, wanted: san, played: san, result: 'correct' as const, attempt: 1, hint: false, mode: 'drill' as const, ms: 1000, at: Date.now() - ago * 86400000, session: `d${ago}` }])); }));
    const p = new Progress(saved), old = ponziani.lines.slice(0, 57), fresh = ponziani.lines.slice(57);
    for (const l of old) expect(p.taught(l), l.id).toBe(true);
    expect(fresh.filter((l) => !p.taught(l)).length).toBeGreaterThan(50);
    expect(p.taught(get('beginner-main-07'))).toBe(false);
  });
  it.each([
    'Nf6 d4 d6 h3 exd4 cxd4', 'Nf6 d4 Bd6 dxe5', 'Nf6 d4 Be7 d5', 'Nf6 d4 a6 d5', 'Nf6 d4 Qe7 d5',
    'Nf6 d4 exd4 e5 Ng8 cxd4 d6 Bb5', 'Nf6 d4 exd4 e5 Ng8 cxd4 Bb4+ Nc3', 'Nf6 d4 exd4 e5 Nxe5 Nxe5 Qe7 Qe2', 'Nf6 d4 exd4 e5 dxc3 exf6',
    'Nf6 d4 exd4 e5 Ng4 cxd4 Bb4+ Nc3', 'Nf6 d4 exd4 e5 Nd5 Qb3 Nb6 cxd4 Bb4+ Nc3', 'Nf6 d4 exd4 e5 Nd5 Qb3 Nb6 cxd4 d6 Bb5', 'Nf6 d4 exd4 e5 Nd5 Qb3 Nde7 Bc4', 'Nf6 d4 exd4 e5 Nd5 Bc4 Nde7 Qb3',
    'Nf6 d4 exd4 e5 Nd5 Bc4 Nb6 Bb3 dxc3 Nxc3 Bb4 O-O', 'Nf6 d4 exd4 e5 Nd5 Bc4 Nb6 Bb3 Bc5 cxd4', 'Nf6 d4 exd4 e5 Nd5 Bc4 Nb6 Bb3 Be7 O-O', 'Nf6 d4 exd4 e5 Ne4 Qe2 d5 exd6',
    'Nf6 d4 exd4 e5 Qe7 cxd4 Qb4+ Bd2', 'Nf6 d4 exd4 e5 Qe7 cxd4 d6 Bb5 Bd7 O-O', 'Nf6 d4 exd4 e5 Qe7 cxd4 Nd5 Bc4 Nb6 Bb3', 'Nf6 d4 exd4 e5 Qe7 cxd4 Nd5 Bc4 Qb4+ Nbd2 Nb6 a3 Qa5 O-O Be7 b4',
    'Nf6 d4 Nxe4 d5 Na5 b4', 'Nf6 d4 Nxe4 d5 Nxf2 Kxf2', 'Nf6 d4 Nxe4 d5 Bc5 dxc6 Nxf2 Qd5', 'Nf6 d4 Nxe4 d5 Ne7 Nxe5 d6 Bb5+ Bd7 Bxd7+', 'Nf6 d4 Nxe4 d5 Ne7 Nxe5 d6 Bb5+ c6 dxc6 Qb6 cxb7+ Kd8 Nxf7+ Kc7 bxa8=N+', 'Nf6 d4 d5 Bb5 Bd7 exd5',
    'Bc5 d4 Bd6 Bd3', 'Bc5 d4 exd4 cxd4 Nxd4 Nxd4', 'Bc5 d4 exd4 cxd4 Bb6 Nc3 Nge7 d5', 'Bc5 d4 exd4 cxd4 Bb6 Nc3 a6 d5',
    'Bc5 d4 exd4 cxd4 Bb4+ Nc3 d6 d5 Ne5 Qa4+', 'Bc5 d4 exd4 cxd4 Bb4+ Nc3 d6 d5 Nce7 Qa4+ Nc6 dxc6', 'Bc5 d4 exd4 cxd4 Bb4+ Nc3 d6 d5 Bxc3+ bxc3', 'Bc5 d4 exd4 cxd4 Bb4+ Nc3 Bxc3+ bxc3 d6 Bd3', 'Bc5 d4 exd4 cxd4 Bb4+ Nc3 Bxc3+ bxc3 d5 exd5',
    'Bc5 d4 exd4 cxd4 Bb4+ Nc3 Nge7 d5', 'Bc5 d4 exd4 cxd4 Bb4+ Nc3 Qe7 Bd3', 'Bc5 d4 exd4 cxd4 Bb4+ Nc3 Qf6 e5', 'Bc5 d4 exd4 cxd4 Bb4+ Nc3 Nf6 d5 Nxe4 Qc2', 'Bc5 d4 exd4 cxd4 Bb4+ Nc3 Nf6 d5 Na5 e5 Ne4 Qd4 Bxc3+ bxc3 f5 g4',
    'd6 d4 Be7 d5', 'd6 d4 Bg4 Qb3 Bxf3 gxf3', 'd6 d4 exd4 cxd4 d5 exd5', 'd6 d4 exd4 cxd4 Be7 Nc3', 'd6 d4 exd4 cxd4 Bg4 Nc3 Bxf3 gxf3', 'd6 d4 exd4 cxd4 Nf6 Nc3 Bg4 Be2',
    'f5 exf5 d5 Bb5', 'f5 exf5 Nf6 d4', 'f5 exf5 e4 Nd4 Nxd4 Qh5+', 'd5 Qa4 Bg4 Nxe5', 'd5 Qa4 Bd7 exd5 Nce7 Qb3', 'd5 Qa4 Bd7 exd5 Nd4 Qd1 Nxf3+ Qxf3 Nf6 Bc4 e4 Qe2',
    'Nf6 d4 exd4 e5 Ng4 cxd4 Bb4+ Nc3 d6 h3 Nh6 Bg5', 'Nf6 d4 exd4 e5 Ng4 cxd4 d5 h3', 'Nf6 d4 exd4 e5 dxc3 exf6 Qxf6 Nxc3', 'Nf6 d4 Bd6 dxe5 Bxe5 Nxe5', 'Nf6 d4 exd4 e5 Ng8 cxd4 d5 Bb5',
    'Bc5 d4 exd4 cxd4 Bb4+ Nc3 Bxc3+ bxc3 Nf6 e5', 'Bc5 d4 exd4 cxd4 Bb4+ Nc3 Bxc3+ bxc3 Nge7 d5',
    'Nf6 d4 exd4 e5 Nd5 Bc4 Nb6 Bb3 d5 exd6', 'Nf6 d4 exd4 e5 Nd5 Bc4 Nb6 Bb3 d6 exd6', 'Bc5 d4 exd4 cxd4 Bb6 Nc3 d6 Bb5 Bg4 d5', 'Nf6 d4 exd4 e5 Ne4 Qe2 Ng5 Bxg5', 'Nf6 d4 Nxe4 d5 Nb8 Nxe5 d6 Qa4+', 'Bc5 d4 exd4 cxd4 Bb4+ Nc3 Nge7 d5 Na5 Qd4',
    'Nf6 d4 exd4 e5 Ng8 cxd4 d6 Bb5 dxe5 O-O', 'Nf6 d4 exd4 e5 Ng8 cxd4 d5 Bb5 Bd7 O-O Nxd4 Bxd7+', 'Nf6 d4 exd4 e5 Ne4 Qe2 Nc5 cxd4', 'Nf6 d4 exd4 e5 Ng4 cxd4 Bb4+ Nc3 O-O h3 Nxf2 Kxf2',
    'd5 Qa4 d4 Nxe5', 'd6 d4 f6 Bc4', 'd6 d4 f5 exf5', 'Bc5 d4 exd4 cxd4 Bxd4 Nxd4', 'Nf6 d4 exd4 e5 Ng4 cxd4 Bb4+ Nc3 Bxc3+ bxc3',
    'Nf6 d4 Nxe4 d5 Ne7 Nxe5 d6 Bb5+ c6 dxc6 bxc6 Nxc6 Qb6 Nd4+', 'Bc5 d4 exd4 cxd4 Bb4+ Nc3 d6 d5 Ne5 Qa4+ c6 Qxb4',
    'h6 d4 exd4 cxd4 Bb4+ Nc3', 'h6 d4 d6 h3', 'a6 d4 d6 h3', 'g6 d4 Bg7 dxe5', 'a5 d4',
  ])('answers a reply the audit found untaught: %s', (moves) => expect(has(moves)).toBe(true));
  it('teaches 3...Nf6 4.d4 d6 in that move order, and free play knows it too', () => {
    const l = get('beginner-main-07'), from = play('e4 e5 Nf3 Nc6 c3 Nf6 d4 d6');
    expect(l.moves.slice(5, 9)).toEqual(['Nf6', 'd4', 'd6', 'h3']); expect(l.trigger).toBe('4...d6'); expect(l.lesson).toMatch(/same position as 3\.\.\.d6 4\.d4 Nf6/);
    expect(chapters(ponziani, 'beginner').find((c) => c.title === 'If Black plays 3...Nf6')!.lines).toContain(l);
    expect(verdict(l, 8, 'h3')).toBe('correct');
    expect(fromBook(books, 'white', from.fens, from.moves, 'h3')).toMatchObject({ good: true, note: expect.stringContaining('h3 is the Ponziani move') });
    const on = play('e4 e5 Nf3 Nc6 c3 Nf6 d4 d6 h3 exd4');
    expect(fromBook(books, 'white', on.fens, on.moves, 'cxd4')).toMatchObject({ good: true });
    const pin = get('beginner-main-14'), other = get('intermediate-main-05');
    expect(pin.moves.slice(5, 13)).toEqual('d6 d4 exd4 cxd4 Nf6 Nc3 Bg4 Be2'.split(' ')); expect(keyOf(fensOf(pin).at(-1)!)).toBe(keyOf(fensOf(other).at(-1)!));
  });
  it('wins the b4 bishop with Qa4+ only while it is loose, and takes on c6 when the knight comes back', () => {
    const takes = get('beginner-punish-16'), blocks = get('beginner-punish-17'), best = get('beginner-main-15'), video = get('beginner-punish-07');
    expect(takes.moves.slice(11)).toEqual('d6 d5 Ne5 Qa4+ Bd7 Qxb4'.split(' ')); expect(takes.lesson).toContain('If Black blocks with ...Nc6, play dxc6, not Qxb4'); expect(takes.lesson).toContain("can't get home to e7, and only the c6 knight guards it");
    { const before = new Chess(fensOf(takes)[13]), after = new Chess(fensOf(takes)[14]); expect(before.isAttacked('b4', 'b')).toBe(true); expect(after.isAttacked('b4', 'b')).toBe(false); } // guarded until 7...Ne5, loose after it
    { const c = new Chess(fensOf(takes)[13]); expect(c.moves()).toEqual(expect.arrayContaining(['Bc5', 'Ba5'])); expect(c.moves()).not.toContain('Be7'); } // the bishop can still step back one square, just not home
    expect(blocks.moves.slice(11)).toEqual('d6 d5 Nce7 Qa4+ Nc6 dxc6 Bxc3+ bxc3'.split(' '));
    expect(verdict(blocks, 16, 'dxc6')).toBe('correct'); expect(verdict(blocks, 16, 'Qxb4')).toBe('miss');
    expect(ponziani.positions[keyOf(fensOf(blocks)[16])].reasons.dxc6).toContain('Not Qxb4');
    // Black's best defence gives the bishop up first, so no line claims the fork there.
    expect(best.moves.slice(11)).toEqual('d6 d5 Bxc3+ bxc3 Ne5 Nxe5 dxe5 Qh5'.split(' ')); expect(best.kind).toBe('main'); expect(best.lesson).toContain("Black's best defence");
    // White is in check there, so Qa4 isn't even legal, and the text says the fork is off, not that Qa4+ can be played.
    const inCheck = new Chess(fensOf(best)[14]); expect(inCheck.inCheck()).toBe(true); expect(inCheck.moves().filter((m) => m.startsWith('Qa4'))).toEqual([]);
    expect(ponziani.positions[keyOf(fensOf(best)[14])].reasons.bxc3).toContain('no longer applies, because the bishop has left b4');
    expect(best.lesson).toContain('Answer with 8.bxc3, which wins the bishop back'); expect(inCheck.moves().sort()).toEqual(['Bd2', 'Ke2', 'Nd2', 'Qd2', 'bxc3']); // five legal answers, so the text doesn't call bxc3 forced expect(best.lesson).toContain('If 8...Ne5 9.Nxe5 dxe5 follows, 10.Qh5');
    // The older video lesson has its own move numbers: the knight can come back on move 9 there.
    expect(video.moves.slice(15)).toEqual(['d6', 'Qa4+']); expect(video.lesson).toMatch(/^Here 8\.\.\.d6 opens the line/); expect(video.lesson).toContain('Before you take, check what guards b4'); expect(video.lesson).toContain('After 9...Nc6, play 10.dxc6, not Qxb4');
    const c = new Chess(fensOf(video).at(-1)!); expect(c.moves()).toContain('Nc6'); c.move('Nc6'); c.move('Qxb4'); expect(c.moves()).toContain('Nxb4');
  });
  it('promotes to a knight in the video’s underpromotion line, and says that 11.b4 is the computer’s move', () => {
    const l = get('advanced-punish-08'), at = l.moves.indexOf('bxa8=N+');
    expect(at).toBe(20); expect(l.moves.slice(at)).toEqual(['bxa8=N+', 'Kb8', 'Nxb6']); expect(moveOf(l, at)).toBe('b7a8n');
    { // The board sends the chosen piece. A knight is right, and the queen it would default to is not.
      const to = (uci: string) => { let s: State = begin({ line: l, mode: 'drill', stage: 'hidden', start: 0, title: '', session: 't' }); const step = reducer(ponziani); for (let i = 0; (s.ply < at || s.phase !== 'you') && i < 200; i++) s = step(s, s.phase === 'opponent' ? { type: 'reply' } : s.phase === 'you' ? { type: 'play', uci: moveOf(l, s.ply), ms: 1, at: 1 } : { type: 'next' }); expect(s.ply).toBe(at); return step(s, { type: 'play', uci, ms: 1, at: 1 }); };
      expect(to('b7a8n').attempts.at(-1)!.result).toBe('correct'); expect(to('b7a8q').phase).toBe('feedback'); expect(to('b7a8').phase).toBe('feedback'); }
    expect(verdict(l, at, 'bxa8=N+')).toBe('correct'); expect(verdict(l, at, 'bxa8=Q')).not.toBe('correct');
    // Every reply to the new knight: only two king moves, Nxb6 after both, and Black may take the knight back.
    const before = fensOf(l)[at], after = new Chess(before); after.move('bxa8=N+'); expect(after.moves().sort()).toEqual(['Kb7', 'Kb8']);
    for (const [king, back] of [['Kb8', ['axb6']], ['Kb7', ['Kxb6', 'axb6']]] as const) { const c = new Chess(after.fen()); c.move(king); c.move('Nxb6'); expect(c.moves().filter((m) => m.endsWith('xb6')).sort(), king).toEqual([...back]); }
    const queen = new Chess(before); queen.move('bxa8=Q'); queen.move('Qxf2'); expect(queen.isCheckmate()).toBe(true);
    expect(l.lesson).toContain('Black can take that knight back, and then you have won a queen for it'); expect(l.lesson).toContain('A new queen lets Black mate with ...Qxf2');
    const game = get('advanced-punish-07');
    expect(game.moves.slice(0, 19)).toEqual(get('advanced-punish-06').moves); expect(game.moves.slice(19)).toEqual(['Be7', 'b4', 'Qa4', 'Bb3']);
    expect(game.lesson).toMatch(/11\.b4 is the computer's move, not the one played/);
    // A lesson that was already live: its 6.Bb5 only keeps the game level, and the summary now says so.
    expect(get('advanced-main-09').lesson).toMatch(/^6\.Bb5 is the video's trap\. It only keeps the game level, and 6\.Bc4 is stronger\./);
  });
  it.each(['beginner-punish-15', 'intermediate-punish-17', 'intermediate-punish-30', 'intermediate-punish-31', 'intermediate-punish-35'])('says h6 is the g4 knight’s only safe square, not its only move: %s', (id) => {
    const l = get(id), at = l.moves.indexOf('h3'), after = new Chess(fensOf(l)[at + 1]), knight = after.moves({ square: 'g4' });
    expect(l.moves[at + 1]).toBe('Nh6'); expect(knight.length).toBeGreaterThan(3); expect(knight).toEqual(expect.arrayContaining(['Nh6', 'Nxf2']));
    { const sac = new Chess(after.fen()); sac.move('Nxf2'); expect(sac.moves()).toContain('Kxf2'); } // the sacrifice is legal, and the king can take
    const words = [l.lesson, ponziani.positions[keyOf(fensOf(l)[at])].reasons.h3, ponziani.punish[l.id].why, ponziani.punish[l.id].exploit].join(' ');
    expect(words).not.toMatch(/one way out|only one way out|sends (it|the knight) to|drives the knight|kicks? the knight (to|with)|to the edge/); expect(ponziani.positions[keyOf(fensOf(l)[at])].reasons.h3).toContain('only safe square');
  });
  it('does not say h3 forces the knight to the edge in the 3...Bc5 lines either', () => {
    for (const id of ['intermediate-punish-02', 'intermediate-punish-09']) { const l = get(id), at = l.moves.indexOf('h3'); expect(new Chess(fensOf(l)[at + 1]).moves({ square: 'g4' }).length).toBeGreaterThan(3);
      expect([ponziani.positions[keyOf(fensOf(l)[at])].reasons.h3, ponziani.punish[l.id].exploit].join(' ')).not.toMatch(/sends it to|chases the knight to|to the edge/); }
    expect(ponziani.positions[keyOf(fensOf(get('intermediate-punish-02'))[14])].reasons.h3).toContain('no good square. Here it goes to h6');
  });
  it('drills the knight sacrifice on f2 that some players choose after h3', () => {
    const l = get('intermediate-punish-38'); expect(l.moves.slice(14)).toEqual(['h3', 'Nxf2', 'Kxf2', 'd6', 'Be3']); expect(l.mistakePly).toBe(15); expect(l.mark).toBe('??');
    expect(verdict(l, 16, 'Kxf2')).toBe('correct'); expect(verdict(l, 16, 'Qb3')).toBe('miss');
    // The knight forks queen and rook. The rook can step away (9.Rg1 Nxd1), so no text says every other move loses the rook, or that Black has no attack at all.
    const fork = new Chess(fensOf(l)[16]); expect(fork.moves()).toContain('Rg1'); fork.move('Rg1'); expect(fork.moves()).toContain('Nxd1');
    const said = [l.lesson, ponziani.positions[keyOf(fensOf(l)[16])].reasons.Kxf2, ponziani.punish[l.id].why, ponziani.punish[l.id].exploit].join(' ');
    expect(said).not.toMatch(/no attack|[Aa]ny other move|loses the rook/); expect(said).toContain('forking your queen and rook'); expect(said).toContain("doesn't get enough for the knight");
  });
  it('does not promise Nc3 in The Fixed Centre, and drills the capture on d4 that refutes it', () => {
    const fixed = get('beginner-punish-33'), l = get('beginner-punish-39'), end = new Chess(fensOf(fixed).at(-1)!);
    expect(fixed.moves.slice(5)).toEqual(['Nf6', 'd4', 'exd4', 'e5', 'Ng8', 'cxd4', 'd5', 'Bb5', 'Bd7', 'O-O']); expect(end.turn()).toBe('b'); expect(end.moves()).toContain('Nxd4'); // ...Bd7 broke the pin
    end.move('Nxd4'); end.move('Nc3'); expect(end.moves()).toContain('Nxb5'); // the automatic developing move drops the bishop
    expect(fixed.lesson).not.toMatch(/Nc3 comes next/); expect(fixed.lesson).toContain('Nc3 is your plan, unless Black takes on d4. See The Trade Comes First.'); expect(l.title).toBe('The Trade Comes First'); expect(ponziani.punish[l.id].exploit).toBe('Bxd7+ takes the bishop with check, and after 9...Qxd7 the knight on d4 is yours.');
    expect(l.moves.slice(0, fixed.moves.length)).toEqual(fixed.moves); expect(l.moves.slice(fixed.moves.length)).toEqual(['Nxd4', 'Bxd7+', 'Qxd7', 'Nxd4']); expect(l.mistakePly).toBe(15); expect(l.trigger).toBe('8...Nxd4');
    expect(verdict(l, 16, 'Bxd7+')).toBe('correct'); expect(verdict(l, 16, 'Nc3')).toBe('miss'); expect(l.lesson).toContain('Not 9.Nc3, which loses a piece to 9...Nxb5');
  });
  it('keeps the claims in the six lessons added for frequent replies true on their own boards', () => {
    const at = (id: string, san: string) => { const l = get(id), i = l.moves.indexOf(san); return { l, i, before: new Chess(fensOf(l)[i]), after: new Chess(fensOf(l)[i + 1]) }; };
    { const { l, i, before } = at('advanced-main-16', 'exd6'); expect(l.moves[i - 1]).toBe('d5'); expect(before.moves({ verbose: true }).find((m) => m.san === 'exd6')!.flags).toContain('e'); expect(l.trigger).toBe('7...d5'); } // taken in passing
    { const a = get('advanced-main-16'), b = get('advanced-main-17'); expect(b.trigger).toBe('7...d6'); expect(keyOf(fensOf(b).at(-2)!)).toBe(keyOf(fensOf(a).at(-2)!)); expect(b.moves.slice(-3)).toEqual(['exd6', 'Bxd6', 'O-O']); }
    { const { l, after } = at('intermediate-punish-39', 'd5'); expect(after.moves({ square: 'c6' })).toEqual([]); // the pinned knight cannot move
      after.move('a6'); after.move('dxc6'); expect(after.moves()).toContain('axb5'); expect(l.moves.slice(-3)).toEqual(['d5', 'a6', 'Ba4']); expect(l.lesson).toContain("Don't take yet: after 9.dxc6 axb5"); expect(verdict(l, 16, 'dxc6')).toBe('miss'); }
    { const { l, after } = at('intermediate-punish-40', 'Bxg5'); expect(after.moves()).toContain('Qxg5'); after.move('Qxg5'); expect(after.moves()).toContain('Nxg5'); expect(l.lesson).not.toMatch(/can't take back/); expect(ponziani.positions[keyOf(fensOf(l)[12])].reasons.Bxg5).toContain('If the queen takes back, your knight takes the queen'); }
    { const { l, after } = at('intermediate-punish-41', 'Qa4+'); expect(after.isCheck()).toBe(true); expect(after.isAttacked('e4', 'w')).toBe(true); expect(after.isAttacked('e4', 'b')).toBe(false); expect(l.moves.at(-1)).toBe('Qxe4+'); expect(l.lesson).toContain('After 7...c6 8.Nxc6 bxc6, 9.Qxe4+'); }
    { const { l, after } = at('intermediate-punish-42', 'Qd4'); expect(after.isAttacked('b4', 'w')).toBe(true); expect(after.isAttacked('g7', 'w')).toBe(true); expect(after.isAttacked('b4', 'b')).toBe(false); expect(after.moves()).toContain('c5');
      const end = new Chess(fensOf(l).at(-1)!); expect(end.isAttacked('a5', 'w')).toBe(true); expect(end.isAttacked('g7', 'w')).toBe(true); expect(end.isAttacked('a5', 'b')).toBe(false); expect(l.lesson).toContain('On a5 the knight no longer guards the bishop on b4'); }
  });
  it('gives the concrete reason not to recapture on e5 with the pawn', () => {
    const l = get('beginner-punish-38'), at = l.moves.indexOf('dxe5'); expect(l.moves.slice(at)).toEqual(['dxe5', 'O-O', 'exd4', 'Nxd4', 'Bd7', 'Re1+']);
    const c = new Chess(fensOf(l)[at + 1]); c.move('dxe5'); c.move('Qxd1+'); expect(c.moves()).toEqual(['Kxd1']); c.move('Kxd1'); expect(c.getCastlingRights('w')).toEqual({ k: false, q: false });
    expect(l.lesson).toContain('8.dxe5 Qxd1+ costs you castling'); expect(l.lesson).toContain('If 8...exd4 9.Nxd4 Bd7 follows'); expect(ponziani.positions[keyOf(fensOf(l)[at + 1])].reasons['O-O']).toContain('Not dxe5');
  });
  it('numbers the moves in The Two Knights Forked as the line plays them', () => {
    const l = get('intermediate-punish-37'); expect(l.moves.slice(11)).toEqual(['Nc5', 'cxd4', 'Ne6', 'd5', 'Ncd4', 'Nxd4', 'Nxd4', 'Qe4']); expect(l.lesson).toContain('After 8...Ncd4 9.Nxd4 Nxd4, 10.Qe4');
  });
  it('ties the second check in The Double Push to the recapture it follows', () => {
    const l = get('intermediate-main-13'), at = l.moves.indexOf('Bxc6+'); expect(l.moves.slice(at)).toEqual(['Bxc6+', 'bxc6', 'Qh5+']);
    const c = new Chess(fensOf(l)[at + 1]); expect(c.moves().sort()).toEqual(['Bd7', 'Ke7', 'Kf7', 'Kf8', 'Qd7', 'bxc6']);
    // Qh5 is only a check after some of Black's answers, so the summary names 8...bxc6.
    for (const [reply, check] of [['bxc6', true], ['Ke7', false], ['Kf8', false]] as const) { const d = new Chess(c.fen()); d.move(reply); expect(d.moves().includes('Qh5+'), reply).toBe(check); }
    expect(l.lesson).toContain('After 8...bxc6, 9.Qh5+ is a second check');
    // d4 and Ne5 answer the replies shown. After 5...a6 instead, an automatic 6.d4 would lose the bishop, so the summary names Black's moves.
    expect(l.moves.slice(8, 14)).toEqual(['Bb5', 'Bd6', 'd4', 'e4', 'Ne5', 'Bxe5']); expect(l.lesson).toContain('After 5...Bd6 play d4, and after 6...e4 play Ne5');
    const other = new Chess(fensOf(l)[9]); expect(other.moves()).toContain('a6'); other.move('a6'); other.move('d4'); expect(other.moves()).toContain('axb5');
  });
  it('shows how often amateurs choose each third move, most common first', () => {
    const r = ponziani.replies;
    expect(r.Nf6).toBeGreaterThan(40); expect(r.Bc5).toBeGreaterThan(20); expect(r.Nf6).toBeGreaterThan(r.Bc5); expect(r.a5).toBeLessThan(1);
    // The count is a bounded sample, and the app says so. The other openings keep their own wording.
    expect(OPENINGS.ponziani.sample).toContain('sample of 25,576 Lichess games'); expect(OPENINGS.ponziani.sample).toContain('the first 14 minutes of download of each monthly file'); expect(OPENINGS.scotch.sample).toBeUndefined(); expect(OPENINGS['caro-kann'].sample).toBeUndefined();
    const third = JSON.parse(readFileSync('data/amateur-replies.json', 'utf8'))[keyOf(fensOf(ponziani.lines[0])[5])].moves as Record<string, number[]>;
    expect(Object.values(third).flat().reduce((a, b) => a + b, 0)).toBeGreaterThan(25400);
    expect(chapters(ponziani, 'beginner').slice(0, 3).map((c) => c.title)).toEqual(['If Black plays 3...Nf6', 'If Black plays 3...Bc5', 'If Black plays 3...d6']);
  });
  it('gives every new mistake a mark that fits its cost, and never asks for a move that loses a pawn', () => {
    for (const l of ponziani.lines.slice(57)) {
      if (l.kind === 'punish') { expect(l.mark, l.id).toBe(l.mistakeCostCp! < 90 ? '?!' : l.mistakeCostCp! < 250 ? '?' : '??'); expect(l.startPly).toBe(l.mistakePly! + 1); expect(l.finalEvalCp).toBeGreaterThanOrEqual(25); }
      else expect(l.startPly).toBe(5);
      l.moves.forEach((san, ply) => { if (ply % 2 === 0) expect(ponziani.positions[keyOf(fensOf(l)[ply])].moves[san]?.loss ?? 0, `${l.id} ${san}`).toBeLessThanOrEqual(100); });
      expect(l.lesson.length).toBeLessThanOrEqual(205);
    }
  });
});
