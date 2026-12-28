import { Chess } from 'chess.js';
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { Book } from '../core/book';
import { begin, fenAt, fensOf, punishPly, reducer, say, uciOf, type Attempt, type Run } from '../core/trainer';
import { Mascot, type Mood } from './Brand';
import { haptic } from './haptics';
import { MoveLine, type Token } from './MoveLine';
import { useSettings } from './settings';
import { Back, Room, Stage } from './Screen';

/** The opponent answers after the same pause every time, whatever the move is worth. */
export const REPLY_MS = 480;
const WHY_FIRST = 250, WHY_NEXT = 900;

interface Props {
  book: Book;
  run: Run;
  /** "3 of 8" in a practice session */
  count?: string;
  nextLabel: string;
  repeatLabel?: string;
  onAttempt: (a: Attempt) => void;
  onRepeat: () => void;
  onNext: () => void;
  back: string;
}

export function Train({ book, run, count, nextLabel, repeatLabel = 'Repeat', onAttempt, onRepeat, onNext, back }: Props) {
  const settings = useSettings(), step = useMemo(() => reducer(book), [book]);
  const [s, send] = useReducer(step, run, begin);
  const { line } = run, fens = fensOf(line), moves = uciOf(line), side = line.side;
  const [view, setView] = useState<number | null>(null);
  const since = useRef(performance.now()), saved = useRef(0);
  const stamp = useCallback(() => ({ ms: performance.now() - since.current, at: Date.now() }), []);

  useEffect(() => { for (; saved.current < s.attempts.length; saved.current++) onAttempt(s.attempts[saved.current]); }, [s.attempts, onAttempt]);
  useEffect(() => { since.current = performance.now(); setView(null); }, [s.ply, s.phase]);
  useEffect(() => {
    if (s.phase !== 'opponent') return;
    const t = setTimeout(() => send({ type: 'reply' }), REPLY_MS);
    return () => clearTimeout(t);
  }, [s.phase, s.ply]);

  /* the refutation, one move at a time */
  const tried = s.tried, refutation = tried?.move?.line;
  const { proof, why, setWhy, whyAt } = useProof(tried?.fen, refutation);

  const play = (uci: string) => { haptic.move(); send({ type: 'play', uci, ...stamp() }); };
  const verdict = tried?.verdict;
  useEffect(() => { if (verdict === 'miss') haptic.wrong(); }, [verdict, tried]);
  const hint = () => send({ type: 'hint' }), show = () => send({ type: 'show', ...stamp() }), retry = () => send({ type: 'retry' });

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (s.phase === 'feedback') return;
        const to = Math.max(0, (view ?? s.ply) + (e.key === 'ArrowLeft' ? -1 : 1));
        setView(to >= s.ply ? null : to);
        e.preventDefault();
      } else if (e.key === 'h' || e.key === 'H') hint();
      else if (e.key === 'r' || e.key === 'R') { if (s.phase === 'done') onRepeat(); else retry(); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  /* what the board shows */
  const teach = s.phase === 'you' && (run.mode === 'learn' || s.shown), wanted = moves[s.ply];
  const at = view ?? s.ply;
  const board = tried
    ? whyAt > 0 ? { fen: proof[whyAt - 1].fen, last: proof[whyAt - 1].uci } : { fen: tried.fen, last: tried.uci, bad: verdict === 'miss', arrows: verdict === 'miss' ? tried.move?.arrows : undefined }
    : { fen: view === null ? fenAt(s) : fens[at], last: moves[at - 1] };

  const words = say(book, s), slip = punishPly(line) - 1;
  const tokens: Token[] = line.moves.slice(0, at).map((san, i) => ({ san, mine: (i % 2 === 0) === (side === 'white'), ...(s.revealed && i === slip ? { bad: true, mark: line.mark } : {}) }));
  const mood: Mood = s.phase === 'done' || s.phase === 'solved' || verdict === 'accepted' ? 'right' : s.phase === 'intro' || why >= 0 || teach ? 'explain' : verdict === 'miss' ? 'wrong' : verdict || s.hint ? 'think' : 'idle';
  const spoken = s.ply > 0 && s.phase === 'you' && !s.shown && !s.hint ? `${side === 'white' ? 'Black' : 'White'} played ${line.moves[s.ply - 1]}. ` : '';
  const say_ = useFit(words.headline + words.text + tokens.length + why);

  const quiet = s.phase === 'you' || s.phase === 'opponent';
  return (
    <Room>
      <header className="head">
        <Back to={back} label="Back" />
        <div className="title"><p className="eyebrow">{run.title.startsWith(book.title) ? 'Training room' : book.title}</p><h1>{run.title}</h1></div>
        {count && <span className="count">{count}</span>}
        <Mascot id={settings.mascot} mood={mood} side={side} />
      </header>
      <Stage flip={side === 'black'} {...board} show={teach && view === null ? wanted : undefined} hint={s.hint && s.phase === 'you' && view === null ? wanted.slice(0, 2) : undefined} onMove={s.phase === 'you' && view === null ? play : undefined} />
      <main className="panel">
        <MoveLine tokens={tokens} blank={view === null && (quiet || s.phase === 'feedback')} tried={tried && { san: tried.san, wrong: verdict === 'miss' }} after={proof.slice(0, Math.max(0, whyAt)).map((p) => p.san)} />
        <div className="say" ref={say_}>
          <h2>{words.headline}</h2>
          <p>{words.text}</p>
        </div>
        <div className="sr" aria-live="polite">{spoken}{words.headline} {words.text}</div>
        <div className="buttons">
          {quiet && run.mode === 'drill' && <><button type="button" onClick={hint} disabled={s.shown}>Hint</button><button type="button" onClick={show} disabled={s.shown}>Show move</button></>}
          {verdict === 'miss' && <>{proof.length > 0 ? <button type="button" onClick={() => setWhy(0)}>{why >= proof.length ? 'Play it again' : 'Show me why'}</button> : <button type="button" onClick={show}>Show move</button>}<button type="button" className="main" onClick={retry}>Try again</button></>}
          {(verdict === 'named' || verdict === 'sound') && <><button type="button" onClick={show}>Show move</button><button type="button" className="main" onClick={retry}>Try again</button></>}
          {(verdict === 'accepted' || s.phase === 'solved' || s.phase === 'intro') && <button type="button" className="main" onClick={() => send({ type: 'next' })}>{s.phase === 'intro' && run.mode === 'drill' ? 'Start' : 'Continue'}</button>}
          {s.phase === 'done' && <><button type="button" onClick={onRepeat}>{repeatLabel}</button><button type="button" className="main" onClick={onNext}>{nextLabel}</button></>}
        </div>
      </main>
    </Room>
  );
}

/** Plays out the reply to a wrong move, one move at a time. `why` is -1 until I ask. */
export function useProof(fen: string | undefined, line: string[] | undefined) {
  const [why, setWhy] = useState(-1);
  const proof = useMemo(() => {
    if (!fen) return [];
    const c = new Chess(fen);
    return (line ?? []).map((u) => { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return { san: m.san, uci: u, fen: m.after }; });
  }, [fen, line]);
  useLayoutEffect(() => { setWhy(-1); }, [proof]);
  useEffect(() => {
    if (why < 0 || why >= proof.length) return;
    const t = setTimeout(() => setWhy(why + 1), why === 0 ? WHY_FIRST : WHY_NEXT);
    return () => clearTimeout(t);
  }, [why, proof.length]);
  return { proof, why, setWhy, whyAt: Math.min(why, proof.length) };
}

/** Steps the text size down until it fits, so the panel never scrolls and the board never moves. */
export function useFit(content: string) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => { for (let i = 0; i < 4; i++) { el.dataset.fit = String(i); if (el.scrollHeight <= el.clientHeight) break; } };
    fit();
    const o = new ResizeObserver(fit); o.observe(el);
    return () => o.disconnect();
  }, [content]);
  return ref;
}
