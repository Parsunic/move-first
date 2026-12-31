import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { account, canSync, enterCode, sendCode, signOut } from '../store/sync';
import type { Book } from '../core/book';
import { chapters, nextLesson } from '../core/path';
import { numbered } from '../core/facts';
import { OPENINGS } from '../core/openings';
import { levelIn, levelsOf, REVIEW, reviewLines, type Progress } from '../core/progress';
import { nameOf, type Level } from '../core/types';
import { Board } from './Board';
import { Logo, Mascot, MASCOTS } from './Brand';
import { PIECE_SETS } from './pieces';
import { Back } from './Screen';
import { setSettings, useSettings } from './settings';

export const levelName = (l: Level) => l[0].toUpperCase() + l.slice(1);

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : one + 's'}`;
const Dots = () => <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.6" /><circle cx="8" cy="17" r="2.6" /></svg>;

export function Home({ books, progress }: { books: Book[]; progress: Progress }) {
  const s = useSettings(), book = books.find((b) => b.opening === s.opening) ?? books[0], level = levelIn(book, s.level);
  const lesson = nextLesson(book, level, progress), next = progress.suggest(book), all = books.flatMap((b) => b.lines);
  const taught = progress.attempts.length > 0, here = book.lines.some((l) => l.level === level && progress.taught(l)), due = reviewLines(all, progress).length;
  return (
    <div className="page home">
      <header className="top"><h1><Logo size={30} /></h1><a className="back" href="#/settings" aria-label="Settings"><Dots /></a></header>
      <div className="body">
        <div className="cards">{books.map((b) => { const o = OPENINGS[b.opening]; return (
          <a key={b.opening} className="card" href={`#/${b.opening}`}><Board decorative set={s.pieces} flip={o.side === 'black'} fen={o.card.fen} last={o.card.last} />
            <h2>{b.title}</h2><span>{o.side === 'white' ? 'White' : 'Black'}, {progress.count(b.lines)} of {b.lines.length} learned</span></a>); })}</div>
        <div className="greet"><Mascot id={s.mascot} mood="idle" size={64} look={[-2, -1]} /><p>{!taught ? 'I’ll show you each line first. Then you play it from memory.'
          : due ? `${plural(due, 'line')} ${due === 1 ? 'is' : 'are'} fading. A quick review brings ${due === 1 ? 'it' : 'them'} back.`
          : lesson ? `Nothing is fading. Next in the ${book.title}: ${lesson.id.endsWith('-start') ? 'how it starts' : nameOf(lesson)}.`
          : next && next !== level ? `You know most of the ${level} lines. ${levelName(next)} is a good next step.` : 'Nothing is fading, and you’ve seen every line here.'}</p></div>
        <div className="links"><a className="more" href="#/play">Free play</a>{taught && <a className="more" href="#/progress">Your progress</a>}</div>
      </div>
      <Foot opening={book.opening} lesson={!!lesson} taught={here} fresh={!taught} due={due} />
    </div>
  );
}

/** What is fading comes first, then something new. Practising is there once nothing is due. */
function Foot({ opening, lesson, taught, fresh = !taught, due = 0 }: { opening: string; lesson: boolean; taught: boolean; fresh?: boolean; due?: number }) {
  return <div className="foot">
    {!due && taught && <a className={lesson ? '' : 'main'} href={`#/${opening}/practise`}>Practise</a>}
    {lesson && <a className={due ? '' : 'main'} href={`#/${opening}/learn`}>{fresh ? 'Start learning' : 'Learn next line'}</a>}
    {due > 0 && <a className="main" href="#/review">Review {plural(Math.min(due, REVIEW), 'line')}</a>}
  </div>;
}

const Strength = ({ value }: { value: number }) => <i className="strength" aria-hidden="true"><i style={{ width: `${Math.round(value * 100)}%` }} /></i>;

export function Lines({ book, progress }: { book: Book; progress: Progress }) {
  const level = levelIn(book, useSettings().level), levels = levelsOf(book), here = book.lines.filter((l) => l.level === level);
  useEffect(() => setSettings({ opening: book.opening }), [book]);
  const sampled = !!OPENINGS[book.opening].sample; // its percentages come from a bounded sample, and the labels say so
  // A row cut by the edge of the list hides its text until the whole label shows: cut in half, "Ng4" reads as "Ne4".
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = list.current; if (!root || !sampled || !('IntersectionObserver' in window)) return;
    const seen = new IntersectionObserver((rows) => rows.forEach((r) => r.target.classList.toggle('cut', r.intersectionRatio < 0.75)), { root, threshold: 0.75 });
    root.querySelectorAll('section>a').forEach((a) => seen.observe(a)); return () => seen.disconnect();
  }, [book, level, sampled]);
  return (
    <div className="page">
      <header className="head"><Back to="/" label="Back to openings" /><h1>{book.title}</h1></header>
      {levels.length > 1 && <div className="tabs" role="group" aria-label="Level">{levels.map((l) => <button key={l} type="button" aria-pressed={l === level} onClick={() => setSettings({ level: l })}>{levelName(l)}</button>)}</div>}
      <div className={sampled ? 'body whole' : 'body'} ref={list}>
        {chapters(book, level).map((c) => (
          <section key={c.title}>
            <div className="row"><h2>{c.title}</h2><span>{c.share === undefined ? plural(c.lines.length, 'line') : c.share < 1 ? (sampled ? 'Rare in sample' : 'Rare') : `${Math.round(c.share)}% of ${sampled ? 'sample' : 'games'}`}</span></div>
            {c.lines.map((l) => { const status = progress.status(l); return <a key={l.id} className={`is-${l.kind}`} href={`#/${book.opening}/line/${l.id}`}><b>{l.trigger}</b><span>{nameOf(l)}</span><small>{status}{status !== 'New' && <Strength value={progress.mastery(l)} />}</small></a>; })}
          </section>))}
        <p className="note">{OPENINGS[book.opening].sample ?? 'Percentages show how often players rated under 2000 on Lichess choose each reply.'} Names in quotes are our own nicknames. The others are real opening names.</p>
      </div>
      <Foot opening={book.opening} lesson={!!nextLesson(book, level, progress)} taught={here.some((l) => progress.taught(l))} />
    </div>
  );
}

