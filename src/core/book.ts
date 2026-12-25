/** The built data for one opening: verdicts and explanations for every legal move in every trained position. */
import type { Line } from './types';

export interface BookMove {
  /** centipawns lost against the best move */
  loss: number;
  category: string;
  headline: string;
  text: string;
  /** refutation in UCI, starting with the opponent's reply */
  line?: string[];
  /** arrows as from+to */
  arrows?: string[];
  /** set for a known opening or another line's move: never a miss */
  name?: string;
  /** wins at least as much material as the best move */
  sameGain?: boolean;
}
export interface BookPosition {
  fen: string;
  /** score of the best move from the mover's side */
  best: number;
  /** repertoire move -> why it is played */
  reasons: Record<string, string>;
  /** every legal move that isn't the only repertoire move */
  moves: Record<string, BookMove>;
  /** overrides when a particular repertoire move is wanted: wanted -> move -> text */
  versus?: Record<string, Record<string, Pick<BookMove, 'headline' | 'text' | 'name'>>>;
}
export interface PunishNote { why: string; exploit: string }
export interface Book {
  opening: string;
  title: string;
  lines: Line[];
  positions: Record<string, BookPosition>;
  punish: Record<string, PunishNote>;
  /** how often amateurs play each move where the big branches start, in percent */
  replies: Record<string, number>;
}
