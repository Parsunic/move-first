import { useRef, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Chess } from 'chess.js';
import { Board, type BoardProps } from './Board';
import { Mascot } from './Brand';
import { setSettings, useSettings } from './settings';

export const go = (path: string) => { location.hash = path; };
export function Back({ to, label }: { to: string; label: string }) {
  return <a className="back" href={'#' + to} aria-label={label}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13.5 4.5L7 11l6.5 6.5" /></svg></a>;
}

/** The same width as in styles.css. */
const WIDE = matchMedia('(min-width:900px)');
const useWide = () => useSyncExternalStore((f) => { WIDE.addEventListener('change', f); return () => WIDE.removeEventListener('change', f); }, () => WIDE.matches);

const SMALL = 60, clamp = (n: number) => Math.round(Math.min(100, Math.max(SMALL, n)));
/** Drag the corner, or use the arrow keys, to resize the board. Desktop only. */
function Grip() {
  const { size } = useSettings(), from = useRef<{ x: number; y: number; w: number; size: number }>(undefined);
  const down = (e: PointerEvent<HTMLDivElement>) => { from.current = { x: e.clientX, y: e.clientY, w: e.currentTarget.parentElement!.offsetWidth, size }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => { const f = from.current; if (f) setSettings({ size: clamp((f.size * (f.w + (e.clientX - f.x + e.clientY - f.y) / 2)) / f.w) }); };
  const up = () => { from.current = undefined; };
  const key = (e: KeyboardEvent) => {
    const by = ({ ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 } as Record<string, number>)[e.key];
    if (by) { setSettings({ size: clamp(size + by) }); e.preventDefault(); e.stopPropagation(); }
  };
  return <div className="grip" role="slider" tabIndex={0} aria-label="Board size" aria-valuemin={SMALL} aria-valuemax={100} aria-valuenow={size} aria-valuetext={`${size}%`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}>
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M2 12L12 2M7.5 12L12 7.5" /></svg></div>;
}

/** The board. On desktop it sits in a frame with the coordinates around it. */
export function Stage(props: Omit<BoardProps, 'set'>) {
  const { pieces } = useSettings(), files = [...'abcdefgh'], ranks = [...'87654321'];
  if (props.flip) { files.reverse(); ranks.reverse(); }
  return <div className="stage">
    <div className="ranks" aria-hidden="true">{ranks.map((r) => <span key={r}>{r}</span>)}</div>
    <Board set={pieces} {...props} />
    <div className="files" aria-hidden="true">{files.map((f) => <span key={f}>{f}</span>)}</div>
    <Grip />
  </div>;
}

const scale = (size: number) => ({ '--scale': size / 100 }) as CSSProperties;
export function Room({ children }: { children: ReactNode }) { return <div className="train" style={scale(useSettings().size)}>{children}</div>; }

/** A page. On desktop it's the panel beside a board, with the mascot next to the title. */
export function Page({ title, back = '/', backLabel = 'Back to openings', eyebrow = 'Training room', board, className = '', children }: { title?: string; back?: string; backLabel?: string; eyebrow?: string; board?: { fen: string; last?: string; flip?: boolean }; className?: string; children: ReactNode }) {
  const wide = useWide(), { size, mascot } = useSettings();
  const page = <div className={`page ${className}`}>
    {title && <header className="head"><Back to={back} label={backLabel} /><div className="title"><p className="eyebrow">{eyebrow}</p><h1>{title}</h1></div>{wide && <Mascot id={mascot} mood="idle" size={72} look={[-2, 1]} side={board?.flip ? 'black' : 'white'} />}</header>}
    {children}
  </div>;
  return wide ? <div className="desk" style={scale(size)}><Stage decorative {...(board ?? { fen: START })} />{page}</div> : page;
}
const START = new Chess().fen();
