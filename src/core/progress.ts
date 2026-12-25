/** Everything derived from the saved attempts. */
import type { Book } from './book';
import { keyOf } from './graph';
import { OPENING } from './path';
import { fensOf, punishPly, type Attempt, type Run } from './trainer';
import type { Level, Line } from './types';

const RIGHT = new Set(['correct', 'accepted']);
const day = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
export const LEVELS: Level[] = ['beginner', 'intermediate', 'advanced'];

export class Progress {
  private byPosition = new Map<string, Attempt[]>();
  constructor(readonly attempts: Attempt[]) {
    for (const a of attempts) {
      const k = a.key + '|' + a.wanted;
      this.byPosition.set(k, [...(this.byPosition.get(k) ?? []), a]);
    }
  }
  private at(line: Line, ply: number) { return this.byPosition.get(keyOf(fensOf(line)[ply]) + '|' + line.moves[ply]) ?? []; }
  private mine(line: Line) { return line.moves.flatMap((_, i) => ((i % 2 === 0) === (line.side === 'white') ? [i] : [])); }

  /** I have been shown the whole line, or have already played all of it right. Nothing else is ever asked. */
  taught(line: Line) {
    const all = this.mine(line);
    return this.at(line, all.at(-1)!).some((a) => a.mode === 'learn' && a.line === line.id)
      || all.every((p) => this.at(line, p).some((a) => a.mode === 'drill' && a.attempt === 1 && !a.hint && RIGHT.has(a.result)));
  }
  /** Answered right first time, without help, on two different days. */
  positionLearned(line: Line, ply: number) {
    const days = new Set(this.at(line, ply).filter((a) => a.mode === 'drill' && a.attempt === 1 && !a.hint && RIGHT.has(a.result)).map((a) => day(a.at)));
    return days.size >= 2;
  }
  learned(line: Line) { return this.mine(line).every((p) => this.positionLearned(line, p)); }
  /** The announced stage ends once the mistake has been punished twice in a row. */
  solvedTwice(line: Line) {
    const first = this.at(line, punishPly(line)).filter((a) => a.mode === 'drill' && a.attempt === 1 && a.line === line.id);
    return first.length >= 2 && first.slice(-2).every((a) => RIGHT.has(a.result) && !a.hint);
  }
  /** Lines with positions I get wrong come up more often. */
  weight(line: Line) {
    return 1 + this.mine(line).reduce((w, p) => { const recent = this.at(line, p).filter((a) => a.attempt === 1 && a.mode === 'drill').slice(-3); return w + recent.filter((a) => !RIGHT.has(a.result)).length; }, 0);
  }
  /** Drills skip the first three moves once I have played them right. The same for every kind of line. */
  start(line: Line) { return this.mine(line).filter((p) => p < OPENING).every((p) => this.at(line, p).some((a) => RIGHT.has(a.result))) ? OPENING : 0; }
  count(lines: Line[]) { return lines.filter((l) => this.learned(l)).length; }
  /** The next level, once 80% of this one is learned. */
  suggest(book: Book): Level | null {
    for (let i = 0; i < LEVELS.length - 1; i++) {
      const here = book.lines.filter((l) => l.level === LEVELS[i]), next = book.lines.filter((l) => l.level === LEVELS[i + 1]);
      if (this.count(here) >= here.length * 0.8 && this.count(next) < next.length * 0.8) return LEVELS[i + 1];
    }
    return null;
  }
}

const MISTAKES = 0.4, LENGTH = 8;
/** Line ids for a mixed drill of lines I have been taught: about 60% sound play and 40% mistakes, never the same order as last time. */
export function buildQueue(all: Line[], p: Progress, last: string[] = [], rng = Math.random): string[] {
  const lines = all.filter((l) => p.taught(l)), length = Math.min(LENGTH, lines.length * 2);
  const make = () => {
    const out: Line[] = [];
    for (let i = 0; i < length; i++) {
      const kind = rng() < MISTAKES ? 'punish' : 'main';
      const rest = lines.filter((l) => l !== out.at(-1)), same = rest.filter((l) => l.kind === kind), free = same.length ? same : rest;
      const unused = free.filter((l) => !out.includes(l)), pool = unused.length ? unused : free;
      if (!pool.length) continue;
      let r = rng() * pool.reduce((s, l) => s + p.weight(l), 0);
      const pick = pool.find((l) => (r -= p.weight(l)) < 0) ?? pool.at(-1)!;
      out.push(pick);
    }
    return out.map((l) => l.id);
  };
  let q = make();
  for (let i = 0; i < 20 && q.join() === last.join(); i++) q = make();
  return q;
}

/** How a line I have been taught is trained next. `mixed` is a practice session, where a known mistake stays hidden. */
export function makeRun(book: Book, line: Line, p: Progress, session: string, mixed: boolean): Run {
  const base = { line, session };
  if (line.kind === 'punish') {
    if (mixed && p.solvedTwice(line)) return { ...base, mode: 'drill', stage: 'hidden', start: p.start(line), title: book.title };
    return { ...base, mode: 'drill', stage: 'announced', start: line.mistakePly!, title: `Punish ${line.trigger}` };
  }
  return { ...base, mode: 'drill', start: p.start(line), title: mixed ? book.title : line.title };
}
