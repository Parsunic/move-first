# Move First

An open source, mobile-first trainer for learning a chess opening, and for punishing the mistakes people make against it. So far it has the Scotch Game for White (72 lines) and the Caro-Kann for Black (12 lines).

Each line is shown to you first, then you play it from memory. Lines fade as time passes, and a short review brings them back. It works offline once it has loaded, and you can install it on your phone's home screen.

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

## How it fits together

- `data/repertoire.json` is the source of truth for chess lines. Don't change it from memory.
- `src/core` holds the rules, with no engine and no interface: the position graph, judging a move, explaining it, the training state machine and progress.
- `src/ui` draws it. `src/store` keeps progress in the browser.
- Stockfish runs only on your machine, at build time. It isn't part of the app.

How it teaches, and the research behind it: [docs/LEARNING.md](docs/LEARNING.md). To add an opening, see [docs/ADDING-AN-OPENING.md](docs/ADDING-AN-OPENING.md).

## Credits

Opening names come from the [Lichess opening list](https://github.com/lichess-org/chess-openings) (CC0). Reviews are scheduled with [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (MIT).

## Licence

[MIT](LICENSE)
