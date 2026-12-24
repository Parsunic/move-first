import type { Book } from '../core/book';
import { LEVELS, type Progress } from '../core/progress';
import type { Level, Line } from '../core/types';
import { Board } from './Board';
import { Logo, Mascot, MASCOTS } from './Brand';
import { PIECE_SETS } from './pieces';
import { Back } from './Screen';
import { setSettings, useSettings } from './settings';

export const levelName = (l: Level) => l[0].toUpperCase() + l.slice(1);

export function Home({ book, progress }: { book: Book; progress: Progress }) {
  const { pieces, level, mascot } = useSettings(), next = progress.suggest(book);
  return (
    <div className="page home">
      <header className="top"><h1><Logo size={30} /></h1>
        <a className="back" href="#/settings" aria-label="Settings"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.6" /><circle cx="8" cy="17" r="2.6" /></svg></a>
      </header>
      <div className="body">
        <a className="card" href="#/scotch"><div className="crop"><div><Board decorative set={pieces} fen="r1bqkbnr/pppp1ppp/2n5/8/3NP3/8/PPP2PPP/RNBQKB1R b KQkq - 0 4" last="f3d4" /></div></div>
          <div className="row"><h2>{book.title}</h2><span>White, {progress.count(book.lines)} of {book.lines.length} learned</span></div></a>
        <div className="greet"><Mascot id={mascot} mood="idle" size={64} look={[-2, -1]} /><p>{next && next !== level ? `You know most of the ${LEVELS[LEVELS.indexOf(next) - 1]} lines. ${levelName(next)} is a good next step.` : progress.attempts.length ? `Practising ${level} lines. Change the level inside the Scotch Game.` : 'Start with a few beginner lines. I’ll show you each one first.'}</p></div>
      </div>
      <div className="foot"><a className="main" href="#/scotch/practise">Practise</a></div>
    </div>
  );
}

const byTrigger = (a: Line, b: Line) => Number(a.id.split('-').at(-1)) - Number(b.id.split('-').at(-1));
export function Lines({ book, progress }: { book: Book; progress: Progress }) {
  const { level } = useSettings(), here = book.lines.filter((l) => l.level === level);
  return (
    <div className="page">
      <header className="head"><Back to="/" label="Back to openings" /><h1>{book.title}</h1></header>
      <div className="tabs" role="group" aria-label="Level">{LEVELS.map((l) => <button key={l} type="button" aria-pressed={l === level} onClick={() => setSettings({ level: l })}>{levelName(l)}</button>)}</div>
      <div className="body">
        {(['main', 'punish'] as const).map((kind) => { const rows = here.filter((l) => l.kind === kind).sort(byTrigger); return (
          <section key={kind} className={`group-${kind}`}>
            <div className="row"><h2>{kind === 'main' ? 'Main lines' : 'Punish mistakes'}</h2><span>{rows.length} lines</span></div>
            {rows.map((l) => <a key={l.id} href={`#/scotch/line/${l.id}`}><b>{l.trigger}</b><span>{l.title}</span><small>{progress.learned(l) ? 'Learned' : progress.seen(l) ? 'Started' : 'New'}</small></a>)}
          </section>); })}
      </div>
      <div className="foot"><a className="main" href="#/scotch/practise">Practise {level} lines</a></div>
    </div>
  );
}

export function SettingsPage() {
  const s = useSettings();
  return (
    <div className="page">
      <header className="head"><Back to="/" label="Back to openings" /><h1>Settings</h1></header>
      <div className="body settings">
        <section><h2>Pieces</h2><div className="choices five" role="radiogroup" aria-label="Pieces">{PIECE_SETS.map((p) => <button key={p.id} type="button" role="radio" aria-checked={s.pieces === p.id} onClick={() => setSettings({ pieces: p.id })}>
          <span className="swatch"><i><svg viewBox="0 0 100 100" aria-hidden="true" dangerouslySetInnerHTML={{ __html: p.draw('n', 'w') }} /></i><i><svg viewBox="0 0 100 100" aria-hidden="true" dangerouslySetInnerHTML={{ __html: p.draw('q', 'b') }} /></i></span>{p.name}</button>)}</div></section>
        <section><h2>Mascot</h2><div className="choices three" role="radiogroup" aria-label="Mascot">{MASCOTS.map((m) => <button key={m.id} type="button" role="radio" aria-checked={s.mascot === m.id} onClick={() => setSettings({ mascot: m.id })}><Mascot id={m.id} mood={s.mascot === m.id ? 'right' : 'idle'} size={72} look={[0, 0]} />{m.name}</button>)}</div></section>
        <section><button type="button" className="toggle" role="switch" aria-checked={s.haptics} onClick={() => setSettings({ haptics: !s.haptics })}><span><b>Vibration</b><small>A light tap when you move. Some iPhones don’t support it.</small></span><i /></button></section>
      </div>
    </div>
  );
}
