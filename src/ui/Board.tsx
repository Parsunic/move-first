import { Chess } from 'chess.js';
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as RP } from 'react';
import { Board as Position, NAME, type Color, type PieceType } from '../core/facts';
import { pieceSvg, type PieceSetId } from './pieces';

const FILES = 'abcdefgh';
export interface BoardProps {
  fen: string;
  set: PieceSetId;
  flip?: boolean;
  /** from+to of the last move */
  last?: string;
  /** the last move was a mistake: show its square in the mistake colour */
  bad?: boolean;
  arrows?: string[];
  /** target to show: from+to */
  show?: string;
  /** piece to point out */
  hint?: string;
  /** set when it is my turn; called with from+to (and a promotion piece) */
  onMove?: (uci: string) => void;
  decorative?: boolean;
}
interface Man { id: number; sq: string; type: PieceType; color: Color; gone?: boolean }

/** Keeps the identity of each piece from one position to the next, so pieces slide instead of blinking. */
function usePieces(fen: string): Man[] {
  const ref = useRef<{ fen: string; men: Man[]; next: number }>({ fen: '', men: [], next: 0 });
  return useMemo(() => {
    const st = ref.current;
    if (st.fen === fen) return st.men;
    const now = new Position(fen).pieces(), free = new Set(st.men), out: Man[] = [];
    const rest = now.filter((p) => { const same = [...free].find((m) => m.sq === p.square && m.type === p.type && m.color === p.color); if (same) { free.delete(same); out.push(same); } return !same; });
    for (const p of rest) {
      const from = [...free].filter((m) => m.color === p.color && (m.type === p.type || m.type === 'p')).sort((a, b) => Number(b.type === p.type) - Number(a.type === p.type))[0];
      if (from) free.delete(from);
      out.push({ id: from?.id ?? st.next++, sq: p.square, type: p.type, color: p.color });
    }
    ref.current = { fen, men: out.sort((a, b) => a.id - b.id), next: st.next };
    return ref.current.men;
  }, [fen]);
}

const PROMO: PieceType[] = ['q', 'n', 'r', 'b'];

