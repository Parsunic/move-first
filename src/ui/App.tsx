import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Book } from '../core/book';
import { OPENINGS } from '../core/openings';
import { findLine, lesson, nextLesson, type Step } from '../core/path';
import { buildQueue, levelIn, makeRun, Progress, reviewQueue } from '../core/progress';
import type { Attempt, Run } from '../core/trainer';
import type { Line } from '../core/types';
import { startSync, syncSoon } from '../store/sync';
import { getValue, keepData, loadAttempts, saveAttempt, setValue } from '../store/db';
import { still } from './Brand';
import { Loader, LOADERS } from './Loader';
import { Home, Lines, ProgressPage, SettingsPage } from './Pages';
import { Play } from './Play';
import { go } from './Screen';
import { setSettings, useSettings } from './settings';
import { Train } from './Train';

const useRoute = () => useSyncExternalStore((f) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, () => location.hash.slice(1) || '/');
/** Long enough for the loading animation to make sense, short enough not to be in the way. Tap to skip. */
const LOADER_MS = 1500;

/** Each opening's data is its own file. */
const DATA: Record<keyof typeof OPENINGS, () => Promise<{ default: unknown }>> = {
  scotch: () => import('../data/scotch.json'),
  'caro-kann': () => import('../data/caro-kann.json'),
  ponziani: () => import('../data/ponziani.json'),
};

export function App() {
  const { pieces } = useSettings(), route = useRoute();
  const [books, setBooks] = useState<Book[]>(), [attempts, setAttempts] = useState<Attempt[]>(), [ready, setReady] = useState(false), [failed, setFailed] = useState(false);
  const [loader] = useState(() => LOADERS[Math.floor(Math.random() * LOADERS.length)]);
  useEffect(() => {
    Promise.all(Object.values(DATA).map((get) => get())).then((all) => setBooks(all.map((m) => m.default as Book)), () => setFailed(true));
    loadAttempts().then(setAttempts);
    const t = setTimeout(() => setReady(true), still() ? 0 : LOADER_MS);
    const stop = startSync(() => { void loadAttempts().then(setAttempts); });
    return () => { clearTimeout(t); stop(); };
  }, []);
  const add = useCallback((a: Attempt) => { setAttempts((x) => [...(x ?? []), a]); void saveAttempt(a).then(syncSoon); keepData(); }, []);
  // Reading the clock again on every page keeps fading honest when the app stays open for days.
  const progress = useMemo(() => new Progress(attempts ?? []), [attempts, route]);

  if (failed) return <div className="page problem"><p>The lines didn’t load. Check your connection.</p><button type="button" className="main" onClick={() => location.reload()}>Try again</button></div>;
  if (!books || !attempts || !ready) return <div onClick={() => setReady(true)}><Loader set={pieces} id={loader} /></div>;
  const [, opening, page, id] = route.match(/^\/([\w-]+)(?:\/(\w+))?(?:\/([\w-]+))?$/) ?? [], book = books.find((b) => b.opening === opening);
  if (route === '/settings') return <SettingsPage />;
  if (route === '/progress') return <ProgressPage books={books} progress={progress} />;
  if (route === '/review') return <Review books={books} progress={progress} onAttempt={add} />;
  if (route === '/play') return <Play books={books} />;
  if (book) {
    const to = { book, progress, onAttempt: add }, line = page === 'line' && id && findLine(book, id);
    if (line) return <Single key={line.id} {...to} id={line.id} />;
    if (page === 'practise') return <Practise key={opening} {...to} />;
    if (page === 'learn') return <Learn key={opening} {...to} />;
    return <Lines key={opening} book={book} progress={progress} />;
  }
  return <Home books={books} progress={progress} />;
}

const newSession = () => crypto.randomUUID?.() ?? String(Date.now());
interface TrainingProps { book: Book; progress: Progress; onAttempt: (a: Attempt) => void }

/** A new line: I'm shown it, then I play the same moves from memory straight away. */
function Lesson({ book, progress, onAttempt, line, nextLabel, onNext, first = 'learn' }: TrainingProps & { line: Line; nextLabel: string; onNext: () => void; first?: Step }) {
  const [session] = useState(newSession), [step, setStep] = useState<Step>(first), [n, setN] = useState(0);
  const [start] = useState(() => lesson(book, line, progress, session, 'learn').start);
  // Fixed when the step begins, so saving an answer never changes the words in front of me.
  const [run, setRun] = useState<Run>(() => lesson(book, line, progress, session, first, start));
  const to = (x: Step) => { setStep(x); setRun(lesson(book, line, progress, session, x, start)); setN(n + 1); };
  return <Train key={n} book={book} run={run} count={step === 'learn' ? 'Learn' : 'From memory'} onAttempt={onAttempt} back={`/${book.opening}`}
    repeatLabel="Show me again" onRepeat={() => to('learn')} nextLabel={step === 'learn' ? 'Now you try' : nextLabel} onNext={() => (step === 'learn' ? to('recall') : onNext())} />;
}

