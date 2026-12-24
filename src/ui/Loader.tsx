import { useEffect, useState } from 'react';
import { Logo, still } from './Brand';
import { pieceSvg, type PieceSetId } from './pieces';

const colour = (x: number, y: number, on: boolean) => (on ? ((x + y) % 2 ? '#BDCB4E' : '#F5F38B') : (x + y) % 2 ? '#76975A' : '#ECECD4');
/** Closed tours of a 3x3 board: the knight visits all eight outer squares, the bishop rounds the diamond. */
const TOURS = {
  knight: [[0, 0], [1, 2], [2, 0], [0, 1], [2, 2], [1, 0], [0, 2], [2, 1]],
  bishop: [[1, 0], [2, 1], [1, 2], [0, 1]],
} as const;
export type LoaderId = 'push' | 'knight' | 'bishop';
export const LOADERS: LoaderId[] = ['push', 'knight', 'bishop'];
const Piece = ({ set, type }: { set: PieceSetId; type: 'p' | 'n' | 'b' }) => <svg viewBox="0 0 100 100" aria-hidden="true" dangerouslySetInnerHTML={{ __html: pieceSvg(set, type, 'w') }} />;

function Circuit({ kind, step, set }: { kind: 'knight' | 'bishop'; step: number; set: PieceSetId }) {
  const tour = TOURS[kind], [x, y] = tour[step % tour.length], [px, py] = tour[(step + tour.length - 1) % tour.length];
  return <div className="ring">
    {Array.from({ length: 9 }, (_, k) => { const a = k % 3, b = Math.floor(k / 3); return <i key={k} style={{ left: a * 56, top: b * 56, background: colour(a, b, (a === x && b === y) || (a === px && b === py)) }} />; })}
    <div className="who" style={{ transform: `translate(${x * 56}px,${y * 56}px)` }}><div key={step} className={step ? 'hop' : ''}><Piece set={set} type={kind === 'knight' ? 'n' : 'b'} /></div></div>
  </div>;
}
function Push({ step, set }: { step: number; set: PieceSetId }) {
  // The board slides down two rows short of a loop, then jumps back unseen: every other row looks the same.
  const rows = 16, i = step % 6, cur = rows - 7 - i;
  return <div className="lane">
    <div className="run" style={{ transform: `translateY(${-(rows - 9) * 64 + i * 64}px)`, transition: i === 0 ? 'none' : undefined }}>
      {Array.from({ length: rows }, (_, r) => <div key={r}>{[0, 1, 2].map((c) => <i key={c} style={{ background: colour(c, r, c === 1 && (r === cur || r === cur + 1)) }} />)}</div>)}
    </div>
    <div className="who"><div key={step} className={step ? 'hop' : ''}><Piece set={set} type="p" /></div></div><div className="fade" />
  </div>;
}

export function Loader({ set, id }: { set: PieceSetId; id: LoaderId }) {
  const [step, setStep] = useState(0);
  useEffect(() => { if (still()) return; const t = setInterval(() => setStep((s) => s + 1), 620); return () => clearInterval(t); }, []);
  return <div className="loader" role="status" aria-label="Loading" data-loader={id}>{id === 'push' ? <Push step={step} set={set} /> : <Circuit kind={id} step={step} set={set} />}<div className="cap"><Logo size={21} /></div></div>;
}
