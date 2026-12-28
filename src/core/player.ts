/**
 * One person's opening habits, counted from their own public games.
 * Everything here is pure. Fetching lives in src/ui/lookup.ts.
 */
import { Chess } from 'chess.js';
import { keyOf } from './graph';
import type { Side } from './types';

export type Site = 'lichess' | 'chesscom';
export const SITES: { id: Site; name: string }[] = [{ id: 'chesscom', name: 'Chess.com' }, { id: 'lichess', name: 'Lichess' }];
/** One game by the player, with the side they had. */
export interface Played { side: Side; moves: string[] }
/** position -> how often this player chose each move there */
export type Habits = Map<string, Map<string, number>>;
export interface Player { name: string; site: Site; games: number; habits: Habits }

/** Free play stops at move 15, so nothing after that matters. */
const PLIES = 30;
const START = new Chess().fen();
const same = (a: unknown, b: string) => typeof a === 'string' && a.toLowerCase() === b.toLowerCase();

/** Lichess sends one game per line. Variants and games from a set position are left out. */
export function readLichess(text: string, name: string): Played[] {
  return text.split('\n').filter((l) => l.trim()).flatMap((l) => {
    const g = JSON.parse(l), side: Side | undefined = same(g.players?.white?.user?.name, name) ? 'white' : same(g.players?.black?.user?.name, name) ? 'black' : undefined;
    return side && g.variant === 'standard' && !g.initialFen && g.moves ? [{ side, moves: String(g.moves).split(' ').slice(0, PLIES) }] : [];
  });
}
/** Chess.com sends a month at a time, oldest first, with the moves as PGN. */
export function readChesscom(data: { games?: { rules?: string; pgn?: string; white?: { username?: string }; black?: { username?: string } }[] }, name: string): Played[] {
  return (data.games ?? []).flatMap((g) => {
    const side: Side | undefined = same(g.white?.username, name) ? 'white' : same(g.black?.username, name) ? 'black' : undefined;
    if (!side || g.rules !== 'chess' || !g.pgn || /^\[(SetUp|FEN) /m.test(g.pgn)) return [];
    const moves = g.pgn.replace(/^\[.*\]\s*$/gm, '').replace(/\{[^}]*\}/g, ' ').split(/\s+/).filter((t) => /^[KQRBNa-hO]/.test(t)).slice(0, PLIES);
    return moves.length ? [{ side, moves }] : [];
  }).reverse();
}

/** Adds one game to the counts. A move that isn't legal ends that game early. */
export function count(habits: Habits, { side, moves }: Played): void {
  const c = new Chess(START);
  for (const [i, move] of moves.entries()) {
    const key = keyOf(c.fen()); let san: string;
    try { san = c.move(move).san; } catch { return; }
    if ((i % 2 === 0) !== (side === 'white')) continue;
    const row = habits.get(key) ?? new Map<string, number>();
    habits.set(key, row.set(san, (row.get(san) ?? 0) + 1));
  }
}
/** A move this player has chosen here before, as often as they choose it. Nothing if they never had this position. */
export function habit(habits: Habits, fen: string, rng = Math.random): string | undefined {
  const row = [...(habits.get(keyOf(fen)) ?? [])];
  let r = rng() * row.reduce((s, [, n]) => s + n, 0);
  for (const [san, n] of row) { r -= n; if (r < 0) return san; }
  return row.at(-1)?.[0];
}