/** One line after another, in teaching order. */
function Learn({ book, progress, onAttempt }: TrainingProps) {
  const level = levelIn(book, useSettings().level), now = useRef(progress); now.current = progress;
  useEffect(() => setSettings({ opening: book.opening }), [book]);
  const [line, setLine] = useState(() => nextLesson(book, level, progress));
  useEffect(() => { if (!line) go(`/${book.opening}`); }, [line]);
  if (!line) return <div className="page" />;
  return <Lesson key={line.id} book={book} progress={progress} onAttempt={onAttempt} line={line} nextLabel="Next line" onNext={() => setLine(nextLesson(book, level, now.current))} />;
}

/** One line, chosen from the list. Taught first if it's new, otherwise played from memory. */
function Single({ book, progress, onAttempt, id }: TrainingProps & { id: string }) {
  const [session] = useState(newSession), line = findLine(book, id)!;
  const [teach, setTeach] = useState(() => !progress.taught(line)), [run] = useState<Run>(() => makeRun(book, line, progress, session, false));
  const done = () => go(`/${book.opening}`);
  if (teach) return <Lesson book={book} progress={progress} onAttempt={onAttempt} line={line} nextLabel="Back to lines" onNext={done} />;
  return <Train book={book} run={run} count="From memory" onAttempt={onAttempt} back={`/${book.opening}`} nextLabel="Back to lines" onNext={done} repeatLabel="Show me again" onRepeat={() => setTeach(true)} />;
}

/** Several lines in a row. A line I miss comes back once at the end, so I finish by getting it right. */
function Session({ books, progress, onAttempt, order, back }: Omit<TrainingProps, 'book'> & { books: Book[]; order: string[]; back: string }) {
  const [session] = useState(newSession), now = useRef(progress); now.current = progress;
  const [queue, setQueue] = useState(order), [i, setI] = useState(0), [n, setN] = useState(0);
  const find = (id: string) => { const book = books.find((b) => b.lines.some((l) => l.id === id))!; return { book, line: book.lines.find((l) => l.id === id)! }; };
  const make = (id: string): Run => { const { book, line } = find(id); return makeRun(book, line, now.current, session, true); };
  const [run, setRun] = useState<Run>(() => make(order[0]));
  const missed = (id: string) => now.current.attempts.some((a) => a.session === session && a.line === id && (a.result === 'miss' || a.result === 'shown'));
  const next = () => {
    const id = queue[i], q = missed(id) && queue.indexOf(id) === queue.lastIndexOf(id) && queue.length > 1 ? [...queue, id] : queue;
    if (i === q.length - 1) return go(back);
    setQueue(q); setI(i + 1); setRun(make(q[i + 1]));
  };
  return <Train key={`${i}-${n}`} book={find(run.line.id).book} run={run} count={`${i + 1} of ${queue.length}`} onAttempt={onAttempt} back={back} nextLabel={i === queue.length - 1 && !(missed(queue[i]) && queue.indexOf(queue[i]) === i && queue.length > 1) ? 'Finish' : 'Next line'}
    onRepeat={() => { setN(n + 1); setRun(make(queue[i])); }} onNext={next} />;
}

/** The lines that are fading, from every opening, in a shuffled order. */
function Review({ books, progress, onAttempt }: Omit<TrainingProps, 'book'> & { books: Book[] }) {
  const [order] = useState(() => reviewQueue(books.flatMap((b) => b.lines), progress));
  useEffect(() => { if (!order.length) go('/'); }, [order]);
  return order.length ? <Session books={books} progress={progress} onAttempt={onAttempt} order={order} back="/" /> : <div className="page" />;
}

/** A mixed drill of one opening: sound play and mistakes, in a new order each time. */
function Practise({ book, progress, onAttempt }: TrainingProps) {
  const level = levelIn(book, useSettings().level), [order, setOrder] = useState<string[]>(), now = useRef(progress); now.current = progress;
  useEffect(() => {
    let live = true;
    void getValue<string[]>('last-order').then((last) => {
      if (!live) return;
      const q = buildQueue(book.lines.filter((l) => l.level === level), now.current, last);
      if (!q.length) return go(`/${book.opening}/learn`); // nothing has been taught yet
      setOrder(q); void setValue('last-order', q);
    });
    return () => { live = false; };
  }, [book, level]);
  return order ? <Session books={[book]} progress={progress} onAttempt={onAttempt} order={order} back={`/${book.opening}`} /> : <div className="page" />;
}
