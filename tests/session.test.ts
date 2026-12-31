import { describe, expect, it } from 'vitest';
import { chapters, lesson, nextLesson, pathOf } from '../src/core/path';
import { buildQueue, levelsOf, makeRun, Progress, REVIEW, reviewLines, reviewQueue } from '../src/core/progress';
import { narrate } from '../src/core/narrate';
import { begin, fensOf, punishPly, reducer, say, type Attempt, type Run } from '../src/core/trainer';
import type { Line } from '../src/core/types';
import { book, bookOf, books, find, moveOf } from './helpers';

const DAY = 86400000, step = reducer(book);
const drill = (line: Line, at: number, session = String(at)): Attempt[] => {
  const step = reducer(bookOf(line));
  let s = begin({ line, mode: 'drill', stage: line.kind === 'punish' ? 'announced' : undefined, start: 0, title: '', session });
  while (s.phase !== 'done') s = step(s, s.phase === 'opponent' ? { type: 'reply' } : s.phase === 'you' ? { type: 'play', uci: moveOf(line, s.ply), ms: 900, at } : { type: 'next' });
  return s.attempts;
};
const main = find((l) => l.kind === 'main'), punish = find((l) => l.kind === 'punish' && l.moves[9] === 'Nf6');

describe('progress', () => {
  it('a line is learned after two different days, not two runs on one day', () => {
    const t = Date.UTC(2026, 5, 10, 12);
    expect(new Progress([...drill(main, t), ...drill(main, t + 60000, 'b')], t + DAY).learned(main)).toBe(false);
    expect(new Progress([...drill(main, t), ...drill(main, t + DAY)], t + DAY + 60000).learned(main)).toBe(true);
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

describe('mastery fades', () => {
  const t = Date.UTC(2026, 5, 10, 12), twice = [...drill(main, t), ...drill(main, t + 2 * DAY)];
  const on = (days: number, a = twice) => new Progress(a, t + days * DAY);
  it('drops a little every day until I review', () => {
    const m = [2.01, 5, 10, 20, 60].map((d) => on(d).mastery(main));
    for (let i = 1; i < m.length; i++) expect(m[i]).toBeLessThan(m[i - 1]);
    expect(m[0]).toBeGreaterThan(0.2); expect(m.at(-1)).toBeGreaterThan(0);
  });
  it('goes from learned to fading, and back after a review', () => {
    expect(on(3).status(main)).toBe('Learned'); expect(on(3).count(book.lines)).toBe(1);
    expect(on(90).status(main)).toBe('Fading'); expect(on(90).count(book.lines)).toBe(0);
    const back = on(90.1, [...twice, ...drill(main, t + 90 * DAY)]);
    expect(back.status(main)).toBe('Learned'); expect(back.mastery(main)).toBeGreaterThan(on(3).mastery(main));
  });
  it('waits longer after each review I get right', () => {
    let a: Attempt[] = [], at = t; const gaps: number[] = [];
    for (let i = 0; i < 5; i++) { a = [...a, ...drill(main, at)]; const due = new Progress(a, at).memory(main, 8)!.due; gaps.push((due - at) / DAY); at = due; }
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeGreaterThan(gaps[i - 1]);
    expect(gaps[0]).toBeLessThanOrEqual(3); expect(gaps[4]).toBeGreaterThan(30);
  });
  it('comes back sooner after a miss or with help, and cramming in one day adds nothing', () => {
    const due = (a: Attempt[]) => new Progress([...drill(main, t), ...a], t).memory(main, 8)!, again = drill(main, t + 5 * DAY);
    const miss = due(again.map((x) => ({ ...x, result: 'miss' as const }))), hint = due(again.map((x) => ({ ...x, hint: true }))), good = due(again);
    expect(miss.due).toBeLessThan(hint.due); expect(hint.due).toBeLessThan(good.due);
    expect(due([...drill(main, t + 1000, 'b'), ...drill(main, t + 2000, 'c')]).card.stability).toBeLessThan(due([]).card.stability * 1.1);
  });
  it('asks the next day about something I was only just shown', () => {
    const shown = drill(main, t, 's').map((a) => ({ ...a, mode: 'learn' as const }));
    expect(new Progress([...shown, ...drill(main, t + 1000, 's')], t).memory(main, 8)!.due).toBe(t + 1000 + DAY);
  });
});

describe('review', () => {
  const t = Date.UTC(2026, 5, 10, 12), all = books.flatMap((b) => b.lines);
  it('visits every fading position, and leaves nothing due', () => {
    for (const lines of [all, all.filter((l) => l.level === 'beginner'), [main, punish]]) for (const runs of [1, 2]) {
      const done = lines.flatMap((l) => Array.from({ length: runs }, (_, i) => drill(l, t + i)).flat()), p = new Progress(done, t + 40 * DAY), q = reviewLines(all, p);
      expect(q.length).toBeGreaterThan(0); expect(new Set(q).size).toBe(q.length); expect(q.length).toBeLessThanOrEqual(lines.length);
      // Play it the way the app does.
      const saved = [...done]; let at = t + 40 * DAY;
      for (const l of q) {
        const b = bookOf(l), step = reducer(b); let s = begin(makeRun(b, l, new Progress(saved, at), 'r', true)); at += 60000;
        while (s.phase !== 'done') s = step(s, s.phase === 'opponent' ? { type: 'reply' } : s.phase === 'you' ? { type: 'play', uci: moveOf(l, s.ply), ms: 1, at } : { type: 'next' });
        saved.push(...s.attempts);
      }
      const after = new Progress(saved, at);
      expect(reviewLines(all, after)).toEqual([]); expect(lines.filter((l) => after.fading(l))).toEqual([]);
    }
  });
  it('asks only about lines I was taught, in short sessions, and is empty when nothing fades', () => {
    expect(reviewQueue(all, new Progress([]))).toEqual([]);
    expect(reviewQueue(all, new Progress(drill(main, t), t + 60000))).toEqual([]);
    const p = new Progress(all.flatMap((l) => drill(l, t)), t + 40 * DAY), q = reviewQueue(all, p);
    expect(q).toHaveLength(REVIEW); expect(q.some((id) => id.startsWith('caro'))).toBe(true);
    expect(reviewQueue([main, punish], new Progress(drill(main, t), t + 40 * DAY))).toEqual([main.id]);
  });
});

describe('a hidden mistake', () => {
  const p = new Progress([...drill(punish, 1), ...drill(punish, 2), ...drill(main, 1), ...drill(main, 2)], 3);
  const hidden = makeRun(book, punish, p, 's', true), normal = makeRun(book, main, p, 's', true);
  it('has the same title and start as a normal drill', () => {
    expect(hidden.title).toBe('Scotch Game'); expect(normal.title).toBe(hidden.title);
    expect(hidden.start).toBe(5); expect(normal.start).toBe(hidden.start);
  });
  it('starts from move 1 for every kind of line when the first moves are fading', () => {
    const late = new Progress(p.attempts, 400 * DAY);
    for (const l of [main, punish]) expect(makeRun(book, l, late, 's', true).start).toBe(0);
  });
  it('is described in the same neutral words', () => {
    for (const book of books) for (const l of book.lines.filter((x) => x.kind === 'punish')) {
      const step = reducer(book); let s = begin({ ...hidden, line: l, start: 0 });
      while (s.ply < punishPly(l)) s = step(s, s.phase === 'opponent' ? { type: 'reply' } : { type: 'play', uci: moveOf(l, s.ply), ms: 1, at: 1 });
      expect(s.revealed).toBe(false);
      expect(say(book, s).headline).toBe(narrate(fensOf(l)[s.ply - 1], l.moves[s.ply - 1]));
      expect(say(book, s).headline).not.toMatch(/mistake|punish|bad|weak|loose|free/i);
      expect(say(book, s).text).not.toMatch(/mistake|punish/i);
      expect(makeRun(book, l, new Progress([...drill(l, 1), ...drill(l, 2)], 3), 's', true).title).toBe(book.title);
    }
  });
  it('is named only after an answer', () => {
    let s = begin({ ...hidden, start: punishPly(punish) });
    expect(s.revealed).toBe(false);
    s = step(s, { type: 'play', uci: moveOf(punish, s.ply), ms: 1, at: 1 });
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
  it('never asks about a line I have not been taught', () => {
    expect(buildQueue(lines, new Progress([]))).toEqual([]);
    const two = [main, punish], p = new Progress(two.flatMap((l) => drill(l, 1)));
    for (let i = 0; i < 50; i++) { const q = buildQueue(lines, p); expect(q.length).toBeGreaterThan(1); for (const id of q) expect(p.taught(find((l) => l.id === id))).toBe(true); }
  });
});

describe('teaching', () => {
  const play = (run: Run): { attempts: Attempt[]; first: string; asked: string[] } => {
    const book = bookOf(run.line), step = reducer(book); let s = begin(run); const first = say(book, s).headline, asked: string[] = [];
    while (s.phase !== 'done') {
      if (s.phase === 'you') asked.push(say(book, s).headline);
      s = step(s, s.phase === 'opponent' ? { type: 'reply' } : s.phase === 'you' ? { type: 'play', uci: moveOf(run.line, s.ply), ms: 1, at: 1 } : { type: 'next' });
    }
    return { attempts: s.attempts, first, asked };
  };

  it('covers every line once, starting with how the opening starts', () => {
    for (const book of books) for (const level of levelsOf(book)) expect(pathOf(book, level).map((l) => l.id).sort()).toEqual(book.lines.filter((l) => l.level === level).map((l) => l.id).sort());
    expect(nextLesson(book, 'beginner', new Progress([]))!.moves).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'd4']);
    expect(nextLesson(books[1], 'core', new Progress([]))!.moves).toEqual(['e4', 'c6', 'd4', 'd5']);
  });
  it('goes down the usual line first, then comes back to each other choice', () => {
    expect(chapters(book, 'beginner').map((c) => c.title)).toEqual(['If Black plays 4...Nxd4', 'If Black plays 4...Bc5', 'If Black plays 4...Nf6', 'If Black plays 4...d6', 'If Black plays 4...Ne5', 'If Black skips 3...exd4']);
    expect(chapters(books[1], 'core').map((c) => c.title)).toEqual(['If White plays 3. e5', 'If White plays 3. exd5', 'If White plays 3. Nc3', 'If White plays 3. f3', 'If White skips 2. d4']);
    // The order follows real games: what people play most is taught first.
    for (const b of books) for (const level of levelsOf(b)) { const s = chapters(b, level).flatMap((c) => c.share ?? []); expect(s).toEqual([...s].sort((x, y) => y - x)); }
  });
  it.each(books.map((b) => [b.title, b] as const))('shows every move before asking for it, on the whole course: %s', (_, book) => {
    const done: Attempt[] = [];
    for (const level of levelsOf(book)) for (;;) {
      const p = new Progress(done), line = nextLesson(book, level, p);
      if (!line) break;
      const shown = lesson(book, line, p, 's', 'learn'), learn = play(shown);
      expect(learn.asked.every((h) => /^(Play|Castle|Punish) .+\.$/.test(h)), learn.asked.join(' | ')).toBe(true);
      const recall = lesson(book, line, p, 's', 'recall', shown.start);
      expect(recall.start).toBe(shown.start);
      // The moves before the start are ones I already know.
      const known = new Set([...done, ...learn.attempts].map((a) => a.key + a.played));
      for (let i = book.lines[0].side === 'white' ? 0 : 1; i < line.moves.length; i += 2) expect(known.has(fensOf(line)[i].split(' ').slice(0, 4).join(' ') + line.moves[i]), `${line.id} move ${i}`).toBe(true);
      if (line.kind === 'punish') expect(shown.start).toBeLessThanOrEqual(line.mistakePly!);
      done.push(...learn.attempts, ...play(recall).attempts);
      expect(new Progress(done).taught(line)).toBe(true);
    }
    expect(book.lines.every((l) => new Progress(done).taught(l))).toBe(true);
  });
  it('being shown a mistake does not count as solving it', () => {
    const p = new Progress([1, 2, 3].flatMap(() => play(lesson(book, punish, new Progress([]), 's', 'learn')).attempts));
    expect(p.taught(punish)).toBe(true); expect(p.solvedTwice(punish)).toBe(false);
  });
});
