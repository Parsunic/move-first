import { useLayoutEffect, useRef, useState } from 'react';

export interface Token { san: string; mine: boolean; bad?: boolean; mark?: string }
interface Props {
  tokens: Token[];
  /** half-move index of the blank, if one is showing */
  blank: boolean;
  /** the answer in the blank */
  tried?: { san: string; wrong: boolean };
  /** refutation moves after a wrong answer */
  after?: string[];
}

/** The line so far, written as a sentence with a blank where my next move goes. */
export function MoveLine({ tokens, blank, tried, after = [] }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [drop, setDrop] = useState(0), [open, setOpen] = useState(false);
  const id = tokens.map((t) => t.san).join(' ') + blank + (tried?.san ?? '') + after.length;
  const total = Math.ceil((tokens.length + (blank ? 1 : 0)) / 2), most = Math.max(0, total - 4);
  const [seen, setSeen] = useState(id);
  if (seen !== id) { setSeen(id); setOpen(false); }
  useLayoutEffect(() => { setDrop(0); }, [id]);
  useLayoutEffect(() => {
    const el = ref.current!;
    const lines = Number(getComputedStyle(el).getPropertyValue('--lines')), max = parseFloat(getComputedStyle(el).lineHeight) * lines + 2;
    if (!open && el.scrollHeight > max && drop < most) setDrop(drop + 1);
  });
  useLayoutEffect(() => { const again = () => setDrop(0); addEventListener('resize', again); return () => removeEventListener('resize', again); }, []);

  const hide = open ? 0 : drop, groups = [];
  for (let n = hide; n < total; n++) {
    const parts = [];
    for (const i of [n * 2, n * 2 + 1]) {
      const t = tokens[i];
      if (t) parts.push(<span key={i} className={t.bad ? 'bad' : t.mine ? 'mine' : ''}>{t.san}{t.mark ?? ''}</span>);
      else if (blank && i === tokens.length) parts.push(<span key={i} className={`blank${tried ? (tried.wrong ? ' wrong' : ' other') : ''}`}>{tried ? (tried.wrong ? <s>{tried.san}</s> : tried.san) : <span className="sr">your move</span>}</span>);
    }
    groups.push(<span key={n} className="pair"><span className="num">{n + 1}.</span>{parts}</span>);
  }
  return <div ref={ref} className="line" data-testid="line">
    {hide > 0 && <button type="button" className="more" aria-label="Show the whole line" onClick={() => setOpen(true)}>…</button>}
    {groups}
    {after.length > 0 && <span className="pair after">{after.map((m, i) => <span key={i}>{m}</span>)}</span>}
  </div>;
}
