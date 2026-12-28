import { Chess } from 'chess.js';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { Book } from '../core/book';
import { BANDS, bookMove, engineMove, fromBook, LENGTHS, newGame, opening, speak, step, verdict, type Band, type PlayData, type Setup } from '../core/play';
import { habit, SITES, type Player } from '../core/player';
import type { PV } from '../core/uci';
import { Mascot, type Mood } from './Brand';
import { analyse } from './engine';
import { haptic } from './haptics';
import { LookupError, lookUp } from './lookup';
import { MoveLine, type Token } from './MoveLine';
import { Page, Room, Stage } from './Screen';
import { setSettings, useSettings } from './settings';
import { REPLY_MS, useFit, useProof } from './Train';

/** How long the engine looks at my options. It starts while I'm still thinking. */
const LOOK_MS = 1200, CHECK_MS = 700, FOE_MS = 350;
const SIDES = [['white', 'White'], ['black', 'Black'], ['random', 'Surprise me']] as const;

export function Play({ books }: { books: Book[] }) {
  const { play } = useSettings(), [game, setGame] = useState<{ setup: Setup; foe?: Player; n: number }>();
  const [data, setData] = useState<PlayData>(), [failed, setFailed] = useState(false), [looking, setLooking] = useState(false), [problem, setProblem] = useState('');
  const load = useCallback(() => { setFailed(false); import('../data/play.json').then((m) => setData(m.default as unknown as PlayData), () => setFailed(true)); }, []);
  useEffect(load, [load]);
  // Leaving the page, or changing the setup, drops a lookup that is still running.
  const asked = useRef(0);
  useEffect(() => () => { asked.current++; }, []);
  const start = async () => {
    const side = play.side === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : play.side, name = play.name.trim(), me = ++asked.current;
    let foe: Player | undefined;
    if (play.foe === 'player') {
      setProblem(''); setLooking(true);
      try { foe = await lookUp(play.site, name, side === 'white' ? 'black' : 'white'); }
      catch (e) { if (me === asked.current) { setLooking(false); setGame(undefined); setProblem(e instanceof LookupError ? e.message : 'That didn’t work. Try again.'); } return; }
      if (me !== asked.current) return;
      setLooking(false);
    }
    setGame((g) => ({ setup: { side, band: play.band, length: play.length }, foe, n: (g?.n ?? 0) + 1 }));
  };
  if (game && data) return <Game key={game.n} setup={game.setup} foe={game.foe} data={data} books={books} onQuit={() => setGame(undefined)} onAgain={() => void start()} />;
  const pick = (v: Partial<typeof play>) => { asked.current++; setLooking(false); setProblem(''); setSettings({ play: { ...play, ...v } }); };
  const person = play.foe === 'player';
  return (
    <Page title="Free play" board={{ fen: START, flip: play.side === 'black' }}>
      <form id="setup" className="body settings" onSubmit={(e) => { e.preventDefault(); if (data && !looking) void start(); }}>
        <p className="note">Play any opening against the moves real players make, at the rating you choose. Or practise against one person.</p>
        <section className="goal"><h2>Lesson goal</h2><p>Play <b>{play.length}</b> good moves from the start. Stay level, or get ahead when your opponent slips.</p></section>
        <section><h2>You play</h2><Tabs label="You play" value={play.side} options={SIDES} onPick={(side) => pick({ side })} /></section>
        <section><h2>Opponent</h2><Tabs label="Opponent" value={play.foe} options={[['rating', 'A rating'], ['player', 'A person']] as const} onPick={(foe) => pick({ foe })} />
          {person && <><Tabs label="Where they play" value={play.site} options={SITES.map((x) => [x.id, x.name] as const)} onPick={(site) => pick({ site })} />
            <input className="field" aria-label="Their username" placeholder="Their username" required pattern="[A-Za-z0-9_\-]{2,30}" title="Letters, numbers, - and _ only" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" value={play.name} onChange={(e) => pick({ name: e.target.value })} /></>}
          {problem && <p className="problem-note" role="alert">{problem}</p>}</section>
        <section><h2>{person ? 'When they run out of moves' : 'Their Lichess rating'}</h2><Tabs label="Opponent’s Lichess rating" value={play.band} options={BANDS.map((x, i) => [i as Band, x] as const)} onPick={(band) => pick({ band })} /></section>
        <section><h2>Stop after move</h2><Tabs label="Stop after move" value={play.length} options={LENGTHS.map((x) => [x, String(x)] as const)} onPick={(length) => pick({ length })} /></section>
        <p className="note small">{person ? 'Looks up their last 200 public games with that colour. In a position they haven’t had, players with this Lichess rating choose instead. ' : 'The opponent’s first moves come from Lichess games. '}After that, and for the feedback, it uses Stockfish 19 (<a href="/engine/COPYING.txt" target="_blank" rel="noreferrer">GPL licence</a>, <a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noreferrer">source</a>). Free play doesn’t change your progress.</p>
      </form>
      <div className="foot">{failed ? <button type="button" className="main" onClick={load}>Try loading again</button> : <button type="submit" form="setup" className="main" disabled={!data || looking}>{looking ? 'Looking up their games' : 'Start'}</button>}</div>
    </Page>
  );
}
const START = new Chess().fen();

function Tabs<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void }) {
  return <div className="tabs flat" style={{ gridTemplateColumns: `repeat(${options.length},minmax(0,1fr))` }} role="group" aria-label={label}>{options.map(([id, name]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onPick(id)}>{name}</button>)}</div>;
}

