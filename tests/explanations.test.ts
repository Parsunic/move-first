/**
 * Reads the finished sentences and checks each claim again with chess.js, independently of the
 * code that wrote them.
 */
import { Chess, type Color, type Square } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { exchange, Board } from '../src/core/facts';
import { explain, LONGEST } from '../src/core/explain';
import { verdict } from '../src/core/play';
import { book, books, ponziani } from './helpers';
import free from './free-play.json';

const TYPE: Record<string, string> = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };
const COUNT = ['not at all', 'once', 'twice', 'three times', 'four times', 'five times'];
/** Slips from simulated free play games, in positions nobody prepared. */
const unprepared = free.map((x) => {
  const c = new Chess(), fens = [c.fen()]; for (const m of x.moves) { c.move(m); fens.push(c.fen()); }
  const { uci } = x.move, san = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san, s = verdict(fens, x.moves, x.move, x.best, x.before).slip!;
  return { fen: x.fen, san, m: { loss: x.best.cp - x.move.cp, category: '', name: undefined as string | undefined, headline: s.headline, text: s.text.replace(/ \d+\.(\.\.| )\S+ was better\.$/, ''), line: s.line, arrows: s.arrows } };
});
const all = [...unprepared, ...books.flatMap((b) => Object.values(b.positions)).flatMap((p) => Object.entries(p.moves).map(([san, m]) => ({ fen: p.fen, san, m: { ...m, category: m.category as string } })))];
const failures = (check: (x: (typeof all)[number]) => string | false | undefined) => all.flatMap((x) => { const f = check(x); return f ? [`${x.fen} ${x.san}: ${f} :: ${x.m.headline} ${x.m.text}`] : []; }).slice(0, 12);
/** Legal captures on a square, as if it were `color`'s turn. Pins count. */
const strikers = (fen: string, sq: string, color: Color) => {
  const c = new Chess(fen);
  return c.attackers(sq as Square, color).filter((from) => {
    const king = c.board().flat().find((p) => p?.type === 'k' && p.color === color)!.square;
    if (from === king) { const n = new Chess(fen); const v = n.get(sq as Square); n.remove(sq as Square); n.remove(king); void v; return !n.isAttacked(sq as Square, color === 'w' ? 'b' : 'w'); }
    const n = new Chess(fen), man = n.get(from)!; n.remove(from); n.remove(sq as Square); n.put(man, sq as Square);
    const foe = color === 'w' ? 'b' : 'w';
    return !n.isAttacked(king, foe) || c.isAttacked(king, foe);
  });
};

describe('coverage', () => {
  it('explains every legal move in every trained position', () => {
    for (const [key, p] of books.flatMap((b) => Object.entries(b.positions))) {
      const legal = new Chess(p.fen).moves(), told = new Set([...Object.keys(p.moves), ...Object.keys(p.reasons)]);
      expect(legal.filter((m) => !told.has(m)), key).toEqual([]);
    }
  });
  it('is specific and at most 40 words', () => {
    expect(failures(({ san, m }) => (m.text.split(/\s+/).length > 40 ? 'too long' : !m.headline.includes(san) ? 'headline without the move' : m.text.length < 20 ? 'too short' : /undefined|NaN|\bnull\b|  /.test(m.headline + m.text) ? 'broken text' : /not the best move/i.test(m.text) && 'vague'))).toEqual([]);
  });
  it('has a legal refutation and legal arrows', () => {
    expect(failures(({ fen, san, m }) => {
      const c = new Chess(fen); c.move(san);
      const after = c.fen();
      try { for (const u of m.line ?? []) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return 'illegal refutation'; }
      const states = [after]; const d = new Chess(after); for (const u of m.line ?? []) { d.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); states.push(d.fen()); }
      return (m.arrows ?? []).some((a) => a.length !== 4 || !states.some((f) => new Chess(f).get(a.slice(0, 2) as Square))) && 'arrow from nowhere';
    })).toEqual([]);
  });
});

