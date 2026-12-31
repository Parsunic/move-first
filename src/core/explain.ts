/**
 * Turns an engine verdict into a short, specific reason. Pure: position + numbers in, text out.
 * Each sentence states a fact that was computed on the board first.
 */
import { Chess, type Move, type PieceSymbol } from 'chess.js';
import { balance, Board, canCastle, exchange, FILES, guards, hanging, hasCastled, isHome, mobility, NAME, numbered, other, rights, settled, takers, undeveloped, VALUE, type Color, type Sq } from './facts';
import { words } from './text';

export interface Scored { uci: string; cp: number; pv: string[] }
export interface Context {
  fen: string;
  move: Scored;
  best: Scored;
  /** the move this line plays here */
  wanted: string;
  /** the opponent's last move, if known */
  last?: { san: string; to: Sq; captured?: PieceSymbol };
  /** true right after an opponent mistake or later in a line that punishes one */
  punishing?: boolean;
  /** true when different lines want different moves here, so the text can't say "this line" */
  neutral?: boolean;
  /** Stricter wording: only says you end up material down when the line really gets there. Off for the openings written before it. */
  exact?: boolean;
}
export type Category = 'mate' | 'hangs' | 'undefended' | 'loses' | 'missed' | 'recapture' | 'castling' | 'trade' | 'slow' | 'playable' | 'named';
export interface Explanation {
  category: Category;
  headline: string;
  text: string;
  /** refutation in UCI, starting with the opponent's reply */
  line: string[];
  /** arrows as from+to */
  arrows: string[];
}

const play = (fen: string, ucis: string[]) => {
  const c = new Chess(fen); const made: Move[] = [];
  for (const u of ucis) { try { made.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })); } catch { break; } }
  return { c, made };
};
const times = (n: number) => ['not at all', 'once', 'twice', 'three times', 'four times', 'five times'][n];
const amount = (n: number) => ['nothing', 'one', 'two', 'three', 'four', 'five'][n] ?? String(n);
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs.at(-1));
export const LIMIT = 40;
/** Longer than this and the text no longer fits on a 360x640 phone, even at the smallest size. */
export const LONGEST = 205;

/** Material counts only once it is really captured: the balance at quiet moments of a line, NaN in between. */
const course = (ms: Move[], me: Color): number[] => {
  const n = Math.min(ms.length, 9), t: number[] = [];
  for (let k = 0; k < n; k++) {
    if (ms[k].san.includes('#')) { t.push((ms[k].color === me ? 1 : -1) * 1000); break; }
    const board = new Board(ms[k].after), next = ms[k + 1];
    t.push(k === n - 1 ? settled(board, me) : next.captured ? NaN : balance(board, me));
  }
  return t;
};
/** Points of material a line wins for the side that starts it. */
export const gain = (fen: string, pv: string[]) => {
  const p = new Board(fen);
  return (course(play(fen, pv).made, p.turn).at(-1) ?? 0) - balance(p, p.turn);
};

/** The square where the side that just moved would give mate if it could move again. */
function mateThreat(fen: string): string | null {
  const f = fen.split(' ');
  if (new Chess(fen).isCheck()) return null;
  f[1] = f[1] === 'w' ? 'b' : 'w'; f[3] = '-';
  try { return new Chess(f.join(' ')).moves({ verbose: true }).find((m) => m.san.includes('#'))?.to ?? null; } catch { return null; }
}
/** What a net loss of n points amounts to. */
const debt = (n: number) => (n >= 8 ? 'a queen' : n >= 5 ? 'a rook' : n >= 3 ? 'a piece' : n === 2 ? 'two pawns' : 'a pawn');

