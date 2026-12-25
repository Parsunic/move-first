/** The order lines are taught in: one branch at a time, always from a position I already know. */
import type { Book } from './book';
import type { Progress } from './progress';
import { numbered } from './facts';
import type { Intro, Run } from './trainer';
import type { Level, Line } from './types';

/** Half-moves every Scotch line shares: 1.e4 e5 2.Nf3 Nc6 3.d4. */
export const OPENING = 5;
/** Half-moves of the usual way on, 3...exd4 4.Nxd4. The big branches start here. */
export const TRUNK = 7;

const order = (l: Line) => Number(l.id.split('-').at(-1));
const shared = (a: Line, b: Line) => { let i = 0; while (i < a.moves.length && a.moves[i] === b.moves[i]) i++; return i; };
const mine = (l: Line) => l.moves.flatMap((_, i) => ((i % 2 === 0) === (l.side === 'white') ? [i] : []));

/** The first lesson: how the opening starts. It isn't one of the counted lines. */
export function startLine(book: Book): Line {
  const l = book.lines[0], first = l.moves.slice(0, OPENING);
  return { ...l, id: `${book.opening}-start`, kind: 'main', level: 'beginner', title: `How the ${book.title} starts`, trigger: numbered(OPENING - 1, first.at(-1)!), startPly: 0, moves: first,
    lesson: `This is the ${book.title}. You open the centre early, and every line in the course goes on from here.`, mistakePly: undefined, mark: undefined } as Line;
}
export const findLine = (book: Book, id: string) => (id === `${book.opening}-start` ? startLine(book) : book.lines.find((l) => l.id === id));

export interface Chapter { title: string; lines: Line[] }
/** Lines grouped by the opponent's choice. In each group a main line comes first, then the mistakes that leave it, last fork first. */
export function chapters(book: Book, level: Level): Chapter[] {
  const here = book.lines.filter((l) => l.level === level), trunk = book.lines[0].moves.slice(0, TRUNK);
  const follows = (l: Line) => trunk.every((m, i) => l.moves[i] === m);
  const groups = new Map<string, Line[]>();
  for (const l of here) { const k = follows(l) ? l.moves[TRUNK] : ''; groups.set(k, [...(groups.get(k) ?? []), l]); }
  const Foe = book.lines[0].side === 'white' ? 'Black' : 'White';
  const sort = (k: string, all: Line[]): Line[] => {
    const mains = all.filter((l) => l.kind === 'main').sort((a, b) => order(a) - order(b)), slips = all.filter((l) => l.kind === 'punish').sort((a, b) => b.mistakePly! - a.mistakePly! || order(a) - order(b));
    const fork = k ? TRUNK + 1 : OPENING, left = new Set(slips), out: Line[] = [];
    const home = (s: Line) => mains.reduce<Line | undefined>((best, m) => (shared(m, s) > (best ? shared(best, s) : fork) ? m : best), undefined);
    for (const m of mains) { out.push(m); for (const s of slips) if (home(s) === m) { out.push(s); left.delete(s); } }
    return [...out, ...[...left].sort((a, b) => order(a) - order(b))];
  };
  return [...groups].map(([k, all]) => ({ k, all, main: Math.min(...all.filter((l) => l.kind === 'main').map(order)) }))
    // The usual way on comes before other third moves, and branches with a main line before branches that are only mistakes.
    .sort((a, b) => Number(!a.k) - Number(!b.k) || (a.main === b.main ? 0 : a.main - b.main))
    .map(({ k, all }) => ({ title: k ? `If ${Foe} plays ${numbered(TRUNK, k)}` : `If ${Foe} skips ${numbered(OPENING, trunk[OPENING])}`, lines: sort(k, all) }));
}
export const pathOf = (book: Book, level: Level) => chapters(book, level).flatMap((c) => c.lines);

/** The next line to be taught at this level, or null when all of them have been. */
export function nextLesson(book: Book, level: Level, p: Progress): Line | null {
  const start = startLine(book);
  if (!p.taught(start) && !book.lines.some((l) => p.taught(l))) return start;
  return pathOf(book, level).find((l) => !p.taught(l)) ?? null;
}

/** Where a new line leaves what I already know, and how to say so. */
function fork(book: Book, line: Line, p: Progress): { start: number; intro: Intro } {
  const known = [startLine(book), ...book.lines].filter((l) => l.id !== line.id && p.taught(l));
  let near: Line | undefined, at = 0;
  for (const l of known) { const n = shared(l, line); if (n > at || (n === at && near && !near.moves[at])) { near = l; at = n; } }
  const Foe = line.side === 'white' ? 'Black' : 'White', now = line.moves[at] && numbered(at, line.moves[at]);
  if (!near || !mine(line).some((i) => i >= at)) return { start: 0, intro: { headline: line.title, text: 'I’ll show you each move and why it’s played. Then you try it from memory.' } };
  const move = Math.floor(at / 2) + 1, theirs = !mine(line).includes(at), slip = line.kind === 'punish' && at === line.mistakePly;
  if (line.kind === 'punish' && at > line.mistakePly!) return { start: line.mistakePly!, intro: { headline: `Back to move ${Math.floor(line.mistakePly! / 2) + 1}.`, text: `${Foe} makes the same mistake, ${numbered(line.mistakePly!, line.moves[line.mistakePly!])}, but then goes a different way.` } };
  const before = near.moves[at] && numbered(at, near.moves[at]);
  if (!before) return { start: at, intro: { headline: `Carry on from move ${move}.`, text: `You know the start. Now see what to do after ${now}.` } };
  if (!theirs) return { start: at, intro: { headline: `Another way to play move ${move}.`, text: `You know ${before}. This line plays ${now} instead.` } };
  return { start: at, intro: { headline: `Back to move ${move}.`, text: `You know what to do against ${before}. This time ${Foe} plays ${now}${slip ? ', which is a mistake' : ''}.` } };
}

export type Step = 'learn' | 'recall';
/** A lesson has two steps: I'm shown the line, then I play the same moves from memory. */
export function lesson(book: Book, line: Line, p: Progress, session: string, step: Step, from?: number): Run {
  const f = fork(book, line, p), start = from ?? f.start;
  const base = { line, session, start, title: line.kind === 'punish' ? `Punish ${line.trigger}` : line.id === `${book.opening}-start` ? book.title : line.title, ...(line.kind === 'punish' ? { stage: 'announced' as const } : {}) };
  if (step === 'learn') return { ...base, mode: 'learn', intro: line.id === `${book.opening}-start` ? { headline: line.title + '.', text: 'The first three moves are always the same. I’ll show you each one, then you try.' } : f.intro };
  return { ...base, mode: 'drill', intro: { headline: 'Now you try.', text: 'Play the same moves from memory. Tap Hint if you get stuck.' } };
}
