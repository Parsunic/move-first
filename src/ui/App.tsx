import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Book } from '../core/book';
import { findLine, lesson, nextLesson, type Step } from '../core/path';
import { buildQueue, makeRun, Progress } from '../core/progress';
import type { Attempt, Run } from '../core/trainer';
import type { Line } from '../core/types';
import { getValue, loadAttempts, saveAttempt, setValue } from '../store/db';
import { still } from './Brand';
import { Loader, LOADERS } from './Loader';
import { Home, Lines, SettingsPage } from './Pages';
import { go } from './Screen';
import { useSettings } from './settings';
import { Train } from './Train';

const useRoute = () => useSyncExternalStore((f) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, () => location.hash.slice(1) || '/');
/** Long enough for the loading animation to make sense, short enough not to be in the way. Tap to skip. */
const LOADER_MS = 1500;

export function App() {
  const { pieces } = useSettings(), route = useRoute();
  const [book, setBook] = useState<Book>(), [attempts, setAttempts] = useState<Attempt[]>(), [ready, setReady] = useState(false), [failed, setFailed] = useState(false);
  const [loader] = useState(() => LOADERS[Math.floor(Math.random() * LOADERS.length)]);
  useEffect(() => {
    import('../data/scotch.json').then((m) => setBook(m.default as unknown as Book), () => setFailed(true));
    loadAttempts().then(setAttempts);
    const t = setTimeout(() => setReady(true), still() ? 0 : LOADER_MS);
    return () => clearTimeout(t);
  }, []);
  const add = useCallback((a: Attempt) => { setAttempts((x) => [...(x ?? []), a]); void saveAttempt(a); }, []);
  const progress = useMemo(() => new Progress(attempts ?? []), [attempts]);

  if (failed) return <div className="page problem"><p>The lines didn’t load. Check your connection.</p><button type="button" className="main" onClick={() => location.reload()}>Try again</button></div>;
  if (!book || !attempts || !ready) return <div onClick={() => setReady(true)}><Loader set={pieces} id={loader} /></div>;
  const lineId = route.match(/^\/scotch\/line\/(.+)$/)?.[1], line = lineId && findLine(book, lineId);
  if (line) return <Single key={line.id} book={book} progress={progress} onAttempt={add} id={line.id} />;
  if (route === '/scotch/practise') return <Practise book={book} progress={progress} onAttempt={add} />;
  if (route === '/scotch/learn') return <Learn book={book} progress={progress} onAttempt={add} />;
  if (route === '/scotch') return <Lines book={book} progress={progress} />;
  if (route === '/settings') return <SettingsPage />;
  return <Home book={book} progress={progress} />;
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
  return <Train key={n} book={book} run={run} count={step === 'learn' ? 'Learn' : 'From memory'} onAttempt={onAttempt} back="/scotch"
    repeatLabel="Show me again" onRepeat={() => to('learn')} nextLabel={step === 'learn' ? 'Now you try' : nextLabel} onNext={() => (step === 'learn' ? to('recall') : onNext())} />;
}

/** One line after another, in teaching order. */
function Learn({ book, progress, onAttempt }: TrainingProps) {
  const { level } = useSettings(), now = useRef(progress); now.current = progress;
  const [line, setLine] = useState(() => nextLesson(book, level, progress));
  useEffect(() => { if (!line) go('/scotch'); }, [line]);
  if (!line) return <div className="page" />;
  return <Lesson key={line.id} book={book} progress={progress} onAttempt={onAttempt} line={line} nextLabel="Next line" onNext={() => setLine(nextLesson(book, level, now.current))} />;
}

/** One line, chosen from the list. Taught first if it's new, otherwise played from memory. */
function Single({ book, progress, onAttempt, id }: TrainingProps & { id: string }) {
  const [session] = useState(newSession), line = findLine(book, id)!;
  const [teach, setTeach] = useState(() => !progress.taught(line)), [run] = useState<Run>(() => makeRun(book, line, progress, session, false));
  const done = () => go('/scotch');
  if (teach) return <Lesson book={book} progress={progress} onAttempt={onAttempt} line={line} nextLabel="Back to lines" onNext={done} />;
  return <Train book={book} run={run} count="From memory" onAttempt={onAttempt} back="/scotch" nextLabel="Back to lines" onNext={done} repeatLabel="Show me again" onRepeat={() => setTeach(true)} />;
}

/** A mixed drill: sound play and mistakes, in a new order each time. */
function Practise({ book, progress, onAttempt }: TrainingProps) {
  const { level } = useSettings(), [session] = useState(newSession);
  const [queue, setQueue] = useState<string[]>(), [i, setI] = useState(0), [n, setN] = useState(0), [run, setRun] = useState<Run>();
  const now = useRef(progress); now.current = progress;
  useEffect(() => {
    let live = true;
    void getValue<string[]>('last-order').then((last) => {
      if (!live) return;
      const q = buildQueue(book.lines.filter((l) => l.level === level), now.current, last);
      if (!q.length) return go('/scotch/learn'); // nothing has been taught yet
      setQueue(q); void setValue('last-order', q);
    });
    return () => { live = false; };
  }, [book, level]);
  useEffect(() => { if (queue) setRun(makeRun(book, book.lines.find((l) => l.id === queue[i])!, now.current, session, true)); }, [book, queue, i, n, session]);
  if (!queue || !run) return <div className="page" />;
  const last = i === queue.length - 1;
  return <Train key={`${run.line.id}-${i}-${n}`} book={book} run={run} count={`${i + 1} of ${queue.length}`} onAttempt={onAttempt} back="/" nextLabel={last ? 'Finish' : 'Next line'}
    onRepeat={() => setN(n + 1)} onNext={() => (last ? go('/') : setI(i + 1))} />;
}
