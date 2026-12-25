/** One line being trained, as a pure state machine. The interface only draws it and sends actions. */
import { Chess } from 'chess.js';
import type { Book, BookMove } from './book';
import { judge, type Verdict } from './judge';
import { keyOf } from './graph';
import { narrate } from './narrate';
import { nameOf, type Line } from './types';

export type Mode = 'learn' | 'drill';
export type Stage = 'announced' | 'hidden';
export interface Words { headline: string; text: string }
/** Said before the first move: where we are and what happens next. */
export type Intro = Words;
export interface Run { line: Line; mode: Mode; stage?: Stage; start: number; title: string; session: string; intro?: Intro }

/** Everything phase 2 needs to set a first schedule. */
export interface Attempt {
  key: string;
  line: string;
  ply: number;
  wanted: string;
  played: string;
  result: Verdict | 'shown';
  /** 1 for the first answer at this position in this run */
  attempt: number;
  hint: boolean;
  mode: Mode;
  stage?: Stage;
  ms: number;
  at: number;
  session: string;
}

export type Phase = 'intro' | 'opponent' | 'you' | 'feedback' | 'solved' | 'done';
export interface Tried { san: string; uci: string; fen: string; verdict: Verdict; move?: BookMove }
export interface State {
  run: Run;
  /** half-moves of the line already on the board */
  ply: number;
  phase: Phase;
  tried?: Tried;
  /** answers given at this position */
  answers: number;
  hint: boolean;
  shown: boolean;
  /** the opponent's mistake may be named now */
  revealed: boolean;
  /** solved without a miss or help */
  clean: boolean;
  attempts: Attempt[];
}
export type Action =
  | { type: 'reply' }
  | { type: 'play'; uci: string; ms: number; at: number }
  | { type: 'hint' }
  | { type: 'show'; ms: number; at: number }
  | { type: 'retry' }
  | { type: 'next' };

const fens = new Map<string, string[]>();
export const fensOf = (line: Line): string[] => {
  let f = fens.get(line.id);
  if (!f) { const c = new Chess(); f = [c.fen()]; for (const m of line.moves) { c.move(m); f.push(c.fen()); } fens.set(line.id, f); }
  return f;
};
const ucis = new Map<string, string[]>();
/** The line's moves as from+to. */
export const uciOf = (line: Line): string[] => {
  let u = ucis.get(line.id);
  if (!u) { const c = new Chess(); u = line.moves.map((m) => { const x = c.move(m); return x.from + x.to; }); ucis.set(line.id, u); }
  return u;
};
export const fenAt = (s: State) => fensOf(s.run.line)[s.ply];
const mine = (line: Line, ply: number) => (ply % 2 === 0) === (line.side === 'white');
/** My first position after the opponent's mistake. */
export const punishPly = (line: Line) => (line.kind === 'punish' ? line.mistakePly! + 1 : -1);

const at = (s: State, ply: number): State => ({
  ...s, ply, tried: undefined, answers: 0, hint: false, shown: false, clean: true,
  phase: ply >= s.run.line.moves.length ? 'done' : mine(s.run.line, ply) ? 'you' : 'opponent',
});
export const begin = (run: Run): State => {
  const s = at({ run, ply: 0, phase: 'you', answers: 0, hint: false, shown: false, revealed: run.stage === 'announced', clean: true, attempts: [] }, run.start);
  return run.intro ? { ...s, phase: 'intro' } : s;
};

/** After my move is on the board: pause to explain a punished mistake, otherwise carry on. */
const advance = (s: State): State => (s.ply === punishPly(s.run.line) ? { ...s, ply: s.ply + 1, phase: 'solved', revealed: true, tried: undefined } : at(s, s.ply + 1));