export function ProgressPage({ books, progress }: { books: Book[]; progress: Progress }) {
  const missed = books.flatMap((book) => progress.missed(book.lines).map((m) => ({ ...m, book }))).sort((a, b) => b.misses - a.misses).slice(0, 8);
  return (
    <div className="page">
      <header className="head"><Back to="/" label="Back to openings" /><h1>Your progress</h1></header>
      <div className="body settings">
        {books.map((book) => <section key={book.opening}><h2>{book.title}</h2>{levelsOf(book).map((level) => {
          const lines = book.lines.filter((l) => l.level === level), fading = lines.filter((l) => progress.fading(l)).length, n = progress.count(lines);
          return <div key={level} className="stat"><div className="row"><b>{level === 'core' ? 'All lines' : levelName(level)}</b><span>{n} of {lines.length} learned{fading ? `, ${fading} fading` : ''}</span></div><Strength value={lines.reduce((s, l) => s + progress.mastery(l), 0) / lines.length} /></div>; })}</section>)}
        <section><h2>Missed most</h2>{missed.length ? missed.map(({ book, line, ply, misses, tries }) => <a key={line.id + ply} href={`#/${book.opening}/line/${line.id}`}><b>{numbered(ply, line.moves[ply])}</b><span>{nameOf(line)}</span><small>{misses} of {tries}</small></a>)
          : <p className="note">No misses yet. Moves you get wrong will show up here.</p>}</section>
        <p className="note">The bars show how well each line should last. They grow when you remember a line and shrink with time.</p>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const s = useSettings();
  return (
    <div className="page">
      <header className="head"><Back to="/" label="Back to openings" /><h1>Settings</h1></header>
      <div className="body settings">
        {canSync && <AccountSection />}
        <section><h2>Pieces</h2><div className="choices five" role="radiogroup" aria-label="Pieces">{PIECE_SETS.map((p) => <button key={p.id} type="button" role="radio" aria-checked={s.pieces === p.id} onClick={() => setSettings({ pieces: p.id })}>
          <span className="swatch"><i><svg viewBox="0 0 100 100" aria-hidden="true" dangerouslySetInnerHTML={{ __html: p.draw('n', 'w') }} /></i><i><svg viewBox="0 0 100 100" aria-hidden="true" dangerouslySetInnerHTML={{ __html: p.draw('q', 'b') }} /></i></span>{p.name}</button>)}</div></section>
        <section><h2>Mascot</h2><div className="choices two" role="radiogroup" aria-label="Mascot">{MASCOTS.map((m) => <button key={m.id} type="button" role="radio" aria-checked={s.mascot === m.id} onClick={() => setSettings({ mascot: m.id })}><Mascot id={m.id} mood={s.mascot === m.id ? 'right' : 'idle'} size={72} look={[0, 0]} />{m.name}</button>)}</div></section>
        <section><button type="button" className="toggle" role="switch" aria-checked={s.haptics} onClick={() => setSettings({ haptics: !s.haptics })}><span><b>Vibration</b><small>A light tap when you move. Some iPhones don’t support it.</small></span><i /></button></section>
      </div>
    </div>
  );
}

const SYNC = { idle: 'Saving your progress.', syncing: 'Saving your progress.', synced: 'Your progress is saved to your account.', offline: 'Can’t reach your account right now. Your progress is safe here and will sync later.' };
function AccountSection() {
  const { email, status } = useSyncExternalStore(account.subscribe, account.get);
  const [to, setTo] = useState(''), [code, setCode] = useState(''), [sent, setSent] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  const run = async (job: () => Promise<void>, sorry: string) => { setBusy(true); setProblem(''); try { await job(); } catch { setProblem(sorry); } finally { setBusy(false); } };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!sent) void run(async () => { await sendCode(to.trim()); setSent(true); }, 'The email didn’t go out. Check the address, or wait a few minutes and try again.');
    else void run(async () => { await enterCode(to.trim(), code.trim()); setSent(false); setCode(''); }, 'That code didn’t work. Check it, or ask for a new one.');
  };
  if (email) return <section><h2>Account</h2><div className="account"><p>Signed in as {email}. {SYNC[status]}</p><button type="button" disabled={busy} onClick={() => void run(signOut, 'Signing out didn’t work. Try again.')}>Sign out</button></div>{problem && <p className="note" role="alert">{problem}</p>}</section>;
  return <section><h2>Account</h2>
    <form className="account" onSubmit={submit}>
      <p>{sent ? `We sent a code to ${to.trim()}.` : 'Sign in to keep your progress on all your devices. You don’t need an account to train.'}</p>
      {sent ? <input key="code" aria-label="Code from the email" placeholder="Code from the email" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} />
        : <input key="email" aria-label="Email" placeholder="Email" type="email" autoComplete="email" required value={to} onChange={(e) => setTo(e.target.value)} />}
      <button type="submit" className="main" disabled={busy}>{sent ? 'Sign in' : 'Email me a code'}</button>
      {sent && <button type="button" disabled={busy} onClick={() => { setSent(false); setCode(''); setProblem(''); }}>Use another email</button>}
      {problem && <p role="alert">{problem}</p>}
    </form></section>;
}
