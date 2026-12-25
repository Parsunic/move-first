/** Stockfish in a worker. Loaded the first time free play needs it. */
import { Search, type PV } from '../core/uci';

export interface Ask { fen: string; lines: number; ms: number; only?: string[] }
const START_MS = 20_000;

let engine: { worker: Worker; ready: Promise<void> } | undefined, queue: Promise<unknown> = Promise.resolve();
const boot = () => {
  const worker = new Worker('/engine/stockfish.js');
  const ready = new Promise<void>((ok, fail) => {
    const t = setTimeout(() => fail(new Error('The engine took too long to start')), START_MS);
    worker.onerror = () => { clearTimeout(t); fail(new Error('The engine could not start')); };
    worker.onmessage = (e) => { if (String(e.data).startsWith('uciok')) { clearTimeout(t); ok(); } };
    worker.postMessage('uci');
  });
  // A failed start is forgotten, so trying again really tries again.
  ready.catch(() => { worker.terminate(); if (engine?.worker === worker) engine = undefined; });
  return { worker, ready };
};
async function run({ fen, lines, ms, only }: Ask): Promise<PV[]> {
  const { worker, ready } = (engine ??= boot());
  await ready;
  return new Promise((ok, fail) => {
    const s = new Search();
    worker.onerror = () => { engine = undefined; worker.terminate(); fail(new Error('The engine stopped')); };
    worker.onmessage = (e) => { for (const l of String(e.data).split('\n')) { s.read(l); if (l.startsWith('bestmove')) ok(s.result()); } };
    worker.postMessage(`setoption name MultiPV value ${lines}`);
    worker.postMessage(`position fen ${fen}`);
    worker.postMessage(`go depth 18 movetime ${ms}${only ? ` searchmoves ${only.join(' ')}` : ''}`);
  });
}
/** One search at a time, in the order they were asked for. */
export const analyse = (ask: Ask): Promise<PV[]> => { const r = queue.then(() => run(ask)); queue = r.catch(() => {}); return r; };