export function explain(ctx: Context): Explanation {
  const { fen, move, best } = ctx;
  const p = new Board(fen), me = p.turn, foe = other(me), Foe = foe === 'w' ? 'White' : 'Black', ply = p.ply;
  const { made } = play(fen, move.pv);
  const M = made[0], san = M.san, a = new Board(M.after);
  const R = made[1] as Move | undefined, b = R ? new Board(R.after) : a;
  const reply = R ? numbered(ply + 1, R.san) : '';
  const mate = R && !R.san.includes('#') ? mateThreat(R.after) : null;
  const wanted = new Chess(fen).move(ctx.wanted);
  const loss = best.cp - move.cp;
  const line = (n: number) => made.slice(1, 1 + n).map((m) => m.from + m.to + (m.promotion ?? ''));
    const out = (category: Category, headline: string, sentences: string[], moves: number, arrows: string[] = []): Explanation => {
    // Keep the leading sentences that fit, and a fourth only if it stays short. The first always stays.
    const said: string[] = [];
    const lost = sentences.some((s) => s.startsWith('You also can\'t castle'));
    for (const s of sentences.filter((s) => s && !(lost && s === 'Your king still needs to castle.'))) if (!said.length || (words([...said, s].join(' ')) <= (said.length < 3 ? LIMIT : 30) && (!ctx.exact || [...said, s].join(' ').length <= LONGEST))) said.push(s);
    return { category, headline, text: said.join(' '), line: line(moves), arrows: [...new Set(arrows)] };
  };
  const the = (sq: Sq, c: Board = a) => { const x = c.get(sq)!; return `${x.color === me ? 'your' : `${Foe}'s`} ${NAME[x.type]} on ${sq}`; };

  /* ---- mate ---- */
  if (new Chess(M.after).isStalemate()) return out('loses', `${san} is stalemate.`, [`${Foe} has no legal move, so the game is drawn at once.`], 0);
  if (move.cp <= -9000) {
    const n = Math.ceil((10000 + move.cp) / 2), mate = made.at(-1)!;
    if (R?.san.includes('#')) return out('mate', `${san} allows mate.`, [`${reply} is mate at once.`], 1, [R.from + R.to]);
    return out('mate', `${san} allows a forced mate.`, [`${Foe} starts with ${reply} and mates in ${amount(Math.max(n, 2))}.`, `Your king can't get away${mate.san.includes('#') ? `, and it ends with ${mate.san}` : ''}.`], made.length - 1, R ? [R.from + R.to] : []);
  }

  /* ---- material: follow the refutation until the captures stop ---- */
  const now = balance(p, me);
  const track = course(made, me), end = track.at(-1) ?? now;
  // The first quiet moment from which the loss is there to stay.
  let from = -1;
  for (let k = track.length - 1; k >= 0 && !(track[k] >= now); k--) if (!Number.isNaN(track[k])) from = k;
  const kept = track.slice(Math.max(from, 0)).filter((x) => !Number.isNaN(x));
  const raw = from >= 0 ? now - Math.max(...kept) : 0;
  // The score has to agree: a "lost piece" that costs 40 centipawns is really a trade or a sacrifice.
  const backed = (n: number) => loss >= Math.min(n * (n < 3 ? 50 : 70), 400);
  const last = made.length ? new Board(made.at(-1)!.after) : a;
  // If the whole line wins the material back and the score barely drops, it was never really lost.
  const regained = !!ctx.exact && loss < raw * 75 && Math.min(balance(last, me), settled(last, me)) >= now;
  const lost = raw > 0 && backed(raw) && !regained ? raw : 0;
  // Only say "you are a pawn down" when the line really gets there and stays there.
  const real = !ctx.exact || made.slice(1).some((m) => balance(new Board(m.after), me) <= now - lost) && settled(last, me) <= now - lost;
  const worse = `about ${debt(lost)} worse off`;
  const endUp = real ? `you end up ${debt(lost)} down` : `you end up ${worse}`;
  // The capture that decides it: the opponent's most valuable capture that isn't a recapture and isn't paid back at once.
  let key = -1, top = 0;
  for (let k = 1; k <= from; k++) {
    const m = made[k];
    if (m.color !== foe || !m.captured || (made[k - 1].captured && made[k - 1].to === m.to && k > 1)) continue;
    const back = made[k + 1]?.captured && made[k + 1].to === m.to ? VALUE[m.piece] : 0, net = VALUE[m.captured] - back;
    if (net >= top && net > 0) { key = k; top = net; }
  }
  if (key < 0 && from >= 0) key = made.findLastIndex((m, k) => k <= from && k > 0 && m.color === foe && !!m.captured);
  const { made: bestMade } = play(fen, best.pv);
  const bestEnd = Math.max(now, course(bestMade, me).at(-1) ?? now);

  const castleNote = () => {
    if (!canCastle(p, me) || M.flags.includes('k') || M.flags.includes('q')) return '';
    const was = rights(p, me), is = rights(a, me);
    if (M.piece === 'r' && was.k && !is.k) return 'You also can\'t castle on that side any more.';
    if (M.piece === 'r' && was.q && !is.q) return 'You also can\'t castle long any more.';
    return '';
  };

  // Passing up a free piece matters more than the pawn that drops afterwards.
  const overlooked = bestEnd - now >= 2 && bestEnd - now > lost && backed(bestEnd - now);
  // Taking something of equal value is a trade, unless the score says more goes wrong.
  const swap = !!M.captured && !!R?.captured && R.to === M.to && VALUE[M.captured] >= VALUE[R.captured];
  if (lost > 0 && loss > 30 && R && !overlooked && !(swap && loss <= 100)) {
    /* the opponent's reply takes something */
    if (R.captured) {
      const s = R.to, V = R.captured, attackers = guards(a, s, foe), arrows = attackers.map((x) => x + s);
      const taker = `${Foe}'s ${NAME[R.piece]} on ${R.from}`;
      const back = takers(b, s, me);
      const gain = exchange(b, s, me);
      const movedThere = M.to === s;
      // A fair trade isn't what loses the material: the loss comes later in the line.
      const fair = gain > 0 && (lost >= 3 || V === 'q') && VALUE[R.piece] >= VALUE[V];
      if (movedThere && fair && key === 1) {
        const after = b.shift(back[0], s), more = hanging(after, me).find((t) => t.square !== s && after.get(t.square)!.type !== 'p' && exchange(after, t.square, foe) > 0);
        return out('loses', `${san} costs you ${debt(lost)}.`, [`${Foe} takes your ${NAME[V]} with ${reply}.`, more ? `If you take back, ${the(more.square, b)} falls next.` : '', more ? `You end up ${debt(lost)} down.` : `You can take back, but you still end up ${debt(lost)} down.`, castleNote()], Math.min(made.length - 1, 4), [R.from + s, ...(more ? guards(after, more.square, foe).map((x) => x + more.square) : [])]);
      }
      if (movedThere && !fair) {
        const verb = V === 'p' ? 'takes it' : 'simply takes it';
        if (V === 'q' && gain > 0) return out('hangs', `${san} loses your queen for a ${NAME[R.piece]}.`, [`${taker} guards ${s}, so ${reply} takes the queen.`, `You get the ${NAME[R.piece]} back, but that's a bad trade.`], 2, arrows);
        // Swapping a piece for one worth as much isn't giving it away, even if the line loses something later.
        if (ctx.exact && V !== 'p' && loss < 200 && M.captured && VALUE[M.captured] >= VALUE[V]) return out('loses', `${san} costs you ${debt(lost)}.`, [`${taker} takes back with ${reply}, which is an even trade.`, `But a few moves later ${endUp}.`, castleNote()], Math.max(from, 1), arrows);
        const free = !back.length;
        const tail = M.captured ? `You got a ${NAME[M.captured]} for it, ${swap ? 'but you lose more after that' : 'which isn\'t enough'}.`
          : gain > 0 ? `You can take back ${R.piece === 'p' ? 'a pawn' : `the ${NAME[R.piece]}`}, but that isn't enough.`
          : !free ? `You can't take back on ${s} without losing more.`
          : lost < VALUE[V] ? 'You win a little back later, but it isn\'t enough.' : 'You get nothing for it.';
        const head = V === 'p' ? `${san} gives away a pawn.` : gain > 0 && lost < 3 ? `${san} costs you ${debt(lost)}.` : `${san} gives away your ${NAME[V]}.`;
        return out('hangs', head, [`${taker} ${gain > 0 && lost < 3 ? 'takes it' : verb} with ${reply}.`, tail, castleNote()], back.length ? 2 : 1, arrows);
      }
      /* something else is taken */
      const defenders = guards(a, s, me);
      const uncovered = guards(p, s, me).length > defenders.length;
      const nA = attackers.length, nD = defenders.length;
      const noun = NAME[V];
      const full = lost >= VALUE[V] - (V === 'p' ? 0 : 1);
      const count = `${Foe} attacks ${s} ${times(nA)}. ${nD ? `You defend it only ${times(nD)}, so` : 'You don\'t defend it at all, so'} ${reply} wins ${full ? `the ${noun}` : debt(lost)}.`;
      const cheapest = back[0] && b.get(back[0])!;
      let trap = '';
      if (cheapest) {
        const c2 = b.shift(back[0], s), from2 = takers(c2, s, foe)[0], again = from2 && c2.get(from2)!;
        if (again && VALUE[cheapest.type] > VALUE[R.piece]) trap = `If your ${NAME[cheapest.type]} takes back, the ${NAME[again.type]} on ${again.square} takes your ${NAME[cheapest.type]}.`;
        else if (again && full && V !== 'p') trap = `Trade everything on ${s} and ${endUp}.`;
      }
      const pinned = p.get(s) || a.get(s) ? a.attackers(s, me).filter((x) => a.get(x)!.type !== 'k' && !defenders.includes(x) && !takers(b, s, me).includes(x))[0] : undefined;
      const pinNote = pinned && !back.length ? `Your ${NAME[a.get(pinned)!.type]} on ${pinned} is pinned, so it can't take back.` : '';
      const direct = !(movedThere && fair) && (key === 1 || (key > 1 && made[key].to === s));
      if (V !== 'p' && full && direct) {
        if (nA > nD) return out('undefended', `${san} leaves your ${noun} hanging.`, [count, pinNote || trap, castleNote()], trap ? 3 : 1, arrows);
        return out('undefended', `${san} loses ${`your ${noun}`}.`, [`${reply} takes it on ${s}.`, pinNote || (back.length ? `Even if you take back, ${endUp}.` : 'You can\'t take back.'), castleNote()], Math.min(made.length - 1, 4), arrows);
      }
      if (V === 'p' && direct) {
        const why = uncovered ? unguarded(s) : '';
        return out(lost > 2 ? 'loses' : 'undefended', `${san} costs you ${debt(lost)}.`, [why, `${reply} takes the pawn on ${s}${back.length || pinNote ? '' : ', and you can\'t take back'}.`, pinNote, hangsAfter(b, s), lost > 1 ? `${endUp[0].toUpperCase()}${endUp.slice(1)}.` : '', castleNote()], back.length || lost > 1 ? Math.min(made.length - 1, 4) : 1, arrows);
      }
      if (direct && key === 1 && 'qr'.includes(V) && gain > 0 && VALUE[R.piece] < VALUE[V]) return out('undefended', `${san} loses your ${noun} for a ${NAME[R.piece]}.`, [`${reply} takes your ${noun} on ${s}.`, `You can take the ${NAME[R.piece]} back, but that's a bad trade.`, castleNote()], made[2]?.to === s ? 2 : 1, arrows);
      if (direct) return out('undefended', `${san} costs you ${debt(lost)}.`, [uncovered ? `It takes a defender off ${s}.` : '', `${Foe} attacks ${s} ${times(nA)} and you ${nD || !ctx.exact ? `guard it ${nD ? times(nD) : 'not at all'}` : 'don\'t guard it'}.`, `The trades start with ${reply} and ${Foe} ends up ${debt(lost)} ahead.`, castleNote()], Math.min(made.length - 1, 5), arrows);
      // A trade first, then the real gain on another square.
      if (key > 1) return out('loses', `${san} costs you ${debt(lost)}.`, [`${Foe} ${made[2]?.captured && made[2].to === s ? 'trades' : 'takes'} on ${s} first with ${reply}.`, winClause(), castleNote()], key, [R.from + R.to, made[key].from + made[key].to]);
    }
    /* a quiet reply that wins something soon */
    const targets = hanging(b, me);
    const hits = targets.filter((t) => guards(b, t.square, foe).length).slice(0, 2);
    const direct = hits.filter((t) => guards(b, t.square, foe).includes(R.to));
    const check = b.inCheck(me) ? ' with check' : '';
    const upTo = Math.min(made.length - 1, Math.max(key, 1));
    if (direct.length === 2 && key > 0 && direct.some((t) => t.square === made[key].to)) return out('loses', `${san} walks into a double attack.`, [`${Foe} plays ${reply}${check} and attacks ${the(hits[0].square, b)} and ${the(hits[1].square, b)} together.`, `You can't save both, and ${endUp}.`], upTo, direct.map((t) => R.to + t.square));
    if (key > 0) {
      if (mate) return out('loses', `${san} costs you ${debt(lost)}.`, [`${Foe} plays ${reply} and threatens mate on ${mate}.`, `Stopping it costs you material, and ${endUp}.`, castleNote()], upTo, [R.from + R.to, ...guards(b, mate, foe).map((x) => x + mate)]);
      const goal = hits.find((t) => t.square === made[key].to), aim = goal ?? hits[0];
      const hit1 = aim ? ` and ${direct.includes(aim) ? 'attacks' : 'threatens'} ${the(aim.square, b)}` : check ? ' and gains time' : ' first';
      return out('loses', `${san} costs you ${debt(lost)}.`, [`${Foe} plays ${reply}${check}${hit1}.`, winClause(), castleNote()], upTo, aim ? guards(b, aim.square, foe).map((x) => x + aim.square) : [R.from + R.to]);
    }
  }

  /* ---- something was there to be won, or won back ---- */
  const missed = bestEnd - Math.max(end, now);
  if (best.cp >= 9000 && move.cp < 9000) return out('missed', `${san} misses mate.`, ['You have a forced mate here.', R ? `After ${reply} it's gone.` : ''], 1);
  if (missed > 0 && loss > 30) {
    const recapture = ctx.last?.captured && wanted.captured && wanted.to === ctx.last.to && (!ctx.exact || M.to !== ctx.last.to);
    if (recapture && now < 0) {
      const took = ctx.last!.captured!;
      // Count what is gone now, but not a piece that is about to be taken back.
      const still = !R ? 0 : ctx.exact ? Math.min(-balance(b, me), end < 0 ? -end : Infinity) : end < 0 ? -end : missed;
      return out('recapture', `${san} doesn't take back.`, [`${Foe} just took your ${NAME[took]} on ${ctx.last!.to}.`, still > 0 ? `After ${reply} you're still ${debt(still)} down.` : '', castleNote()], 1, [wanted.to].map(() => (R ? R.from + R.to : '')).filter(Boolean));
    }
    const prize = bestMade.find((m, i) => i % 2 === 0 && m.captured && settledGain(bestMade, i, now, me) > 0);
    // A piece "there to be won" that costs little to miss wasn't really free.
    if (prize && backed(VALUE[prize.captured!])) {
      const still = p.get(prize.to)?.color === foe && p.get(prize.to)?.type === prize.captured;
      const what = still ? `${Foe}'s ${NAME[prize.captured!]} on ${prize.to}` : `${prize.captured === 'p' ? 'A pawn' : `A ${NAME[prize.captured!]}`}`;
      const s1 = end > now ? `You win ${debt(end - now)}, but there was more to take.`
        : ctx.exact && M.captured && M.to === prize.to ? (wanted.to === M.to ? `Taking on ${M.to} is right, but not with the ${NAME[M.piece]}.` : `Taking on ${M.to} can wait.`)
        : `${what} was there to be won.`;
      return out('missed', ctx.punishing ? `${san} lets ${Foe} off the hook.` : `${san} misses a chance.`, [s1, feature().includes(`on ${prize.to}`) || (end > now && feature().startsWith('You give up')) ? '' : feature(), R ? replyClause('Now') : '', castleNote()], 1, R ? threatArrows() : []);
    }
  }

  /* ---- no material involved ---- */
  const f = feature(), r = R ? replyClause('') : '', need1 = needs();
  // Don't point at the same piece twice.
  const spot = need1.match(/on (\w\d)/)?.[1], need = spot && f.includes(`on ${spot}`) ? '' : need1;
  if (M.piece === 'k' && canCastle(p, me) && !M.san.startsWith('O')) return out('castling', `${san} gives up castling.`, [`Once the king moves you can't castle${a.pieces().filter((x) => x.type === 'q').length ? ', and yours is stuck in the middle with the queens still on' : ''}.`, r], 1, threatArrows());
  const sound = loss <= 30;
  const head = sound ? (r && threatened().length ? `${san} is playable, but it isn't this line.` : isSlow() ? `${san} is playable, but slow.` : `${san} is playable, but it isn't this line.`)
    : move.cp <= -50 ? `${san} gives ${Foe} the better game.`
    : ctx.punishing && best.cp >= 60 ? `${san} lets ${Foe} off the hook.`
    : isSlow() ? `${san} is too slow.`
    : retreat() ? `${san} loses time.`
    : `${san} lets your edge slip.`;
  if (sound) return out('playable', head, [positive(), r, instead(), castleNote()], R ? 1 : 0, threatArrows());
  return out(sound ? 'playable' : M.captured ? 'trade' : 'slow', head, [f, r, need, castleNote()], R && (threatened().length || R.captured) ? 1 : R ? 1 : 0, threatArrows());

  /* ---- helpers that read the position ---- */
  /** Names the capture that wins the material, and only that. */
  function winClause() {
    const g = made[key], when = key <= 3 ? 'Then' : 'A few moves later';
    const again = made[key + 1]?.to === g.to && made[key + 1].captured;
    const what = g.captured === 'p' ? `the pawn on ${g.to}` : `your ${NAME[g.captured!]} on ${g.to}`;
    // The piece only got to that square during the line, so naming the square would confuse.
    if (a.get(g.to)?.type !== g.captured || a.get(g.to)?.color !== me) return !ctx.exact || (real && balance(new Board(g.after), me) <= now - lost) ? `After ${numbered(ply + key, g.san)} you are ${debt(lost)} down.` : `A few moves later ${endUp}.`;
    if (ctx.exact && again && VALUE[g.captured!] === VALUE[g.piece]) return `${when} ${numbered(ply + key, g.san)} trades ${NAME[g.piece]}s, and ${endUp}.`;
    return again || lost !== VALUE[g.captured!] ? `${when} ${numbered(ply + key, g.san)} takes ${what}, and ${endUp}.` : `${when} ${numbered(ply + key, g.san)} wins ${what}.`;
  }
  /** Why a square lost a guard: the piece left, or it now stands in the way of another one. */
  function unguarded(s: Sq): string {
    if (!ctx.exact || guards(p, s, me).includes(M.from)) return `Your ${NAME[M.piece]} was guarding ${s}.`;
    const cut = guards(p, s, me).find((x) => a.get(x)?.color === me && !a.attackers(s, me).includes(x));
    return cut ? `Your ${NAME[M.piece]} now blocks the ${NAME[a.get(cut)!.type]} that was guarding ${s}.` : '';
  }
  function hangsAfter(c: Board, taken: Sq) {
    const t = hanging(c, me).filter((h) => guards(c, h.square, foe).includes(taken));
    return t.length ? `It then attacks ${the(t[0].square, c)}.` : '';
  }
  function threatened() { return R && !R.captured && !R.san.includes('#') ? hanging(b, me).filter((h) => guards(b, h.square, foe).length) : []; }
  function threatArrows() {
    if (!R) return [];
    if (mate) return guards(b, mate, foe).map((x) => x + mate);
    const t = threatened()[0];
    if (t) return guards(b, t.square, foe).map((x) => x + t.square);
    return R.captured ? [R.from + R.to] : [];
  }
  function isSlow() { return M.piece === 'p' ? !M.captured && !hanging(a, foe).some((h) => guards(a, h.square, me).includes(M.to)) : !M.captured && !retreat() && M.piece !== 'n'; }
  function retreat() { return M.piece !== 'p' && M.piece !== 'k' && !isHome(M.from, M.piece, me) && !M.captured && (me === 'w' ? +M.to[1] < +M.from[1] : +M.to[1] > +M.from[1]); }
  /** For sound moves: what is right about it. */
  function positive(): string {
    if (M.san.startsWith('O-O')) return 'Castling is healthy.';
    if (M.captured) return feature();
    if ((M.piece === 'n' || M.piece === 'b') && isHome(M.from, M.piece, me)) return `It develops the ${NAME[M.piece]}, which is fine.`;
    return feature();
  }
  /** For sound moves: how this line differs. */
  function instead(): string {
    if (ctx.neutral) return '';
    if (wanted.san.startsWith('O-O')) return M.san.startsWith('O-O') ? 'This line castles on the other side.' : 'This line gets the king safe first.';
    if (wanted.captured) return 'This line starts with a capture instead.';
    if (wanted.from === M.from) return `This line wants the ${NAME[M.piece]} on a different square.`;
    if ((wanted.piece === 'n' || wanted.piece === 'b') && isHome(wanted.from, wanted.piece, me)) return `This line develops the ${NAME[wanted.piece]} on ${wanted.from} first.`;
    return wanted.piece === 'p' ? 'This line plays a pawn move here.' : `This line moves the ${NAME[wanted.piece]} first.`;
  }
  /** What the move itself does or fails to do. */
  function feature(): string {
    const type = M.piece, noun = NAME[type], home = isHome(M.from, type, me), idle = undeveloped(p, me);
    const threats = hanging(a, foe).filter((h) => guards(a, h.square, me).includes(M.to));
    if (M.san.startsWith('O-O')) return 'Castling is a healthy idea, but something else matters more right now.';
    if (M.captured) {
      const rec = R && R.to === M.to;
      if (rec && M.captured === 'p' && M.piece !== 'p') return raw > 0 ? `You give up your ${noun} for a pawn, and you don't get enough for it.` : `You give up your ${noun} for a pawn. The material comes back, but ${loss > 30 ? 'your edge doesn\'t' : `${Foe} is fine`}.`;
      if (rec) return `You trade ${noun === NAME[M.captured] ? `${noun}s` : `your ${noun} for a ${NAME[M.captured]}`}, and ${Foe} takes back with the ${NAME[R!.piece]}.`;
      return `You take the ${NAME[M.captured]} on ${M.to}.`;
    }
    if (M.san.includes('+')) return 'The check looks active, but it is easy to meet.';
    if (threats.length && threats[0].type !== 'p') return `It attacks ${the(threats[0].square)}, but that is easy to deal with.`;
    if (type === 'k') return hasCastled(p, me) ? 'Your king was already safe, so this uses up a move.' : '';
    if (type === 'r') return idle.length ? `The rook has nothing to do on ${M.to} yet, and ${idle.length === 1 ? `your ${NAME[idle[0].type]} on ${idle[0].square} is` : 'your minor pieces are'} still at home.` : `The rook doesn't have a clear job on ${M.to}.`;
    if (type === 'q') {
      if (isHome(M.to, 'q', me)) return 'Your queen goes back home, so the moves it made are wasted.';
      if (home && idle.length >= 2) return `The queen comes out early while ${amount(idle.length)} of your knights and bishops are still at home.`;
      return `Your queen moves${home ? '' : ' again'}, and nothing comes of it.`;
    }
    if (type === 'n' || type === 'b') {
      if (isHome(M.to, type, me)) return `Your ${noun} goes back to its starting square.`;
      const shut = blocks();
      if (shut) return shut;
      if (type === 'n' && 'ah'.includes(M.to[0])) return `On the edge the knight controls few squares and is far from the centre.`;
      if (!home) return `You move the ${noun} again${idle.length ? ` while ${idle.length === 1 ? `the ${NAME[idle[0].type]} on ${idle[0].square} is` : `${amount(idle.length)} other pieces are`} still at home` : ' without a clear target'}.`;
      return `It develops the ${noun}, but ${M.to} isn't its best square here.`;
    }
    const king = a.king(me), nearKing = hasCastled(a, me) && Math.abs(FILES.indexOf(king[0]) - FILES.indexOf(M.to[0])) <= 1;
    if (nearKing) return `Moving the ${M.from[0]}-pawn loosens the squares around your king.`;
    const shut = blocks();
    if (shut) return shut;
    if ('ah'.includes(M.to[0])) return idle.length ? 'A pawn move on the edge doesn\'t develop anything.' : 'A pawn move on the edge doesn\'t change much.';
    if ('fg'.includes(M.to[0]) && !hasCastled(a, me)) return `Moving the ${M.from[0]}-pawn weakens the side where your king wants to go.`;
    if ('de'.includes(M.to[0])) return `The push fixes the centre before your pieces are ready to use it.`;
    return idle.length ? `This pawn move doesn't develop a piece.` : 'This pawn move doesn\'t help your pieces.';
  }
  function blocks(): string {
    const shut = a.pieces(me).filter((x) => (x.type === 'b' || x.type === 'q') && x.square !== M.to && !!p.get(x.square) && mobility(a, x.square) === 0 && mobility(p, x.square) > 0);
    return shut.length ? `It shuts in your ${list(shut.map((x) => `${NAME[x.type]} on ${x.square}`))}.` : '';
  }
  /** What the opponent's best reply achieves. */
  function replyClause(lead: string): string {
    if (!R) return '';
    const L = lead ? `${lead} ` : '', t = threatened(), direct = t.filter((h) => guards(b, h.square, foe).includes(R.to));
    const start = `${L}${Foe} plays ${reply}`;
    if (mate) return `${start} and threatens mate on ${mate}.`;
    if (R.san.startsWith('O-O')) return t.length ? `${start} and threatens ${the(t[0].square, b)}.` : `${start} and has a safe king.`;
    if (R.captured) {
      const rec = made[2] && made[2].to === R.to ? made[2] : null;
      if (rec) {
        const f3 = new Board(rec.after), dbl = doubled(f3, rec.to);
        return `${L}${Foe} trades with ${reply} ${ply % 2 ? rec.san : numbered(ply + 2, rec.san)}${dbl && rec.piece === 'p' ? `, and your ${rec.to[0]}-pawns are doubled` : ''}.`;
      }
      return M.to === R.to ? '' : `${start}, taking your ${NAME[R.captured]}.`;
    }
    if (direct.length >= 2) return `${start} and attacks ${the(direct[0].square, b)} and ${the(direct[1].square, b)}.`;
    if (direct.length) return `${start} and attacks ${the(direct[0].square, b)}.`;
    if (t.length) return `${start} and threatens ${the(t[0].square, b)}.`;
    if (b.inCheck(me)) return `${start} with check and gains time.`;
    const soft = b.pieces(me).filter((x) => 'nbrq'.includes(x.type) && VALUE[x.type] > VALUE[R.piece] && guards(b, x.square, foe).includes(R.to));
    if (soft.length) return `${start} and hits ${the(soft[0].square, b)}.`;
    if ((R.piece === 'n' || R.piece === 'b') && isHome(R.from, R.piece, foe)) return `${start} and develops with no trouble.`;
    if (R.piece === 'p' && 'de'.includes(R.to[0]) && '45'.includes(R.to[1])) return `${start} and takes a share of the centre.`;
    if (R.piece === 'p' && 'cf'.includes(R.to[0]) && '45'.includes(R.to[1])) return `${start} and fights back in the centre.`;
    if (R.piece === 'p' && 'de'.includes(R.to[0])) return `${start} and opens a path for the pieces behind it.`;
    if (R.piece === 'r') return `${start} and brings the rook into play.`;
    const more = b.pieces(me).filter((x) => x.type !== 'k' && guards(b, x.square, foe).length > guards(a, x.square, foe).length)[0];
    if (more) return `${start} and puts more pressure on ${more.square}.`;
    if (R.piece === 'p' && 'gh'.includes(R.to[0]) && '45'.includes(R.to[1])) return `${start} and gains space on the kingside.`;
    if (R.piece === 'p') return `${start}, which answers your move without any trouble.`;
    const homeward = foe === 'b' ? +R.to[1] > +R.from[1] : +R.to[1] < +R.from[1];
    if (homeward) return `${start} and keeps the ${NAME[R.piece]} safe.`;
    if (R.piece === 'k') return `${start} and the king is comfortable.`;
    return `${start} and improves the ${NAME[R.piece]}.`;
  }
  function doubled(c: Board, sq: Sq) { return c.pieces(me).filter((x) => x.type === 'p' && x.square[0] === sq[0]).length > 1; }
  /** What the position asks for, read from the move this line plays. Always true of the position. */
  function needs(): string {
    if (wanted.san === san || ctx.neutral) return '';
    if (wanted.san.startsWith('O-O')) return M.piece === 'k' ? '' : 'Your king still needs to castle.';
    if (wanted.captured) return ctx.last?.captured && wanted.to === ctx.last.to ? `${Foe}'s ${NAME[wanted.captured]} on ${wanted.to} still has to be taken back.` : 'There is a capture you need to make first.';
    const w = new Board(wanted.after);
    const aim = hanging(w, foe).filter((h) => guards(w, h.square, me).includes(wanted.to) && h.type !== 'p' && !hanging(a, foe).some((x) => x.square === h.square))[0];
    if (aim) return `You could be attacking ${the(aim.square, w)} instead.`;
    if ((wanted.piece === 'n' || wanted.piece === 'b') && isHome(wanted.from, wanted.piece, me) && M.from !== wanted.from) return `Your ${NAME[wanted.piece]} on ${wanted.from} still needs to come out.`;
    return '';
  }
}

/** Material still in hand after capture i of a line, compared with the start. */
function settledGain(made: Move[], i: number, now: number, me: Color) {
  const k = Math.min(i + 1, made.length - 1);
  return Math.min(settled(new Board(made[i].after), me), settled(new Board(made[k].after), me)) - now;
}