export const reducer = (book: Book) => function step(s: State, a: Action): State {
  const { line } = s.run;
  const log = (played: string, result: Attempt['result'], x: { ms: number; at: number }): Attempt[] => [...s.attempts, {
    key: keyOf(fenAt(s)), line: line.id, ply: s.ply, wanted: line.moves[s.ply], played, result, attempt: s.answers + 1, hint: s.hint || s.shown, mode: s.run.mode,
    ...(line.kind === 'punish' && s.ply === punishPly(line) && s.run.stage ? { stage: s.run.stage } : {}), ms: Math.round(x.ms), at: x.at, session: s.run.session,
  }];
  switch (a.type) {
    case 'reply': return s.phase === 'opponent' ? at(s, s.ply + 1) : s;
    case 'play': {
      if (s.phase !== 'you') return s;
      const c = new Chess(fenAt(s));
      let m;
      try { m = c.move({ from: a.uci.slice(0, 2), to: a.uci.slice(2, 4), promotion: a.uci[4] ?? 'q' }); } catch { return s; }
      const j = judge(book, line, s.ply, fenAt(s), m.san), attempts = log(m.san, j.verdict, a), answers = s.answers + 1;
      if (j.verdict === 'correct') return advance({ ...s, attempts, answers, clean: s.clean && !s.hint && !s.shown });
      return { ...s, attempts, answers, phase: 'feedback', clean: s.clean && j.verdict !== 'miss', revealed: s.revealed || (j.verdict !== 'named' && s.ply === punishPly(line)), tried: { san: m.san, uci: m.from + m.to, fen: m.after, verdict: j.verdict, move: j.move } };
    }
    case 'hint': return s.phase === 'you' ? { ...s, hint: true } : s;
    case 'show': {
      const base = s.phase === 'feedback' ? { ...s, phase: 'you' as const, tried: undefined } : s;
      return base.phase !== 'you' || base.shown ? base : { ...base, shown: true, clean: false, attempts: log('', 'shown', a), answers: s.answers + 1 };
    }
    case 'retry': return s.phase === 'feedback' && s.tried!.verdict !== 'accepted' ? { ...s, phase: 'you', tried: undefined } : s;
    case 'next':
      if (s.phase === 'intro') return at(s, s.ply);
      if (s.phase === 'solved') return at(s, s.ply);
      return s.phase === 'feedback' && s.tried!.verdict === 'accepted' ? advance(s) : s;
  }
};

/* ---- what to say ---- */
const reason = (book: Book, line: Line, ply: number) => book.positions[keyOf(fensOf(line)[ply])]?.reasons[line.moves[ply]] ?? '';

export function say(book: Book, s: State): Words {
  const { line, mode, stage } = s.run, wanted = line.moves[s.ply], punished = punishPly(line);
  const bad = punished > 0 ? line.moves[punished - 1] : '';
  const Me = line.side === 'white' ? 'White' : 'Black', Foe = line.side === 'white' ? 'Black' : 'White';
  const lastMine = s.ply - (mine(line, s.ply) ? 2 : 1);
  const lastReason = lastMine >= 0 ? reason(book, line, lastMine) : '';
  if (s.phase === 'intro') return s.run.intro!;
  if (s.phase === 'done') return { headline: line.id.endsWith('-start') ? 'That is how it starts.' : `That was ${line.nick ? '' : 'the '}${nameOf(line)}.`, text: line.lesson };
  if (s.phase === 'solved') {
    const n = book.punish[line.id];
    return { headline: !s.clean ? `That's the punishment.` : stage === 'hidden' ? `You found it. ${bad} was a mistake.` : `That punishes ${bad}.`, text: `${n.why} ${n.exploit}` };
  }
  if (s.phase === 'feedback') {
    const t = s.tried!;
    if (t.verdict === 'accepted') return { headline: `${t.san} works too.`, text: `This line plays ${wanted}. ${reason(book, line, s.ply)}` };
    return { headline: t.move!.headline, text: t.move!.text };
  }
  if (s.phase === 'you' && (mode === 'learn' || s.shown)) return { headline: s.ply === punished && s.revealed ? `Punish ${bad} with ${wanted}.` : wanted.startsWith('O-O') ? `Castle with ${wanted}.` : `Play ${wanted}.`, text: reason(book, line, s.ply) };
  if (s.phase === 'you' && s.ply === punished && s.revealed) return { headline: `${bad} is a mistake. Punish it.`, text: 'Look at what it left behind, then find the move that uses it.' };
  if (s.ply === 0) return { headline: `You have ${Me}.`, text: 'Start the game.' };
  if (s.phase === 'opponent') return { headline: `${Foe} to move.`, text: lastReason };
  return { headline: narrate(fensOf(line)[s.ply - 1], line.moves[s.ply - 1]), text: lastReason };
}
