import { Chess } from 'chess.js';
import type { Level, Line, Side } from './types';

/** Positions are keyed by the first four FEN fields, so transpositions share progress. */
export const keyOf = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

export interface Preferred { san: string; lines: string[]; levels: Level[] }
export interface Node { key: string; fen: string; side: Side; ply: number; preferred: Preferred[] }

/** Every position where it is the learner's move, with the move each line wants there. */
export class Graph {
  readonly nodes = new Map<string, Node>();
  /** line id -> FEN before each ply, plus the final position */
  readonly fens = new Map<string, string[]>();
  readonly lines: Map<string, Line>;

  constructor(lines: Line[]) {
    this.lines = new Map(lines.map((l) => [l.id, l]));
    for (const line of lines) {
      const chess = new Chess();
      const fens = [chess.fen()];
      line.moves.forEach((san, ply) => {
        const fen = chess.fen();
        if (chess.turn() === line.side[0]) this.add(line, fen, ply, san);
        let made;
        try { made = chess.move(san); } catch { made = null; }
        if (!made || made.san !== san) throw new Error(`${line.id}: illegal move ${san} at ply ${ply}`);
        fens.push(chess.fen());
      });
      this.fens.set(line.id, fens);
    }
  }

  private add(line: Line, fen: string, ply: number, san: string) {
    const key = keyOf(fen);
    let node = this.nodes.get(key);
    if (!node) this.nodes.set(key, (node = { key, fen, side: line.side, ply, preferred: [] }));
    let p = node.preferred.find((x) => x.san === san);
    if (!p) node.preferred.push((p = { san, lines: [], levels: [] }));
    if (!p.lines.includes(line.id)) p.lines.push(line.id);
    if (!p.levels.includes(line.level)) p.levels.push(line.level);
  }

  /** Keys of the learner's own positions in a line, in order. */
  myPositions(line: Line) {
    const fens = this.fens.get(line.id)!;
    return line.moves.flatMap((_, ply) => (fens[ply].split(' ')[1] === line.side[0] ? [{ ply, key: keyOf(fens[ply]) }] : []));
  }
}

/** The ply of the move named in `trigger`, e.g. "5...Nf6" is 9 and "5.Nxc6 Qf6" is also 9. */
export const triggerPly = (line: Line) => {
  const [first, second] = line.trigger.split(' ');
  const n = parseInt(first, 10);
  return (n - 1) * 2 + (first.includes('...') || second ? 1 : 0);
};
