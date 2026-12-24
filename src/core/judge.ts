/** Decides what a move counts as. The rules are checked in order and the first match wins. */
import type { Book, BookMove } from './book';
import { keyOf } from './graph';
import type { Line } from './types';

export type Verdict = 'correct' | 'named' | 'accepted' | 'sound' | 'miss';
export interface Judgement { verdict: Verdict; wanted: string; move?: BookMove }

export const SOUND = 30;

export function judge(book: Book, line: Line, ply: number, fen: string, san: string): Judgement {
  const wanted = line.moves[ply];
  // 1. The move this line plays.
  if (san === wanted) return { verdict: 'correct', wanted };
  const pos = book.positions[keyOf(fen)], base = pos?.moves[san];
  if (!base) throw new Error(`No verdict for ${san} in ${fen}`);
  const move = { ...base, ...pos.versus?.[wanted]?.[san] };
  // 2. Another line's move, or a named opening.
  if (move.name || pos.reasons[san]) return { verdict: 'named', wanted, move };
  // 3. While punishing a mistake, anything that keeps the win.
  if (line.kind === 'punish' && ply > line.mistakePly!) {
    if (move.loss <= SOUND || move.sameGain || pos.best - move.loss >= pos.best * 0.7) return { verdict: 'accepted', wanted, move };
  }
  // 4. As good as the best move.
  if (move.loss <= SOUND) return { verdict: 'sound', wanted, move };
  // 5. A miss.
  return { verdict: 'miss', wanted, move };
}
