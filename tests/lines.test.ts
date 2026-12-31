import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { Graph, keyOf } from '../src/core/graph';
import { judge } from '../src/core/judge';
import { begin, fenAt, fensOf, punishPly, reducer, say, uciOf, type State } from '../src/core/trainer';
import type { Line } from '../src/core/types';
import { nameOf } from '../src/core/types';
import { allLines, book, bookOf, books, caro, find, ponziani } from './helpers';

const step = reducer(book);
/** Plays a whole line through the same state machine the app uses. */
function playThrough(line: Line, stage?: 'announced' | 'hidden', start = 0) {
  const step = reducer(bookOf(line));
  let s: State = begin({ line, mode: 'drill', stage, start, title: '', session: 't' });
  const seen: State[] = [s];
  for (let i = 0; s.phase !== 'done' && i < 200; i++) {
    s = step(s, s.phase === 'opponent' ? { type: 'reply' } : s.phase === 'you' ? { type: 'play', uci: uciOf(line)[s.ply], ms: 1, at: 1 } : { type: 'next' });
    seen.push(s);
  }
  return { s, seen };
}

describe('every line in repertoire.json', () => {
  it('has all 141 lines, legal from move 1', () => {
    expect(allLines).toHaveLength(141);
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
    const l = ponziani.lines.find((x) => x.id === 'ponziani-advanced-main-11')!;
    expect(l.moves.slice(7).join(' ')).toBe('Qd7 Bb5 a6 exd5 Qxd5 Bxc6+ Qxc6 Qxc6+ bxc6 Nxe5');
    expect(l.finalEvalCp).toBeLessThan(50); expect(l.lesson).toContain('your edge is small');
  });
  it('answers every third move that costs Black about a pawn or less', () => {
    for (const m of ['d5', 'Nf6', 'Nge7', 'f5', 'd6', 'a6', 'h6', 'g6', 'Be7', 'Qe7', 'Bc5', 'Bd6']) expect(has(m), m).toBe(true);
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