export function Board({ fen, set, flip = false, last, bad, arrows = [], show, hint, onMove, decorative }: BoardProps) {
  const men = usePieces(fen), root = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ from: string; over: string | null; x: number; y: number; touch: boolean } | null>(null);
  const [promo, setPromo] = useState<string | null>(null);
  const [focus, setFocus] = useState(flip ? 'e7' : 'e2');
  const [dropped, setDropped] = useState<string | null>(null);
  const press = useRef<{ id: number; sq: string; x: number; y: number; was: boolean } | null>(null);

  useLayoutEffect(() => { setSel(null); setDrag(null); setPromo(null); press.current = null; }, [fen, !!onMove]);
  useLayoutEffect(() => { if (hint) setSel(hint); }, [hint]);

  const legal = useMemo(() => {
    const map = new Map<string, Map<string, { capture: boolean; promo: boolean }>>();
    if (onMove) for (const m of new Chess(fen).moves({ verbose: true })) { if (!map.has(m.from)) map.set(m.from, new Map()); map.get(m.from)!.set(m.to, { capture: !!m.captured, promo: !!m.promotion }); }
    return map;
  }, [fen, !!onMove]);
  const xy = (s: string): [number, number] => { const f = FILES.indexOf(s[0]), r = +s[1] - 1; return flip ? [7 - f, r] : [f, 7 - r]; };
  const at = useMemo(() => new Map(men.map((m) => [m.sq, m])), [men]);
  const active = drag?.from ?? sel, targets = active ? legal.get(active) : undefined;

  const go = (from: string, to: string, byDrag = false) => {
    const t = legal.get(from)?.get(to);
    if (!t) return false;
    if (byDrag) { setDropped(to); setTimeout(() => setDropped(null), 60); }
    if (t.promo) { setPromo(from + to); return true; }
    onMove?.(from + to);
    return true;
  };
  const tap = (s: string) => {
    if (!onMove) return;
    if (sel && sel !== s && go(sel, s)) return;
    setSel(legal.has(s) && sel !== s ? s : null);
  };
  const squareAt = (x: number, y: number) => {
    const r = root.current!.getBoundingClientRect(), f = Math.floor(((x - r.left) / r.width) * 8), k = Math.floor(((y - r.top) / r.height) * 8);
    return f < 0 || f > 7 || k < 0 || k > 7 ? null : flip ? FILES[7 - f] + (k + 1) : FILES[f] + (8 - k);
  };
  const down = (e: RP) => {
    if (!onMove || press.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const s = squareAt(e.clientX, e.clientY);
    if (!s) return;
    if (legal.has(s)) {
      press.current = { id: e.pointerId, sq: s, x: e.clientX, y: e.clientY, was: sel === s };
      try { root.current!.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
      setSel(s);
    } else tap(s);
  };
  const move = (e: RP) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    if (!drag && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) return;
    const r = root.current!.getBoundingClientRect();
    setDrag({ from: p.sq, over: squareAt(e.clientX, e.clientY), x: ((e.clientX - r.left) / r.width) * 8 - 0.5, y: ((e.clientY - r.top) / r.height) * 8 - 0.5, touch: e.pointerType !== 'mouse' });
  };
  const up = (e: RP) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    press.current = null;
    if (drag) { const to = squareAt(e.clientX, e.clientY); setDrag(null); if (!(to && to !== p.sq && go(p.sq, to, true))) setSel(p.sq); } else if (p.was) setSel(null);
  };
  const cancel = () => { press.current = null; setDrag(null); };
  const key = (e: KeyboardEvent) => {
    const step = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
    if (e.key === 'Escape' && (sel || promo)) { setSel(null); setPromo(null); e.stopPropagation(); return; }
    if (!step) return;
    e.preventDefault(); e.stopPropagation();
    const [x, y] = xy(focus), nx = Math.min(7, Math.max(0, x + step[0])), ny = Math.min(7, Math.max(0, y + step[1]));
    const next = flip ? FILES[7 - nx] + (ny + 1) : FILES[nx] + (8 - ny);
    setFocus(next);
    root.current?.querySelector<HTMLElement>(`[data-sq="${next}"]`)?.focus();
  };

  const squares = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const s = flip ? FILES[7 - x] + (y + 1) : FILES[x] + (8 - y), dark = (x + y) % 2 === 1, man = at.get(s), t = targets?.get(s);
    const lit = last && (last.slice(0, 2) === s || last.slice(2, 4) === s), wrong = bad && last?.slice(2, 4) === s;
    const cls = ['sq', dark ? 'dk' : 'lt', wrong ? 'bad' : lit ? 'lit' : '', active === s ? 'sel' : '', drag?.over === s && t ? 'over' : '', show && (show.slice(0, 2) === s || show.slice(2, 4) === s) ? 'goal' : ''].filter(Boolean).join(' ');
    const label = `${s}, ${man ? `${man.color === 'w' ? 'white' : 'black'} ${NAME[man.type]}` : 'empty'}${active === s ? ', selected' : ''}${t ? (t.capture ? ', can be taken' : ', possible move') : ''}`;
    const inner = <>{x === 0 && <i aria-hidden="true">{s[1]}</i>}{y === 7 && <em aria-hidden="true">{s[0]}</em>}{t && <b className={t.capture ? 'ring-t' : 'dot'} aria-hidden="true" />}</>;
    squares.push(decorative ? <div key={s} className={cls}>{inner}</div>
      : <button key={s} type="button" data-sq={s} className={cls} aria-label={label} tabIndex={focus === s ? 0 : -1} onFocus={() => setFocus(s)}
          // A pointer press is handled on the board. detail is 0 for keyboard and screen reader clicks.
          onClick={(e) => { if (e.detail === 0) tap(s); }}>{inner}</button>);
  }
  const place = (m: Man): CSSProperties => {
    if (drag?.from === m.sq) return { transform: `translate(${drag.x * 100}%, ${(drag.y - (drag.touch ? 0.95 : 0)) * 100}%) scale(${drag.touch ? 1.45 : 1.08})`, transition: 'none', zIndex: 3 };
    const [x, y] = xy(m.sq);
    return { transform: `translate(${x * 100}%, ${y * 100}%)`, ...(dropped === m.sq ? { transition: 'none' } : {}) };
  };
  return (
    <div ref={root} className={`board${onMove ? ' live' : ''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onKeyDown={key} role={decorative ? 'presentation' : 'group'} aria-label={decorative ? undefined : 'Chess board'}>
      <div className="squares">{squares}</div>
      <div className="men" aria-hidden="true">{men.map((m) => <svg key={m.id} viewBox="0 0 100 100" className="man" data-man={m.color + m.type + m.sq} style={place(m)} dangerouslySetInnerHTML={{ __html: pieceSvg(set, m.type, m.color) }} />)}</div>
      {(arrows.length > 0 || show) && <svg className="arrows" viewBox="0 0 8 8" aria-hidden="true">
        {arrows.map((a) => <Arrow key={a} from={xy(a.slice(0, 2))} to={xy(a.slice(2, 4))} />)}
        {show && <Arrow from={xy(show.slice(0, 2))} to={xy(show.slice(2, 4))} good />}
      </svg>}
      {promo && <div className="promo" role="dialog" aria-label="Promote to" onPointerDown={(e) => e.stopPropagation()}>{PROMO.map((t, i) => <button key={t} type="button" autoFocus={i === 0} aria-label={NAME[t]} onClick={() => { onMove?.(promo + t); setPromo(null); }}><svg viewBox="0 0 100 100" dangerouslySetInnerHTML={{ __html: pieceSvg(set, t, flip ? 'b' : 'w') }} /></button>)}</div>}
    </div>
  );
}

function Arrow({ from, to, good }: { from: [number, number]; to: [number, number]; good?: boolean }) {
  const [x1, y1, x2, y2] = [...from, ...to].map((v) => v + 0.5), len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  const p = (d: number, w: number) => `${x1 + ux * d - uy * w},${y1 + uy * d + ux * w}`, e = len - 0.12, n = e - 0.42;
  return <path className={good ? 'good' : ''} d={`M${p(0.3, 0.09)} L${p(n, 0.09)} L${p(n, 0.25)} L${p(e, 0)} L${p(n, -0.25)} L${p(n, -0.09)} L${p(0.3, -0.09)} Z`} />;
}
