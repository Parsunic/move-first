/** Reads what a UCI engine prints during a search. No engine in here, so it can be tested without one. */
export interface PV { uci: string; cp: number; pv: string[] }

/** Collects one search. The lines it gives back all come from the same depth, so their scores can be compared. */
export class Search {
  private depths = new Map<number, Map<number, PV>>();
  read(line: string) {
    const m = line.match(/^info depth (\d+) .*?multipv (\d+) score (cp|mate) (-?\d+)(.*?) pv (.+)$/);
    if (!m || /bound/.test(m[5])) return;
    const n = +m[4], cp = m[3] === 'cp' ? n : n > 0 ? 10000 - n : -10000 - n, pv = m[6].trim().split(/\s+/);
    if (!this.depths.has(+m[1])) this.depths.set(+m[1], new Map());
    this.depths.get(+m[1])!.set(+m[2], { uci: pv[0], cp, pv });
  }
  /** The deepest pass that finished, best move first. */
  result(): PV[] {
    const most = Math.max(0, ...[...this.depths.values()].map((d) => d.size));
    const done = [...this.depths].filter(([, d]) => d.size === most).sort((a, b) => b[0] - a[0])[0];
    return done ? [...done[1].values()].sort((a, b) => b.cp - a.cp) : [];
  }
}
