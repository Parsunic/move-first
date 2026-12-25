/** Everything derived from the saved attempts. */
import type { Book } from './book';
import { keyOf } from './graph';
import { mastery, remember, type Memory } from './memory';
import { OPENINGS } from './openings';
import { fensOf, punishPly, type Attempt, type Run } from './trainer';
import { nameOf, type Level, type Line } from './types';

const RIGHT = new Set(['correct', 'accepted']);
const day = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
export const LEVELS: Level[] = ['beginner', 'intermediate', 'advanced'];
/** An opening without these levels has one list, called core. */
export const levelsOf = (book: Book): Level[] => { const l = LEVELS.filter((x) => book.lines.some((y) => y.level === x)); return l.length ? l : ['core']; };
export const levelIn = (book: Book, level: Level): Level => (levelsOf(book).includes(level) ? level : levelsOf(book)[0]);
export type Status = 'New' | 'Learning' | 'Learned' | 'Fading';

export class Progress {
  private byPosition = new Map<string, Attempt[]>();
  private memories = new Map<string, Memory | null>();
  constructor(readonly attempts: Attempt[], readonly now = Date.now()) {
    for (const a of attempts) {
      const k = a.key + '|' + a.wanted, here = this.byPosition.get(k);
      if (here) here.push(a); else this.byPosition.set(k, [a]);
    }
  }
  /** What I learn is a position and its move, so lines that share one share its memory. */
  id(line: Line, ply: number) { return keyOf(fensOf(line)[ply]) + '|' + line.moves[ply]; }
  private at(line: Line, ply: number) { return this.byPosition.get(this.id(line, ply)) ?? []; }
  memory(line: Line, ply: number): Memory | null {
    const id = this.id(line, ply);
    if (!this.memories.has(id)) this.memories.set(id, remember(this.byPosition.get(id) ?? []));
    return this.memories.get(id)!;
  }
  due(line: Line, ply: number) { const m = this.memory(line, ply); return !m || m.due <= this.now; }
  /** My moves that belong to this line, past the ones the whole opening shares. */
  private own(line: Line) { const all = this.mine(line), rest = all.filter((p) => p >= OPENINGS[line.opening].shared); return rest.length ? rest : all; }
  fading(line: Line) { return this.taught(line) && this.own(line).some((p) => this.due(line, p)); }
  /** A line is as strong as the move I know least. */
  mastery(line: Line) { return this.taught(line) ? Math.min(...this.own(line).map((p) => mastery(this.memory(line, p), this.now))) : 0; }
  status(line: Line): Status { return !this.taught(line) ? 'New' : this.fading(line) ? 'Fading' : this.everLearned(line) ? 'Learned' : 'Learning'; }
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
  everLearned(line: Line) { return this.mine(line).every((p) => this.positionLearned(line, p)); }
  /** Learned lines fade, and count again after a review. */
  learned(line: Line) { return this.everLearned(line) && !this.fading(line); }
  /** The announced stage ends once the mistake has been punished twice in a row. */
  solvedTwice(line: Line) {
    const first = this.at(line, punishPly(line)).filter((a) => a.mode === 'drill' && a.attempt === 1 && a.line === line.id);
    return first.length >= 2 && first.slice(-2).every((a) => RIGHT.has(a.result) && !a.hint);
  }
  /** Lines with positions I get wrong come up more often. */
  weight(line: Line) {
    return 1 + this.mine(line).reduce((w, p) => { const recent = this.at(line, p).filter((a) => a.attempt === 1 && a.mode === 'drill').slice(-3); return w + recent.filter((a) => !RIGHT.has(a.result)).length; }, 0);
  }
  /** Drills skip the moves every line shares while I remember them and got them right last time. The same for every kind of line. */
  start(line: Line) {
    const { shared } = OPENINGS[line.opening];
    return this.mine(line).filter((p) => p < shared).every((p) => RIGHT.has(this.at(line, p).findLast((a) => a.attempt === 1)?.result ?? 'miss') && !this.due(line, p)) ? shared : 0;
  }
  /** Due positions that training this line would ask about. */
  dueIn(line: Line) {
    const from = this.start(line);
    return this.mine(line).filter((p) => p >= from && this.due(line, p)).map((p) => this.id(line, p));
  }
  dueBefore(line: Line, ply: number) { return this.mine(line).some((p) => p >= this.start(line) && p < ply && this.due(line, p)); }
  /** Positions I have missed, most often first. */
  missed(lines: Line[]): { line: Line; ply: number; misses: number; tries: number }[] {
    const seen = new Set<string>(), out = [];
    for (const line of lines) for (const ply of this.mine(line)) {
      const id = this.id(line, ply);
      if (seen.has(id)) continue;
      seen.add(id);
      const first = this.at(line, ply).filter((a) => a.mode === 'drill' && a.attempt === 1), misses = first.filter((a) => a.result === 'miss' || a.result === 'shown').length;
      if (misses) out.push({ line, ply, misses, tries: first.length });
    }
    return out.sort((a, b) => b.misses - a.misses || b.misses / b.tries - a.misses / a.tries);
  }
  count(lines: Line[]) { return lines.filter((l) => this.learned(l)).length; }
  /** The next level, once 80% of this one is learned. */
  suggest(book: Book): Level | null {
    const known = (lines: Line[]) => lines.filter((l) => this.everLearned(l)).length; // fading doesn't take the advice back
    for (let i = 0; i < LEVELS.length - 1; i++) {
      const here = book.lines.filter((l) => l.level === LEVELS[i]), next = book.lines.filter((l) => l.level === LEVELS[i + 1]);
      if (known(here) >= here.length * 0.8 && known(next) < next.length * 0.8) return LEVELS[i + 1];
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

/** The fewest lines that visit every due position, keeping close to 40% mistakes. */
export function reviewLines(all: Line[], p: Progress): Line[] {
  const left = new Map(all.filter((l) => p.taught(l)).map((l) => [l, p.dueIn(l)])), done = new Set<string>(), out: Line[] = [];
  for (;;) {
    let best: Line | undefined, top = 0;
    const bad = out.filter((l) => l.kind === 'punish').length, kind = bad < MISTAKES * (out.length + 1) - 0.5 ? 'punish' : 'main';
    for (const [l, ids] of left) {
      const n = ids.filter((id) => !done.has(id)).length;
      if (!n) { left.delete(l); continue; }
      const score = n + (l.kind === kind ? 1.5 : 0);
      if (score > top) { best = l; top = score; }
    }
    if (!best) return out;
    out.push(best); left.get(best)!.forEach((id) => done.add(id)); left.delete(best);
  }
}
export const REVIEW = 10;
/** One review session: the due lines, shuffled so neither the opening nor the branch can be guessed. */
export function reviewQueue(all: Line[], p: Progress, rng = Math.random): string[] {
  const q = reviewLines(all, p).slice(0, REVIEW).map((l) => l.id);
  for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
  return q;
}

/** How a line I have been taught is trained next. `mixed` is a practice session, where a known mistake stays hidden. */
export function makeRun(book: Book, line: Line, p: Progress, session: string, mixed: boolean): Run {
  const base = { line, session };
  if (line.kind === 'punish') {
    if (mixed && p.solvedTwice(line)) return { ...base, mode: 'drill', stage: 'hidden', start: p.start(line), title: book.title };
    return { ...base, mode: 'drill', stage: 'announced', start: mixed && p.dueBefore(line, line.mistakePly!) ? p.start(line) : line.mistakePly!, title: nameOf(line) };
  }
  return { ...base, mode: 'drill', start: p.start(line), title: mixed ? book.title : nameOf(line) };
}