describe('every claim, checked against the position', () => {
  it('counts of attackers and defenders are right, without pinned pieces', () => {
    expect(failures(({ fen, san, m }) => {
      const c = new Chess(fen), me = c.turn(), foe = me === 'w' ? 'b' : 'w'; c.move(san);
      const a = m.text.match(/(?:Black|White) attacks (\w\d) (once|twice|\w+ times)/);
      if (a) { const n = strikers(c.fen(), a[1], foe).length; if (COUNT[n] !== a[2]) return `${n} attackers`; }
      const d = m.text.match(/(?:You defend it only|you guard it|you now guard it) (once|twice|\w+ times|not at all)/) ?? (m.text.includes("You don't defend it at all") ? ['', 'not at all'] : null);
      if (a && d) { const n = strikers(c.fen(), a[1], me).length; if (COUNT[n] !== d[1]) return `${n} defenders`; }
    })).toEqual([]);
  });
  it('never says "you can\'t take back" when you can', () => {
    expect(failures(({ fen, san, m }) => {
      if (!/can't take back[.,]|nothing for it/.test(m.text) || !m.line?.length) return;
      const c = new Chess(fen); c.move(san); const r = c.move({ from: m.line[0].slice(0, 2), to: m.line[0].slice(2, 4), promotion: m.line[0][4] });
      return c.moves({ verbose: true }).some((x) => x.to === r.to && x.captured) && 'a recapture exists';
    })).toEqual([]);
  });
  it('a piece called hanging or given away is really lost, not traded or down a pawn', () => {
    expect(failures(({ fen, san, m }) => {
      const h = m.headline.match(/(?:leaves your|loses your|gives away your) (knight|bishop|rook|queen)(?: hanging)?\.$/);
      if (!h || !m.line?.length) return undefined;
      const c = new Chess(fen), mv = c.move(san), r = c.move({ from: m.line[0].slice(0, 2), to: m.line[0].slice(2, 4), promotion: m.line[0][4] });
      if (m.text.includes('first with')) return;
      if (r.captured !== TYPE[h[1]]) return `takes a ${r.captured}`;
      const b = new Board(mv.after), gain = exchange(b, r.to, b.turn), got = mv.captured ? { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }[mv.captured] : 0;
      return gain - got < 2 && m.loss < 200 ? `only ${gain - got} points, ${m.loss} centipawns` : undefined;
    })).toEqual([]);
  });
  it('an even trade is never called a giveaway or a bad trade', () => {
    expect(failures(({ fen, san, m }) => {
      if (!/gives away your|bad trade/.test(m.headline + m.text) || !m.line?.length || m.text.includes('first with')) return;
      const V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 }, c = new Chess(fen); c.move(san);
      const r = c.move({ from: m.line[0].slice(0, 2), to: m.line[0].slice(2, 4), promotion: m.line[0][4] });
      const b = new Board(r.after), back = exchange(b, r.to, b.turn);
      return r.captured && V[r.piece] >= V[r.captured] && back >= V[r.captured] ? 'the piece can be traded evenly' : undefined;
    })).toEqual([]);
  });
  it('names pieces that stand where it says', () => {
    expect(failures(({ fen, san, m }) => {
      const c = new Chess(fen); c.move(san); const states = [new Chess(fen), new Chess(c.fen())];
      for (const u of m.line ?? []) { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); states.push(new Chess(c.fen())); }
      for (const [, noun, sq] of m.text.matchAll(/\b(pawn|knight|bishop|rook|queen) on (\w\d)\b/g)) if (!states.some((s) => s.get(sq as Square)?.type === TYPE[noun]) && !m.text.includes(`just took your ${noun} on ${sq}`)) return `no ${noun} on ${sq}`;
    })).toEqual([]);
  });
  it('numbered moves are legal at that point', () => {
    expect(failures(({ fen, san, m }) => {
      const c = new Chess(fen); c.move(san);
      const first = m.text.match(/\d+\.\.\.([A-Za-z][\w+#=-]*)/);
      return first && m.line?.length && !c.moves().includes(first[1]) && !/Then|later/i.test(m.text) ? `${first[1]} is not legal` : undefined;
    })).toEqual([]);
  });
  it('a sound move is never described as losing something', () => {
    expect(failures(({ m }) => m.loss <= 30 && !m.name && /gives away your|leaves your|loses your|costs you|allows/.test(m.headline) && `only ${m.loss} centipawns`)).toEqual([]);
  });
  it('a mate threat is really there', () => {
    expect(failures(({ fen, san, m }) => {
      const t = m.text.match(/(?:Black|White) plays [^ ]+ and threatens mate on (\w\d)/);
      if (!t) return;
      const c = new Chess(fen); c.move(san); c.move({ from: m.line![0].slice(0, 2), to: m.line![0].slice(2, 4) });
      const f = c.fen().split(' '); f[1] = f[1] === 'w' ? 'b' : 'w'; f[3] = '-';
      return !new Chess(f.join(' ')).moves().some((x) => x.includes('#') && x.includes(t[1])) && 'no mate there';
    })).toEqual([]);
  });
  it('mate claims are mate', () => {
    expect(failures(({ fen, san, m }) => {
      if (!/is mate at once/.test(m.text)) return;
      const c = new Chess(fen); c.move(san); c.move({ from: m.line![0].slice(0, 2), to: m.line![0].slice(2, 4) });
      return !c.isCheckmate() && 'not mate';
    })).toEqual([]);
  });
});

describe('the four errors, on positions built for them', () => {
  const run = (fen: string, uci: string, cp: number, pv: string[], best: { uci: string; pv: string[]; cp: number }, wanted: string) => explain({ fen, move: { uci, cp, pv: [uci, ...pv] }, best, wanted });
    it('a piece that can be recaptured is not called lost', () => {
    // Bb5xc6 style trade: the knight on c3 is taken by a bishop and the b-pawn takes back.
    const e = run('r1bqk2r/pppp1ppp/2n2n2/4p3/1b2P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 4 4', 'a2a3', -10, ['b4c3', 'd2c3'], { uci: 'f1b5', pv: ['f1b5'], cp: 25 }, 'Bb5');
    expect(e.headline + e.text).not.toMatch(/loses|gives away|hanging|can't take back/);
  });
  it('a pinned piece does not count as a defender', () => {
    // White's knight on d2 is pinned to the king by the bishop on b4, so it can't defend e4.
    const b = new Board('rnbqk2r/ppp2ppp/3p1n2/4p3/1b2P3/5N2/PPPN1PPP/R1BQKB1R w KQkq - 0 1');
    expect(exchange(b, 'e4', 'b')).toBe(1);
    const e = run('rnbqk2r/ppp2ppp/3p1n2/4p3/1b2P3/5N2/PPPN1PPP/R1BQKB1R w KQkq - 0 1', 'h2h3', -90, ['f6e4'], { uci: 'f1d3', pv: ['f1d3'], cp: 40 }, 'Bd3');
    expect(e.headline).toMatch(/costs you a pawn/); expect(e.text).toMatch(/pinned/);
  });
  it('an exchange that costs a pawn is not called a lost piece', () => {
    const p = Object.values(book.positions).find((x) => x.moves.Bd3 && x.fen.startsWith('r1b1k2r/ppppnppp/2n2q2/2b5/3NP3/2P1B3'))!;
    expect(p.moves.Bd3.headline).toBe('Bd3 costs you a pawn.');
  });
  it('a sound alternative is not called a mistake', () => {
    const e = run('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', 'f1b5', 28, ['a7a6'], { uci: 'd2d4', pv: ['d2d4'], cp: 30 }, 'd4');
    expect(e.category).toBe('playable'); expect(e.headline).toMatch(/playable/);
  });
});

describe('exact wording, used by the Ponziani', () => {
  const exact = (fen: string, uci: string, cp: number, pv: string[], best: { uci: string; pv: string[]; cp: number }, wanted: string) => explain({ fen, move: { uci, cp, pv: [uci, ...pv] }, best, wanted, exact: true });
  it('a pawn the move itself takes is not described as left behind', () => {
    // 1.e4 e5 2.Nf3 Nc6 3.c3 Nf6 4.d4 exd4: Nxd4 takes the pawn, but e5 was better.
    const e = exact('r1bqkb1r/pppp1ppp/2n2n2/8/3pP3/2P2N2/PP3PPP/RNBQKB1R w KQkq - 0 5', 'f3d4', -66, ['f6e4', 'f1d3', 'c6d4', 'd3e4', 'd4e6'], { uci: 'e4e5', pv: ['e4e5', 'f6d5', 'c3d4', 'd7d6'], cp: 20 }, 'e5');
    expect(e.headline + e.text).not.toMatch(/was there to be won|doesn't take back/);
  });
  it('only credits a piece with guarding a square it really guarded', () => {
    // The bishop on f1 never guarded d5. On d3 it gets in the way of the queen on d1.
    const e = exact('r1bqkb1r/ppppnppp/5n2/3PN3/8/2P5/PP3PPP/RNBQKB1R w KQkq - 1 7', 'f1d3', 0, ['e7d5', 'e1g1', 'f8e7', 'f1e1', 'e8g8'], { uci: 'f1c4', pv: ['f1c4', 'e7g6', 'e5g6', 'h7g6'], cp: 95 }, 'Bc4');
    expect(e.text).not.toMatch(/bishop was guarding d5/); expect(e.text).toMatch(/blocks the queen that was guarding d5/);
  });
  it('counts the pawns you are down, not the ones a later line might win', () => {
    // Black has taken one pawn on d4. After a quiet reply White is still exactly one down.
    const e = exact('r1bqkbnr/ppp2ppp/2np4/8/3pP3/2P2N2/PP3PPP/RNBQKB1R w KQkq - 0 5', 'd1c2', -20, ['d6d5', 'f1b5', 'd5e4', 'f3d4', 'd8d5', 'c2b3', 'd5b3', 'b5c6', 'b7c6', 'a2b3'], { uci: 'c3d4', pv: ['c3d4', 'g8f6', 'b1c3'], cp: 100 }, 'cxd4');
    expect(e.text).not.toMatch(/a queen down|a rook down|a piece down/);
  });
  it('no Ponziani explanation is too long for the smallest phone', () => {
    const long = Object.values(ponziani.positions).flatMap((x) => Object.values(x.moves)).filter((m) => m.text.length > LONGEST).map((m) => m.text);
    expect(long).toEqual([]);
  });
});
