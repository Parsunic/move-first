import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

/** One line of a multi-PV search. `cp` is from the mover's point of view, mate is folded into +/-(10000 - n). */
export interface PV { uci: string; cp: number; depth: number; pv: string[] }

const bin = join(dirname(createRequire(import.meta.url).resolve('stockfish/package.json')), 'bin');

/** A single-threaded Stockfish process speaking UCI. Build time only: it never ships with the app. */
export class Engine {
  private proc: ChildProcessWithoutNullStreams;
  private buf = '';
  private onLine: (l: string) => void = () => {};
  constructor(hashMb = 256, file = 'stockfish-19-single.js') {
    this.proc = spawn(process.execPath, [join(bin, file)], { cwd: bin });
    this.proc.stdout.on('data', (d) => {
      this.buf += d;
      const parts = this.buf.split('\n');
      this.buf = parts.pop()!;
      for (const p of parts) this.onLine(p.trim());
    });
    this.send(`setoption name Hash value ${hashMb}`);
  }
  private send(s: string) { this.proc.stdin.write(s + '\n'); }
  private until(match: string, each: (l: string) => void = () => {}) {
    return new Promise<void>((res) => { this.onLine = (l) => { each(l); if (l.startsWith(match)) res(); }; });
  }
  async search(fen: string, depth: number, multipv: number, only?: string[]): Promise<PV[]> {
    this.send('ucinewgame');
    this.send(`setoption name MultiPV value ${multipv}`);
    this.send('isready');
    await this.until('readyok');
    const out = new Map<number, PV>();
    this.send(`position fen ${fen}`);
    this.send(`go depth ${depth}${only ? ' searchmoves ' + only.join(' ') : ''}`);
    await this.until('bestmove', (l) => {
      const m = l.match(/^info depth (\d+) .*?multipv (\d+) score (cp|mate) (-?\d+)(.*?) pv (.+)$/);
      if (!m || /bound/.test(m[5])) return;
      const n = +m[4];
      const cp = m[3] === 'cp' ? n : n > 0 ? 10000 - n : -10000 - n;
      const pv = m[6].split(/\s+/);
      out.set(+m[2], { uci: pv[0], cp, depth: +m[1], pv });
    });
    return [...out.values()].sort((a, b) => b.cp - a.cp);
  }
  quit() { this.send('quit'); this.proc.kill(); }
}
