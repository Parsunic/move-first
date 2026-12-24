import { describe, expect, it } from 'vitest';
import { buildQueue, makeRun, OPENING, Progress } from '../src/core/progress';
import { narrate } from '../src/core/narrate';
import { begin, fensOf, punishPly, reducer, say, uciOf, type Attempt } from '../src/core/trainer';
import type { Line } from '../src/core/types';
import { book, find } from './helpers';

const step = reducer(book), DAY = 86400000;
const drill = (line: Line, at: number, session = String(at)): Attempt[] => {
  let s = begin({ line, mode: 'drill', stage: line.kind === 'punish' ? 'announced' : undefined, start: 0, title: '', session });
  while (s.phase !== 'done') s = step(s, s.phase === 'opponent' ? { type: 'reply' } : s.phase === 'you' ? { type: 'play', uci: uciOf(line)[s.ply], ms: 900, at } : { type: 'next' });
  return s.attempts;
};
const main = find((l) => l.kind === 'main'), punish = find((l) => l.kind === 'punish' && l.moves[9] === 'Nf6');

describe('progress', () => {
  it('a line is learned after two different days, not two runs on one day', () => {
    const t = Date.UTC(2026, 5, 10, 12);
    expect(new Progress([...drill(main, t), ...drill(main, t + 60000, 'b')]).learned(main)).toBe(false);
    expect(new Progress([...drill(main, t), ...drill(main, t + DAY)]).learned(main)).toBe(true);
  });
  it('a mistake is announced until it is solved twice in a row, then hidden in mixed drills', () => {
    const one = new Progress(drill(punish, 1)), two = new Progress([...drill(punish, 1), ...drill(punish, 2)]);
    expect(makeRun(book, punish, one, 's', true).stage).toBe('announced');
    expect(makeRun(book, punish, two, 's', true).stage).toBe('hidden');
  });
  it('saves everything phase 2 needs', () => {
    const a = drill(punish, 5).find((x) => x.ply === punishPly(punish))!;
    expect(a).toMatchObject({ line: punish.id, played: 'Nxc6', result: 'correct', hint: false, stage: 'announced', ms: 900, at: 5 });
    expect(a.key.split(' ')).toHaveLength(4);
  });
});

describe('a hidden mistake', () => {
  const p = new Progress([...drill(punish, 1), ...drill(punish, 2), ...drill(main, 1), ...drill(main, 2)]);
  const hidden = makeRun(book, punish, p, 's', true), normal = makeRun(book, main, p, 's', true);
  it('has the same title and start as a normal drill', () => {
    expect(hidden.title).toBe('Scotch Game'); expect(normal.title).toBe(hidden.title);
    expect(hidden.start).toBe(OPENING); expect(normal.start).toBe(hidden.start);
  });
  it('is described in the same neutral words', () => {
    for (const l of book.lines.filter((x) => x.kind === 'punish')) {
      let s = begin({ ...hidden, line: l, start: 0 });
      while (s.ply < punishPly(l)) s = step(s, s.phase === 'opponent' ? { type: 'reply' } : { type: 'play', uci: uciOf(l)[s.ply], ms: 1, at: 1 });
      expect(s.revealed).toBe(false);
      expect(say(book, s).headline).toBe(narrate(fensOf(l)[s.ply - 1], l.moves[s.ply - 1]));
      expect(say(book, s).headline).not.toMatch(/mistake|punish|bad|weak|loose|free/i);
      expect(say(book, s).text).not.toMatch(/mistake|punish/i);
    }
  });
  it('is named only after an answer', () => {
    let s = begin({ ...hidden, start: punishPly(punish) });
    expect(s.revealed).toBe(false);
    s = step(s, { type: 'play', uci: uciOf(punish)[s.ply], ms: 1, at: 1 });
    expect(say(book, s).headline).toBe('You found it. Nf6 was a mistake.');
  });
});

describe('the practice queue', () => {
  const lines = book.lines.filter((l) => l.level === 'beginner');
  const all = new Progress(lines.flatMap((l) => [...drill(l, 1), ...drill(l, 2)]));
  it('is about 60% sound play and 40% mistakes', () => {
    let n = 0, bad = 0;
    for (let i = 0; i < 400; i++) for (const id of buildQueue(lines, all)) { n++; bad += Number(id.includes('punish')); }
    expect(bad / n).toBeGreaterThan(0.35); expect(bad / n).toBeLessThan(0.45);
  });
  it('is never the same twice in a row', () => {
    let last: string[] = [];
    for (let i = 0; i < 100; i++) { const q = buildQueue(lines, all, last); expect(q.join()).not.toBe(last.join()); last = q; }
    // Even when the random numbers repeat.
    let k = 0; const rng = () => ((k = (k * 16807 + 11) % 2147483647) / 2147483647);
    const a = buildQueue(lines, all, [], rng); k = 0; expect(buildQueue(lines, all, a, rng)).not.toEqual(a);
  });
  it('brings back what I get wrong more often', () => {
    const wrong = drill(punish, 3).map((a) => ({ ...a, result: 'miss' as const }));
    const p = new Progress([...lines.flatMap((l) => drill(l, 1)), ...wrong]);
    const count = (q: Progress) => { let c = 0; for (let i = 0; i < 300; i++) c += buildQueue(lines, q).filter((x) => x === punish.id).length; return c; };
    expect(count(p)).toBeGreaterThan(count(all));
  });
  it('introduces at most three new lines at a time', () => {
    for (let i = 0; i < 50; i++) expect(new Set(buildQueue(lines, new Progress([]))).size).toBeLessThanOrEqual(3);
  });
});
