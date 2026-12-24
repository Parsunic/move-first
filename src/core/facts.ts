/**
 * Board facts used to explain moves: attackers, defenders, exchanges, what is hanging.
 * A pinned piece never counts as an attacker or a defender. This has its own small board
 * because it runs thousands of exchanges. It needs no engine and no DOM, so the same code
 * can explain moves in positions nobody has prepared.
 */
export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Sq = string;
export interface Placed { square: Sq; type: PieceType; color: Color }

export const VALUE: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const NAME: Record<PieceType, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
export const FILES = 'abcdefgh';

const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], LINE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const JUMP = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const idx = (s: Sq) => (s.charCodeAt(1) - 49) * 8 + s.charCodeAt(0) - 97;
const name = (i: number): Sq => FILES[i & 7] + ((i >> 3) + 1);

export class Board {
  cells: (Placed | null)[] = Array(64).fill(null);
  turn: Color; castling: string; ply: number;
  constructor(readonly fen: string) {
    const [rows, turn, castling, , , full] = fen.split(' ');
    rows.split('/').forEach((row, r) => {
      let f = 0;
      for (const ch of row) {
        if (ch > '0' && ch < '9') { f += +ch; continue; }
        const i = (7 - r) * 8 + f++;
        this.cells[i] = { square: name(i), type: ch.toLowerCase() as PieceType, color: ch < 'a' ? 'w' : 'b' };
      }
    });
    this.turn = turn as Color; this.castling = castling;
    this.ply = (Number(full ?? 1) - 1) * 2 + (turn === 'b' ? 1 : 0);
  }
  get(s: Sq) { return this.cells[idx(s)]; }
  pieces(color?: Color) { return this.cells.filter((p): p is Placed => !!p && (!color || p.color === color)); }
  king(color: Color) { return this.cells.find((p) => p?.type === 'k' && p.color === color)!.square; }
  /** Squares of `color`'s pieces that bear on `s`, pins ignored. */
  attackers(s: Sq, color: Color): Sq[] {
    const out: Sq[] = [], i = idx(s), f = i & 7, r = i >> 3;
    const at = (x: number, y: number) => (x < 0 || x > 7 || y < 0 || y > 7 ? undefined : this.cells[y * 8 + x]);
    const is = (p: Placed | null | undefined, ...t: PieceType[]) => p && p.color === color && t.includes(p.type);
    for (const [dx, dy] of JUMP) { const p = at(f + dx, r + dy); if (is(p, 'n')) out.push(p!.square); }
    const back = color === 'w' ? -1 : 1;
    for (const dx of [-1, 1]) { const p = at(f + dx, r + back); if (is(p, 'p')) out.push(p!.square); }
    for (const [dirs, t] of [[DIAG, 'b'], [LINE, 'r']] as const) for (const [dx, dy] of dirs) {
      for (let n = 1; n < 8; n++) {
        const p = at(f + dx * n, r + dy * n);
        if (p === undefined) break;
        if (!p) continue;
        if (is(p, t, 'q') || (n === 1 && is(p, 'k'))) out.push(p.square);
        break;
      }
    }
    return out;
  }
  inCheck(color: Color) { return this.attackers(this.king(color), other(color)).length > 0; }
  /** Moves whatever is on `from` to `to` on a copy. */
  shift(from: Sq, to: Sq): Board {
    const b: Board = Object.create(Board.prototype); Object.assign(b, this); b.cells = this.cells.slice();
    const p = b.cells[idx(from)]!; b.cells[idx(from)] = null;
    b.cells[idx(to)] = { ...p, square: to, type: p.type === 'p' && (to[1] === '1' || to[1] === '8') ? 'q' : p.type };
    b.turn = other(p.color);
    return b;
  }
}

/** Material balance in points from `me`'s side. */
export const balance = (b: Board, me: Color) => b.pieces().reduce((s, p) => s + (p.type === 'k' ? 0 : (p.color === me ? 1 : -1) * VALUE[p.type]), 0);

/** `side`'s pieces that can legally capture on `s`, cheapest first. */
export const takers = (b: Board, s: Sq, side: Color) => b.attackers(s, side).filter((from) => !b.shift(from, s).inCheck(side)).sort((x, y) => VALUE[b.get(x)!.type] - VALUE[b.get(y)!.type]);

/** Points `side` wins by starting an exchange on `s`, with both sides free to stop. */
export function exchange(b: Board, s: Sq, side: Color): number {
  const victim = b.get(s);
  if (!victim || victim.color === side || victim.type === 'k') return 0;
  const from = takers(b, s, side)[0];
  if (!from) return 0;
  const next = b.shift(from, s), promo = next.get(s)!.type !== b.get(from)!.type ? 8 : 0;
  return Math.max(0, VALUE[victim.type] + promo - exchange(next, s, other(side)));
}
export function bestExchange(b: Board, side: Color): { gain: number; square: Sq | null } {
  const best = { gain: 0, square: null as Sq | null };
  for (const p of b.pieces(other(side))) { const gain = p.type === 'k' ? 0 : exchange(b, p.square, side); if (gain > best.gain) { best.gain = gain; best.square = p.square; } }
  return best;
}
/** Material for `me` once the best exchange on the board has been played out. */
export const settled = (b: Board, me: Color) => balance(b, me) + (b.turn === me ? 1 : -1) * bestExchange(b, b.turn).gain;

/** Squares of `color`'s pieces that attack or defend `s`. A piece pinned to its king doesn't count. */
export const guards = (b: Board, s: Sq, color: Color): Sq[] => {
  const checked = b.inCheck(color);
  return b.attackers(s, color).filter((from) => { const n = b.shift(from, s); return b.get(from)!.type === 'k' ? !n.inCheck(color) : checked || !n.inCheck(color); });
};

/** Pieces of `color` that lose material if the other side may capture now. */
export const hanging = (b: Board, color: Color) => b.pieces(color).filter((p) => p.type !== 'k').map((p) => ({ ...p, loss: exchange(b, p.square, other(color)) })).filter((p) => p.loss > 0).sort((x, y) => y.loss - x.loss);

const BACK = 'rnbqkbnr';
export const isHome = (s: Sq, type: PieceType, color: Color) => s[1] === (color === 'w' ? '1' : '8') && BACK[FILES.indexOf(s[0])] === type;
/** Knights and bishops still on their starting squares. */
export const undeveloped = (b: Board, color: Color) => b.pieces(color).filter((p) => (p.type === 'n' || p.type === 'b') && isHome(p.square, p.type, color));
export const rights = (b: Board, color: Color) => ({ k: b.castling.includes(color === 'w' ? 'K' : 'k'), q: b.castling.includes(color === 'w' ? 'Q' : 'q') });
export const canCastle = (b: Board, color: Color) => { const r = rights(b, color); return r.k || r.q; };
export const hasCastled = (b: Board, color: Color) => { const k = b.king(color); return !canCastle(b, color) && 'abcgh'.includes(k[0]) && k[1] === (color === 'w' ? '1' : '8'); };
/** "5...Bxd4" or "6. Nc3" */
export const numbered = (ply: number, san: string) => `${Math.floor(ply / 2) + 1}${ply % 2 ? '...' : '. '}${san}`;
/** How many squares a piece can go to, pins ignored. */
export const mobility = (b: Board, s: Sq) => {
  const p = b.get(s)!; let n = 0;
  for (let i = 0; i < 64; i++) { const c = b.cells[i]; if (!(c && c.color === p.color) && b.attackers(name(i), p.color).includes(s)) n++; }
  return n;
};
