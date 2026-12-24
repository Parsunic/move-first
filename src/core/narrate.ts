/**
 * One plain sentence about the opponent's last move. It never says whether the move is good:
 * the same words are used for sound moves and for mistakes, so a hidden mistake can't leak.
 */
import { Chess } from 'chess.js';
import { Board, guards, NAME, VALUE, exchange } from './facts';

export function narrate(fen: string, san: string): string {
  const c = new Chess(fen);
  const m = c.move(san), me = m.color === 'w' ? 'b' : 'w', Foe = m.color === 'w' ? 'White' : 'Black';
  const b = new Board(m.after), noun = NAME[m.piece];
  if (m.san.startsWith('O-O')) return `${Foe} castles.`;
  if (m.captured) return `${Foe} takes your ${NAME[m.captured]}${m.san.includes('+') ? ' with check' : ''}.`;
  if (m.san.includes('+')) return `${Foe} gives check.`;
  const aimed = b.pieces(me).filter((p) => p.type !== 'k' && guards(b, p.square, m.color).includes(m.to)).filter((p) => VALUE[p.type] > VALUE[m.piece] || exchange(b, p.square, m.color) > 0).sort((x, y) => VALUE[y.type] - VALUE[x.type]);
  if (aimed.length) return `${Foe} attacks your ${NAME[aimed[0].type]}.`;
  if (m.piece === 'p') return 'de'.includes(m.to[0]) ? `${Foe} moves a centre pawn.` : `${Foe} pushes the ${m.to[0]}-pawn.`;
  const home = m.from[1] === (m.color === 'w' ? '1' : '8');
  if (home && (m.piece === 'n' || m.piece === 'b')) return `${Foe} brings out a ${noun}.`;
  return `${Foe} moves the ${noun}${m.piece === 'n' || m.piece === 'b' ? ' again' : ''}.`;
}