function Game({ setup, foe, data, books, onQuit, onAgain }: { setup: Setup; foe?: Player; data: PlayData; books: Book[]; onQuit: () => void; onAgain: () => void }) {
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
      let san = (foe && habit(foe.habits, fen)) ?? bookMove(data, fen, band);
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
  const name = opening(data, g.fens), good = g.moves.filter((_, i) => (i % 2 === 0) === (side === 'white')).length - g.missed.filter((m) => m.ply < g.moves.length).length;
  const words = failed ? { headline: 'The engine didn’t load.', text: 'Check your connection, then try again.' } : speak(g, score, name);
  const mood: Mood = failed || slip ? (why >= 0 ? 'explain' : 'wrong') : g.phase === 'done' ? (g.missed.length > 1 ? 'explain' : 'right') : g.phase === 'checking' ? 'think' : g.note ? 'explain' : 'idle';
  const say = useFit(words.headline + words.text + tokens.length + why);
  const said = g.phase === 'me' && g.moves.length ? `${side === 'white' ? 'Black' : 'White'} played ${g.moves.at(-1)}. ` : '';
  return (
    <Room>
      <header className="head">
        <button type="button" className="back" aria-label="Back to setup" onClick={onQuit}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13.5 4.5L7 11l6.5 6.5" /></svg></button>
        <div className="title"><p className="eyebrow">{foe ? `Against ${foe.name}` : 'Free play'}</p><h1>{name?.split(':')[0] ?? 'Free play'}</h1></div>
        <span className="count">{Math.min(length, Math.floor(g.moves.length / 2) + 1)} of {length}</span>
        <Mascot id={settings.mascot} mood={mood} side={side} />
      </header>
      <Stage flip={side === 'black'} {...board} onMove={g.phase === 'me' && view === null ? play : undefined} />
      <main className="panel">
        <MoveLine tokens={tokens} blank={view === null && g.phase !== 'done'} tried={g.tried && { san: g.tried.san, wrong: slip }} after={proof.slice(0, Math.max(0, whyAt)).map((p) => p.san)} />
        <p className="tally">Good moves: <b>{good}</b> of {length}</p>
        <div className="say" ref={say}><h2>{words.headline}</h2><p>{words.text}</p></div>
        <div className="sr" aria-live="polite">{g.phase === 'checking' ? '' : `${said}${words.headline} ${words.text}`}</div>
        <div className="buttons">
          {failed && <button type="button" className="main" onClick={() => { setFailed(false); setTryAgain(tryAgain + 1); }}>Try again</button>}
          {!failed && slip && <>{proof.length > 0 && <button type="button" onClick={() => setWhy(0)}>{why >= proof.length ? 'Replay' : 'Show why'}</button>}<button type="button" onClick={() => send({ type: 'back' })}>Take back</button><button type="button" className="main" onClick={() => { mine.current = pending.current; send({ type: 'keep' }); }}>Play on</button></>}
          {g.phase === 'done' && <><button type="button" onClick={onQuit}>Change setup</button><button type="button" className="main" onClick={onAgain}>Play again</button></>}
        </div>
      </main>
    </Room>
  );
}
