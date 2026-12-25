// Plays free play against itself and saves what it says, for tests/free-play.json: npx tsx scripts/sim-play.mts out.json 0.5
import { readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { bookMove, engineMove, fromBook, newGame, step, verdict, type Band } from '../src/core/play';
import { Engine } from './engine';
const data = JSON.parse(readFileSync('src/data/play.json', 'utf8')), books = ['scotch', 'caro-kann'].map((o) => JSON.parse(readFileSync(`src/data/${o}.json`, 'utf8')));
const end = Date.now() + 80_000, out: any[] = []; let games = 0, mine = 0, prepared = 0;
await Promise.all([0, 1, 2, 3].map(async () => {
  const e = new Engine(16, 'stockfish-19-lite-single.js');
  while (Date.now() < end) {
    const band = (games % 3) as Band, side = games++ % 2 ? 'black' : 'white'; let g = newGame({ side, band, length: 12 }), before: number | undefined;
    while (g.phase !== 'done' && Date.now() < end) {
      const fen = g.fens.at(-1)!, last = new Chess(fen);
      const list = await e.search(fen, 11, 6), u = (() => { const s = bookMove(data, fen, band); if (s) { const m = last.move(s); last.undo(); return m.lan; } return engineMove(list, band)!; })();
      if (g.phase === 'foe') { g = step(g, { type: 'foe', san: last.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san }); continue; }
      let r = u; if (Math.random() < Number(process.argv[3] ?? 0.2)) { const all = last.moves({ verbose: true }); r = all[Math.floor(Math.random() * all.length)].lan; }
      g = step(g, { type: 'play', uci: r }); mine++;
      let v = fromBook(books, side, g.fens, g.moves, g.tried!.san); let m;
      if (v) prepared++; else { m = list.find((p) => p.uci === r); let top = list[0]; if (!m) { const two = await e.search(fen, 11, 2, [top.uci, r]); m = two.find((p) => p.uci === r)!; top = two.find((p) => p.uci === top.uci)!; } v = verdict(g.fens, g.moves, m, top, before); out.push({ fen, moves: g.moves, move: m, best: top, before, v }); }
      before = m?.cp; g = step(g, { type: 'verdict', verdict: v }); if (g.phase === 'slip') g = step(g, { type: 'keep' });
    }
  }
  e.quit();
}));
writeFileSync(process.argv[2], JSON.stringify(out)); console.log(games, 'games', mine, 'moves', prepared, 'prepared', out.length, 'by engine', out.filter((o) => o.v.slip).length, 'slips'); process.exit(0);
