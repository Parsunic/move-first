# Move First

An open source, mobile-first trainer for learning a chess opening, and for punishing the mistakes people make against it. So far it has the Scotch Game for White (72 lines) and the Caro-Kann for Black (12 lines).

Each line is shown to you first, then you play it from memory. Lines fade as time passes, and a short review brings them back. Free play lets you try any opening up to move 8, 10, 12 or 15, against moves real players make, or against one person's openings from their public Chess.com or Lichess games. It works offline once it has loaded, and you can install it on your phone's home screen.

Try it at [move-first.vercel.app](https://move-first.vercel.app).

## Run it

```bash
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Plays every line, checks every explanation against the board |
| `npm run build` | Type-checks and builds to `dist` |
| `npm run e2e -- --project chromium` | Browser tests, after a build. `webkit` also works |
| `npm run e2e:webkit` | Tap and drag in WebKitGTK, for Linux machines without Playwright's WebKit |
| `npm run evaluate -- scotch 4` | Scores every legal move with Stockfish. Slow, cached, safe to stop and restart |
| `npm run repertoire -- scotch` | Turns scores and handwritten text into `src/data/scotch.json` |
| `npm run play-data -- games` | Counts what amateurs play. See `scripts/count-games.cc` for where `games` comes from |
| `npm run propose` | Lists common mistakes that no line covers yet. It doesn't add them |

## How it fits together

- `data/repertoire.json` is the source of truth for chess lines. Don't change it from memory.
- `src/core` holds the rules, with no engine and no interface: the position graph, judging a move, explaining it, the training state machine and progress.
- `src/ui` draws it. `src/store` keeps progress in the browser.
- The full Stockfish scores the trained lines on your machine, at build time. Free play uses the small build of Stockfish 19 in the browser, in a separate worker.

## Accounts and sync

The app works without them, and hides them until they are set up. To turn them on, follow [docs/SYNC.md](docs/SYNC.md).

## More

How it teaches, and the research behind it: [docs/LEARNING.md](docs/LEARNING.md). To add an opening, see [docs/ADDING-AN-OPENING.md](docs/ADDING-AN-OPENING.md).

## Credits

Opening names come from the [Lichess opening list](https://github.com/lichess-org/chess-openings) (CC0). Reviews are scheduled with [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (MIT). Move counts come from the [Lichess open database](https://database.lichess.org) (CC0).

## Licence

[MIT](LICENSE)

Stockfish is a separate program under the [GPL-3](https://github.com/nmrugg/stockfish.js/blob/master/Copying.txt), and its source is at [nmrugg/stockfish.js](https://github.com/nmrugg/stockfish.js). The app serves it, with its licence, from `/engine`.
