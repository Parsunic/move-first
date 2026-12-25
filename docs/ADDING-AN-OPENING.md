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

Make a folder `content/ponziani` with five files. Copy the format from `content/scotch`:

- `reasons.txt`: one reason for each move you play.
- `punish.txt`: for each punish line, why the opponent's move was bad and what your reply exploited.
- `named.json`: other openings a learner might play by accident. These are never counted as mistakes.
- `names.json`: a name for every line, 24 letters at most. Add `book` with the full name from `data/opening-names.tsv` if it's a real one, and the build checks it. Leave `book` out for a nickname, and the app shows it in quotes.
- `crossovers.json`: positions where two of your lines want different moves. Use `[]` if there are none.

Explanations for wrong moves are generated. You don't write those.

## 4. Build and check

Add an entry to `src/core/openings.ts`. For the Ponziani:

- `title`, `side` (`white`), and the two short texts for the first lesson.
- `shared: 5`: every line shares five half-moves, 1.e4 e5 2.Nf3 Nc6 3.c3. Drills start there.
- `lesson: 5`: the first lesson shows those same moves.
- `trunk: 5`: the big branches start with Black's third move.
- `card`: the position on the home screen, and its last move.

Then run:

```bash
npm run repertoire -- ponziani
```

It stops with a list of problems if a move is illegal, a line's move loses more than 100 centipawns, or any text is missing. Commit `data/cache/ponziani.json` and `src/data/ponziani.json`.

## 5. Show it in the app

Add one line to `DATA` at the top of `src/ui/App.tsx`:

```ts
ponziani: () => import('../data/ponziani.json'),
```

The home screen, teaching order, reviews and unit tests pick it up from there. Run `npm test` and `npm run e2e` before you push.

## 6. Put the common replies first (optional)

The app teaches the reply amateurs play most before the others, and shows how often each one happens. That needs a few hundred thousand Lichess games. `scripts/count-games.cc` explains how to get them. Then run:

```bash
npm run play-data -- games
```

```bash
npm run repertoire -- ponziani
```

Without this step the branches keep the order of the lines in `data/repertoire.json`.
