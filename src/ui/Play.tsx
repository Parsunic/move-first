import { Chess } from 'chess.js';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { Book } from '../core/book';
import { BANDS, bookMove, engineMove, fromBook, LENGTHS, newGame, opening, speak, step, verdict, type Band, type PlayData, type Setup } from '../core/play';
import type { PV } from '../core/uci';
import { Board } from './Board';
import { Mascot, type Mood } from './Brand';
import { analyse } from './engine';
import { haptic } from './haptics';
import { MoveLine, type Token } from './MoveLine';
import { Back } from './Screen';
import { setSettings, useSettings } from './settings';
import { REPLY_MS, useFit, useProof } from './Train';

/** How long the engine looks at my options. It starts while I'm still thinking. */
const LOOK_MS = 1200, CHECK_MS = 700, FOE_MS = 350;
const SIDES = [['white', 'White'], ['black', 'Black'], ['random', 'Surprise me']] as const;

export function Play({ books }: { books: Book[] }) {
  const { play } = useSettings(), [setup, setSetup] = useState<Setup & { n: number }>();
  const [data, setData] = useState<PlayData>(), [failed, setFailed] = useState(false);
  const load = useCallback(() => { setFailed(false); import('../data/play.json').then((m) => setData(m.default as unknown as PlayData), () => setFailed(true)); }, []);
  useEffect(load, [load]);
  const start = () => setSetup((s) => ({ side: play.side === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : play.side, band: play.band, length: play.length, n: (s?.n ?? 0) + 1 }));
  if (setup && data) return <Game key={setup.n} setup={setup} data={data} books={books} onQuit={() => setSetup(undefined)} onAgain={start} />;
  const pick = (v: Partial<typeof play>) => setSettings({ play: { ...play, ...v } });
  return (
    <div className="page">
      <header className="head"><Back to="/" label="Back to openings" /><h1>Free play</h1></header>
      <div className="body settings">
        <p className="note">Play any opening against moves real players make. If something was clearly better, I’ll tell you and show you why.</p>
        <section><h2>You play</h2><div className="tabs flat" role="group" aria-label="You play">{SIDES.map(([id, name]) => <button key={id} type="button" aria-pressed={play.side === id} onClick={() => pick({ side: id })}>{name}</button>)}</div></section>
        <section><h2>Opponent’s Lichess rating</h2><div className="tabs flat" role="group" aria-label="Opponent’s Lichess rating">{BANDS.map((name, i) => <button key={name} type="button" aria-pressed={play.band === i} onClick={() => pick({ band: i as Band })}>{name}</button>)}</div></section>
        <section><h2>Stop after move</h2><div className="tabs flat four" role="group" aria-label="Stop after move">{LENGTHS.map((n) => <button key={n} type="button" aria-pressed={play.length === n} onClick={() => pick({ length: n })}>{n}</button>)}</div></section>
        <p className="note small">Free play doesn’t change your progress. The opponent’s first moves come from Lichess games. After that, and for the feedback, it uses Stockfish 19 (<a href="/engine/COPYING.txt" target="_blank" rel="noreferrer">GPL licence</a>, <a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noreferrer">source</a>).</p>
      </div>
      <div className="foot">{failed ? <button type="button" className="main" onClick={load}>Try loading again</button> : <button type="button" className="main" onClick={start} disabled={!data}>Start</button>}</div>
    </div>
  );
}

function Game({ setup, data, books, onQuit, onAgain }: { setup: Setup; data: PlayData; books: Book[]; onQuit: () => void; onAgain: () => void }) {
  const settings = useSettings(), { side, band, length } = setup;
  const [g, send] = useReducer(step, setup, newGame), [failed, setFailed] = useState(false), [tryAgain, setTryAgain] = useState(0);
  const [score, setScore] = useState<number>(), [view, setView] = useState<number | null>(null);
  /** the engine's view of each position where it was my turn */
  const looks = useRef(new Map<string, Promise<PV[]>>()), mine = useRef<number | undefined>(undefined), pending = useRef<number | undefined>(undefined);
  const fen = g.fens.at(-1)!;
  const look = useCallback((f: string) => {
    let p = looks.current.get(f);
    if (!p) { p = analyse({ fen: f, lines: 4, ms: LOOK_MS }); looks.current.set(f, p); p.catch(() => looks.current.delete(f)); }
    return p;
  }, []);

  useEffect(() => { setView(null); }, [g.moves.length, g.phase]);
  // Think ahead while I think, so the answer is there when I move.
  useEffect(() => { if (g.phase === 'me') look(fen).catch(() => {}); }, [g.phase, fen, look]);
  useEffect(() => {
    if (g.phase !== 'checking') return;
    let live = true; const t = g.tried!;
    (async () => {
      const known = fromBook(books, side, g.fens, g.moves, t.san);
      let v = known;
      if (!v) {
        const seen = await look(fen), best = seen[0];
        let move = seen.find((p) => p.uci === t.uci), top = best;
        // A move outside the top four is compared with the best one in a search of its own.
        if (!move) { const two = await analyse({ fen, lines: 2, ms: CHECK_MS, only: [best.uci, t.uci] }); move = two.find((p) => p.uci === t.uci)!; top = two.find((p) => p.uci === best.uci)!; }
        v = verdict(g.fens, g.moves, move, top, mine.current);
        pending.current = move.cp;
      } else pending.current = undefined;
      // The score counts once the move stays on the board, not when I take it back.
      if (live) { if (v.good) mine.current = pending.current; if (v.slip) haptic.wrong(); send({ type: 'verdict', verdict: v }); }
    })().catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [g.phase, g.tried, tryAgain]);
  useEffect(() => {
    if (g.phase !== 'foe') return;
    let live = true;
    const pause = new Promise((ok) => setTimeout(ok, REPLY_MS));
    (async () => {
      let san = bookMove(data, fen, band);
      if (!san) { const uci = engineMove(await analyse({ fen, lines: 6, ms: FOE_MS }), band)!; san = new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san; }
      await pause;
      if (live) send({ type: 'foe', san });
    })().catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [g.phase, fen, tryAgain]);
  useEffect(() => {
    if (g.phase !== 'done' || new Chess(fen).isGameOver()) return;
    let live = true;
    analyse({ fen, lines: 1, ms: CHECK_MS }).then((p) => { if (live && p[0]) setScore((fen.split(' ')[1] === side[0] ? 1 : -1) * p[0].cp); }, () => {});
    return () => { live = false; };
  }, [g.phase, fen, side]);

  const { proof, why, setWhy, whyAt } = useProof(g.phase === 'slip' ? g.tried!.fen : undefined, g.slip?.line);
  const play = (uci: string) => { haptic.move(); send({ type: 'play', uci }); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (g.phase !== 'me' && g.phase !== 'done') return;
        const to = Math.max(0, (view ?? g.moves.length) + (e.key === 'ArrowLeft' ? -1 : 1));
        setView(to >= g.moves.length ? null : to); e.preventDefault();
      } else if ((e.key === 'r' || e.key === 'R') && g.phase === 'slip') send({ type: 'back' });
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  const ucis = useMemo(() => g.moves.map((san, i) => { const m = new Chess(g.fens[i]).move(san); return m.from + m.to; }), [g.moves, g.fens]);
  const at = view ?? g.moves.length, slip = g.phase === 'slip';
  const board = whyAt > 0 ? { fen: proof[whyAt - 1].fen, last: proof[whyAt - 1].uci }
    : g.tried ? { fen: g.tried.fen, last: g.tried.uci, bad: slip, arrows: slip ? g.slip!.arrows : undefined } : { fen: g.fens[at], last: ucis[at - 1] };
  const slips = new Set(g.missed.filter((m) => g.moves[m.ply] === m.san).map((m) => m.ply));
  const tokens: Token[] = g.moves.slice(0, at).map((san, i) => ({ san, mine: (i % 2 === 0) === (side === 'white'), bad: g.phase === 'done' && slips.has(i) }));
  const name = opening(data, g.fens);
  const words = failed ? { headline: 'The engine didn’t load.', text: 'Check your connection, then try again.' } : speak(g, score, name);
  const mood: Mood = failed || slip ? (why >= 0 ? 'explain' : 'wrong') : g.phase === 'done' ? (g.missed.length > 1 ? 'explain' : 'right') : g.phase === 'checking' ? 'think' : g.note ? 'explain' : 'idle';
  const say = useFit(words.headline + words.text + tokens.length + why);
  const said = g.phase === 'me' && g.moves.length ? `${side === 'white' ? 'Black' : 'White'} played ${g.moves.at(-1)}. ` : '';
  return (
    <div className="train">
      <header className="head">
        <button type="button" className="back" aria-label="Back to setup" onClick={onQuit}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13.5 4.5L7 11l6.5 6.5" /></svg></button>
        <h1>{name?.split(':')[0] ?? 'Free play'}</h1>
        <span className="count">{Math.min(length, Math.floor(g.moves.length / 2) + 1)} of {length}</span>
        <Mascot id={settings.mascot} mood={mood} side={side} />
      </header>
      <div className="stage"><Board set={settings.pieces} flip={side === 'black'} {...board} onMove={g.phase === 'me' && view === null ? play : undefined} /></div>
      <main className="panel">
        <MoveLine tokens={tokens} blank={view === null && g.phase !== 'done'} tried={g.tried && { san: g.tried.san, wrong: slip }} after={proof.slice(0, Math.max(0, whyAt)).map((p) => p.san)} />
        <div className="say" ref={say}><h2>{words.headline}</h2><p>{words.text}</p></div>
        <div className="sr" aria-live="polite">{g.phase === 'checking' ? '' : `${said}${words.headline} ${words.text}`}</div>
        <div className="buttons">
          {failed && <button type="button" className="main" onClick={() => { setFailed(false); setTryAgain(tryAgain + 1); }}>Try again</button>}
          {!failed && slip && <>{proof.length > 0 && <button type="button" onClick={() => setWhy(0)}>{why >= proof.length ? 'Replay' : 'Show why'}</button>}<button type="button" onClick={() => send({ type: 'back' })}>Take back</button><button type="button" className="main" onClick={() => { mine.current = pending.current; send({ type: 'keep' }); }}>Play on</button></>}
          {g.phase === 'done' && <><button type="button" onClick={onQuit}>Change setup</button><button type="button" className="main" onClick={onAgain}>Play again</button></>}
        </div>
      </main>
    </div>
  );
}
