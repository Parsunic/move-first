# Adding an opening

This uses the Ponziani (`ponziani`) as the example.

## 1. Add the lines

Add them to `data/repertoire.json`. Each line needs these fields:

| Field | Meaning |
|---|---|
| `id` | `ponziani-beginner-main-01`: opening, level, kind, number |
| `opening` | `ponziani` |
| `side` | `white` or `black`: the side you play |
| `level` | `beginner`, `intermediate` or `advanced` |
| `kind` | `main` when the opponent plays well, `punish` when they make a mistake |
| `title`, `trigger` | A short name, and the opponent's move that defines the line, such as `3...d5` |
| `startPly` | Half-moves already on the board when the drill starts |
| `moves` | Every move from move 1, in standard notation, with `+` and `#` |
| `lesson` | The idea to remember, in one or two sentences |
| `finalEvalCp` | The score at the end, in centipawns from White's side. 10000 is checkmate |
| `mistakePly`, `mistakeCostCp`, `mark` | `punish` only: where the mistake is in `moves` (counting from 0), what it costs, and `?!`, `?` or `??` |

Check every line with an engine at depth 18 or more first. A `punish` line must leave you at least 25 centipawns better.

## 2. Score the moves

```bash
npm run evaluate -- ponziani 4
```

The last number is how many Stockfish processes to run. Expect about 20 seconds per position for each process. You can stop it and start it again.

## 3. Write the text

Make a folder `content/ponziani` with four files. Copy the format from `content/scotch`:

- `reasons.txt`: one reason for each move you play.
- `punish.txt`: for each punish line, why the opponent's move was bad and what your reply exploited.
- `named.json`: other openings a learner might play by accident. These are never counted as mistakes.
- `crossovers.json`: positions where two of your lines want different moves. Use `[]` if there are none.

Explanations for wrong moves are generated. You don't write those.

## 4. Build and check

Add the display name to `TITLES` in `scripts/build-repertoire.ts`, then run:

```bash
npm run repertoire -- ponziani
```

It stops with a list of problems if a move is illegal, a line's move loses more than 100 centipawns, or any text is missing. Commit `data/cache/ponziani.json` and `src/data/ponziani.json`.

## 5. Show it in the app

The app shows only the Scotch for now, so this part needs code:

- `src/ui/App.tsx` loads `scotch.json` and has the `/scotch` addresses.
- `src/ui/Pages.tsx` draws the one card on the home screen.
- `src/core/path.ts` sets the teaching order. `OPENING` is how many half-moves every line shares. The Scotch's 5 also suits the Ponziani, after 3.c3. `TRUNK` is where the big branches start, after 3...exd4 4.Nxd4 in the Scotch. The Ponziani branches on Black's third move, so it needs 5 there. Both are fixed numbers for now, so make them depend on the opening.
- `tests/helpers.ts` reads the Scotch data. Point it at the new file as well, so every line and explanation is tested.
